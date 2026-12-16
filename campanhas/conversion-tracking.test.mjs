import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  enforcePrefillOnlyClassificationGuard,
  isLikelyClassifierMarketingPrefill,
} from "../netlify/functions/lib/lead-classifier.mjs";
import {
  isSchedulingRequest,
  planAutomation,
} from "../netlify/functions/lib/whatsapp-automation.mjs";

const conversionSource = readFileSync(
  new URL("./conversion-tracking.js", import.meta.url),
  "utf8",
);
const loaderSource = readFileSync(
  new URL("./tracking-loader.js", import.meta.url),
  "utf8",
);
const otoplastySource = readFileSync(
  new URL("./otoplasty-campaign.js", import.meta.url),
  "utf8",
);

function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function assertPrefillDoesNotQualify(link, text) {
  const marketingPrefill = isLikelyClassifierMarketingPrefill({
    templateId: link.dataset.templateId,
  });
  assert.equal(marketingPrefill, true);
  assert.equal(isSchedulingRequest(text), false);
  const classification = enforcePrefillOnlyClassificationGuard({
    currentStatus: "Novo",
    messages: [{ direction: "IN", messageType: "text", text, marketingPrefill }],
    classification: {
      recommendedStatus: "Qualificado",
      appointmentOutcome: "scheduled",
      procedureMilestone: "paid",
    },
  });
  assert.equal(classification.recommendedStatus, "Novo");
  assert.equal(classification.appointmentOutcome, "none");
  assert.equal(classification.procedureMilestone, "none");
  assert.equal(classification.expectedParty, "clinic");
}

function loadAttribution({
  consent = "denied",
  journeyEnabled = false,
  links = [],
  localInitial = {},
  pathname = "/",
  procedure = "",
  randomSeed = 3,
  readyState = "loading",
  runLoaderFirst = false,
  search = "",
  sessionInitial = {},
  setupSource = "",
} = {}) {
  const localStorage = storage({
    ...localInitial,
    amanda_tracking_consent: consent,
  });
  const sessionStorage = storage(sessionInitial);
  const documentListeners = {};
  const document = {
    cookie: "",
    title: "Test page",
    readyState,
    addEventListener(type, listener) {
      documentListeners[type] = listener;
    },
    dispatchEvent() {},
    querySelector() {
      return null;
    },
    querySelectorAll(selector) {
      return /wa\.me|whatsapp/i.test(String(selector || "")) ? links : [];
    },
    getElementById() { return null; },
    createElement() { return { setAttribute() {}, style: {} }; },
    head: { appendChild() {} },
    body: null,
    documentElement: { dataset: { procedure } },
  };
  const window = {
    AMANDA_TRACKING_CONFIG: {
      attributionJourneyEnabled: journeyEnabled,
      debug: true,
    },
    location: {
      search,
      href: `https://example.test/${search}`,
      hostname: "example.test",
      pathname,
    },
    MutationObserver: null,
  };
  if (journeyEnabled) {
    let randomCalls = 0;
    window.__beaconCalls = [];
    window.crypto = {
      getRandomValues(values) {
        for (let index = 0; index < values.length; index += 1) {
          values[index] = (randomSeed + randomCalls * 29 + index * 17) % 256;
        }
        randomCalls += 1;
        return values;
      },
    };
    window.navigator = {
      sendBeacon(url, body) {
        window.__beaconCalls.push({ url, body });
        return true;
      },
    };
  }
  const sandbox = {
    console,
    Date,
    JSON,
    Math,
    Number,
    Object,
    Set,
    String,
    URL,
    URLSearchParams,
    Uint8Array,
    CustomEvent: class CustomEvent {
      constructor(type) { this.type = type; }
    },
    document,
    localStorage,
    sessionStorage,
    window,
  };

  if (runLoaderFirst) vm.runInNewContext(loaderSource, sandbox);
  if (setupSource) vm.runInNewContext(setupSource, sandbox);
  vm.runInNewContext(conversionSource, sandbox);
  return {
    debug: window.AmandaAttributionDebug,
    documentListeners,
    links,
    localStorage,
    sessionStorage,
    window,
  };
}

test("measures the bridge from a price guide to the main procedure page only after consent", () => {
  const link = {
    dataset: {
      ctaLocation: "price_explanation",
      trackId: "procedure_overview",
    },
    closest(selector) {
      return selector === 'a[data-track="content-depth"]' ? this : null;
    },
  };
  const measured = loadAttribution({
    consent: "granted",
    links: [],
    readyState: "complete",
    setupSource: `
      window.AMANDA_TRACKING_CONFIG.ga4Id = "G-TEST";
      window.__measurementCalls = [];
      window.gtag = function () { window.__measurementCalls.push(Array.from(arguments)); };
    `,
  });

  measured.documentListeners.click({ target: link });

  assert.equal(measured.window.__measurementCalls.length, 1);
  assert.equal(measured.window.__measurementCalls[0][1], "content_depth_click");
  assert.equal(measured.window.__measurementCalls[0][2].link_role, "procedure_overview");

  const denied = loadAttribution({
    consent: "denied",
    links: [],
    readyState: "complete",
    setupSource: `
      window.AMANDA_TRACKING_CONFIG.ga4Id = "G-TEST";
      window.__measurementCalls = [];
      window.gtag = function () { window.__measurementCalls.push(Array.from(arguments)); };
    `,
  });
  denied.documentListeners.click({ target: link });
  assert.equal(denied.window.__measurementCalls.length, 0);
});

function loadConsentManager({ local = {}, session = {}, history, channel, fault = false } = {}) {
  const localStorage = storage(local);
  const sessionStorage = storage(session);
  const dispatched = [];
  const document = {
    cookie: "",
    addEventListener() {},
    dispatchEvent(event) {
      dispatched.push(event.type);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  const window = {
    AMANDA_TRACKING_CONFIG: {},
    location: { hostname: "draamandaschroeder.com.br" },
  };
  window.history=history; window.BroadcastChannel=channel;
  if (fault) {
    for (const area of [localStorage,sessionStorage]) {
      area.setItem=area.removeItem=()=>{throw Error("storage blocked")};
    }
    Object.defineProperty(document,"cookie",{get(){throw Error("cookie read")},set(){throw Error("cookie write")}});
    document.createElement=()=>({setAttribute(){}});
    document.body={appendChild(){}};
  }
  vm.runInNewContext(loaderSource, {
    CustomEvent: class CustomEvent {
      constructor(type) {
        this.type = type;
      }
    },
    Date,
    JSON,
    Object,
    document,
    localStorage,
    sessionStorage,
    window,
  });
  return { dispatched, localStorage, sessionStorage, window };
}

test("reads exact Google click IDs without marketing consent", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4example";
  const { debug } = loadAttribution({
    consent: "denied",
    search: `?utm_campaign=LF01&gclid=${gclid}`,
  });

  assert.deepEqual(
    JSON.parse(JSON.stringify(debug.readAttributionFromUrl())),
    { utm_campaign: "LF01", gclid },
  );
});

test("adds the exact click ID to WhatsApp without consent", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4example";
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "hero", procedure: "lifting-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.%0A%0ARefer%C3%AAncia%3A%20Lifting%20facial",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };

  const { debug } = loadAttribution({
    consent: "denied",
    links: [link],
    readyState: "complete",
    search: `?gclid=${gclid}`,
  });

  assert.deepEqual(
    JSON.parse(JSON.stringify(debug.readAttributionFromUrl())),
    { gclid, origem: "G26ADS" },
  );
  const message = new URL(link.href).searchParams.get("text");
  assert.match(
    message,
    /^Olá! Tenho interesse em lifting facial com a Dra\. Amanda e gostaria de entender melhor como funciona a avaliação\./,
  );
  assert.match(message, /Ref\. G26ADS-lifting-facial/);
  assert.match(message, new RegExp(`GCLID: ${gclid}$`));
  assert.equal(link.dataset.templateId, "procedure_evaluation_v1");
});

test("keeps the lifting price-range intent while generic CTAs stay neutral", () => {
  const rangeLink = {
    addEventListener() {},
    dataset: {
      ctaLocation: "price_range_reference",
      prefillIntent: "price_range_reference",
      procedure: "lifting-facial-preco",
    },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.%0A%0ARefer%C3%AAncia%3A%20pre%C3%A7o%20de%20lifting%20facial",
    matches() {
      return true;
    },
    textContent: "Conversar sobre uma faixa geral",
  };
  const genericLink = {
    addEventListener() {},
    dataset: { ctaLocation: "footer", procedure: "lifting-facial-preco" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.%0A%0ARefer%C3%AAncia%3A%20pre%C3%A7o%20de%20lifting%20facial",
    matches() {
      return true;
    },
    textContent: "Conversar com a equipe",
  };

  loadAttribution({
    consent: "denied",
    links: [rangeLink, genericLink],
    readyState: "complete",
  });

  const rangeMessage = new URL(rangeLink.href).searchParams.get("text");
  const genericMessage = new URL(genericLink.href).searchParams.get("text");
  assert.match(
    rangeMessage,
    /^Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida\./,
  );
  assert.match(rangeMessage, /Ref\. SITE-lifting-facial-preco$/);
  assert.equal(rangeLink.dataset.templateId, "procedure_evaluation_v1");
  assert.match(
    genericMessage,
    /^Olá! Tenho interesse em lifting facial com a Dra\. Amanda e gostaria de entender melhor como funciona a avaliação\./,
  );
  assert.equal(genericLink.dataset.templateId, "procedure_evaluation_v1");
});

test("preserves the procedure-specific intent on the new price pages", () => {
  const cervicalLink = {
    addEventListener() {},
    dataset: {
      ctaLocation: "price_range_reference",
      prefillIntent: "price_range_reference",
      procedure: "lifting-cervical-preco",
    },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() { return true; },
    textContent: "Conversar sobre uma faixa geral",
  };
  const blephLink = {
    addEventListener() {},
    dataset: {
      ctaLocation: "price_planning",
      prefillIntent: "price_planning",
      procedure: "blefaroplastia-preco",
    },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() { return true; },
    textContent: "Entender o planejamento",
  };

  loadAttribution({
    consent: "denied",
    links: [cervicalLink, blephLink],
    readyState: "complete",
  });

  const cervicalMessage = new URL(cervicalLink.href).searchParams.get("text");
  const blephMessage = new URL(blephLink.href).searchParams.get("text");
  assert.match(cervicalMessage, /faixa geral de valores para a cervicoplastia \(lifting cervical\)/);
  assert.match(cervicalMessage, /Ref\. SITE-lifting-cervical-preco$/);
  assert.equal(
    blephMessage.split("\n\n")[0],
    "Olá! Gostaria de entender como o orçamento da blefaroplastia é montado e como funciona a avaliação.",
  );
  assert.doesNotMatch(blephMessage, /\bLi\b|R\$|\b(?:agendar|horários)\b/i);
  assert.match(blephMessage, /Ref\. SITE-blefaroplastia-preco$/);
  assertPrefillDoesNotQualify(blephLink, blephMessage);
  const plan = planAutomation({
    text: blephMessage,
    messageType: "text",
    templateId: blephLink.dataset.templateId,
  });
  // The November policy permits a reference for generic requests, never for isolated lids or revisions.
  assert.equal(plan.route, "standard_reply");
  assert.equal(plan.reason, "blefaroplastia_price_range_direct");
  assert.equal(plan.replyCode, "BLEFAROPLASTIA-PRICE-RANGE-01");
  assert.equal(plan.procedure, "blefaroplastia");
  assert.equal(plan.automaticAllowed, true);
  for (const scope of ["inferior", "só superior", "revisional"]) {
    const specific = planAutomation({
      text: blephMessage.replace("blefaroplastia é", "blefaroplastia " + scope + " é"),
      messageType: "text",
      templateId: blephLink.dataset.templateId,
    });
    assert.equal(specific.route, "human_review", scope);
    assert.equal(specific.reason, "surgical_price_review", scope);
    assert.equal(specific.procedure, "blefaroplastia", scope);
    assert.equal(specific.automaticAllowed, false, scope);
  }
});

test("cervical consultation labels keep the neutral prefill and attributed journey", () => {
  for (const location of ["header", "hero", "consultation", "final", "footer", "sticky", "video", "other"]) {
    const link = {
      addEventListener() {},
      dataset: { ctaLocation: location, procedure: "lifting-cervical", track: "whatsapp" },
      href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
      matches() { return true; },
      textContent: "Conversar sobre a consulta",
    };
    const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4consultation";
    const { debug, localStorage } = loadAttribution({
      consent: "denied",
      journeyEnabled: true,
      links: [link],
      pathname: "/lifting-cervical/",
      readyState: "complete",
      search: `?utm_source=google&utm_medium=cpc&utm_campaign=G26CERV&gclid=${gclid}`,
    });
    const message = new URL(link.href).searchParams.get("text");
    assert.equal(link.textContent, "Conversar sobre a consulta", location);
    assert.equal(
      message.split("\n\n")[0],
      "Olá! Tenho interesse em cervicoplastia (lifting cervical) com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.",
    );
    assert.equal(link.dataset.procedure, "lifting-cervical");
    assert.equal(link.dataset.ctaLocation, location);
    assert.equal(link.dataset.track, "whatsapp");
    assert.match(message, /Ref\. G26CERV-lifting-cervical/);
    assert.match(message, /JID: J1_[A-Za-z0-9_-]{22}/);
    assert.equal(message.includes(gclid), false);
    assert.equal(localStorage.getItem("amanda_marketing_attribution"), null);
    const envelope = debug.journeyEnvelopeForLink(link);
    assert.equal(envelope.first_touch.campaign_code, "G26CERV");
    assert.equal(envelope.click_ids.gclid, gclid);
    assert.equal(envelope.cta.page_path, "/lifting-cervical/");
    assert.equal(envelope.cta.location, location);
    assert.equal(envelope.cta.template_id, "procedure_evaluation_v1");
    assert.equal(envelope.conversion_path, "google_site_whatsapp");
    assertPrefillDoesNotQualify(link, message);
    const plan = planAutomation({
      text: message,
      messageType: "text",
      templateId: link.dataset.templateId,
    });
    assert.equal(plan.route, "standard_reply");
    assert.equal(plan.reason, "known_procedure");
    assert.equal(plan.marketingPrefill, true);
    assert.equal(plan.prefillTemplateId, "procedure_evaluation_v1");
  }
});

test("keeps the Google click ID across pages in the same unconsented session", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4session";
  const firstPage = loadAttribution({
    consent: "denied",
    readyState: "complete",
    search: `?gclid=${gclid}`,
  });
  const stored = firstPage.sessionStorage.getItem(
    "amanda_marketing_attribution",
  );

  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "final", procedure: "blefaroplastia" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() {
      return true;
    },
    textContent: "Ver horários",
  };
  loadAttribution({
    consent: "denied",
    links: [link],
    readyState: "complete",
    sessionInitial: { amanda_marketing_attribution: stored },
  });

  const message = new URL(link.href).searchParams.get("text");
  assert.match(message, /Ref\. G26ADS-blefaroplastia/);
  assert.match(message, new RegExp(`GCLID: ${gclid}$`));
});

test("treats GBRAID and WBRAID as consent-independent Google click IDs", () => {
  for (const param of ["gbraid", "wbraid"]) {
    const value = `0AAAAA_${param}_example`;
    const { debug } = loadAttribution({
      consent: "denied",
      search: `?${param}=${value}`,
    });
    assert.equal(debug.readAttributionFromUrl()[param], value);
  }
});

test("does not load or send any external measurement on an unconsented click", () => {
  const listeners = {};
  const link = {
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    closest() {
      return null;
    },
    dataset: { ctaLocation: "hero", procedure: "lifting-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };
  const { window } = loadAttribution({
    consent: "denied",
    links: [link],
    readyState: "complete",
    search: "?gclid=CjwKCAjwsrbTBhAvEiwA0Bpp4nomeasure",
    setupSource: `
      window.__measurementCalls = [];
      window.gtag = function () { window.__measurementCalls.push(Array.from(arguments)); };
      window.AmandaConsent = {
        prepareMinimalWhatsAppMeasurement: function () { window.__minimalPrepared = true; }
      };
    `,
  });

  listeners.click();

  assert.equal(window.__measurementCalls.length, 0);
  assert.equal(window.__minimalPrepared, undefined);
  assert.equal(window.__amandaLastMeasurementEvent.mode, "attribution_only");
});

test("sends Google measurement after consent is granted", () => {
  const listeners = {};
  const link = {
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    closest() {
      return null;
    },
    dataset: { ctaLocation: "final", procedure: "blefaroplastia" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() {
      return true;
    },
    textContent: "Ver horários",
  };
  const { window } = loadAttribution({
    consent: "granted",
    links: [link],
    readyState: "complete",
    setupSource: `
      window.AMANDA_TRACKING_CONFIG.ga4Id = "G-TEST";
      window.AMANDA_TRACKING_CONFIG.googleAdsId = "AW-TEST";
      window.AMANDA_TRACKING_CONFIG.googleAdsConversionLabel = "LABEL";
      window.__measurementCalls = [];
      window.gtag = function () { window.__measurementCalls.push(Array.from(arguments)); };
    `,
  });

  listeners.click();

  assert.equal(window.__measurementCalls.length, 2);
  assert.equal(window.__measurementCalls[0][1], "whatsapp_click");
  assert.deepEqual(
    JSON.parse(JSON.stringify(window.__measurementCalls[0][2])),
    {
      event_category: "engagement",
      contact_channel: "whatsapp",
      measurement_state: "consented",
      transport_type: "beacon",
      send_to: "G-TEST",
    },
  );
  for (const forbidden of [
    "event_label",
    "page_type",
    "content_group",
    "cta_location",
    "cta_text",
    "page_path",
  ]) {
    assert.equal(Object.hasOwn(window.__measurementCalls[0][2], forbidden), false);
  }
  assert.equal(window.__measurementCalls[1][1], "conversion");
  assert.equal(window.__amandaLastMeasurementEvent.mode, "consented");
});

test("every organic site CTA gets a stable SITE reference", () => {
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "hero", procedure: "avaliacao-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1%2C%20vim%20pelo%20site.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };

  loadAttribution({
    consent: "denied",
    links: [link],
    readyState: "complete",
  });

  const message = new URL(link.href).searchParams.get("text");
  assert.match(
    message,
    /^Olá! Tenho interesse em avaliação facial com a Dra\. Amanda e gostaria de entender melhor como funciona a avaliação\./,
  );
  assert.match(message, /Ref\. SITE-avaliacao-facial$/);
  assert.equal(link.dataset.templateId, "procedure_evaluation_v1");
});

test("does not infer direct traffic from an absent referrer", () => {
  const { debug } = loadAttribution({
    consent: "denied",
    journeyEnabled: true,
    pathname: "/avaliacao-facial/",
    readyState: "complete",
  });
  const state = debug.updateJourneyFromCurrentPage();
  assert.equal(state.first_touch.origin, "Desconhecida");
  assert.equal(state.first_touch.channel, "unknown");
  assert.equal(state.first_touch.referrer_type, "missing");
  const envelope = debug.journeyEnvelopeForLink({
    dataset: { ctaLocation: "hero" },
  });
  assert.equal(envelope.conversion_path, "unknown");
  assert.equal(envelope.confidence, "unknown");
  assert.equal(envelope.fallback_reason, "origin_unknown");
});

test("M26F02S survives the site journey without consent or duplicate prefixes", () => {
  const firstPage = loadAttribution({
    consent: "denied",
    readyState: "complete",
    search: "?origem=M26F02S&utm_source=meta&utm_medium=paid_social&utm_campaign=M26F02S",
  });
  const stored = firstPage.sessionStorage.getItem(
    "amanda_marketing_attribution",
  );
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "hero", procedure: "avaliacao-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1%2C%20vim%20pelo%20site.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };
  const secondPage = loadAttribution({
    consent: "denied",
    links: [link],
    readyState: "complete",
    sessionInitial: { amanda_marketing_attribution: stored },
  });

  secondPage.debug.updateAllWhatsAppLinks();
  const message = new URL(link.href).searchParams.get("text");
  assert.match(message, /Ref\. M26F02S-avaliacao-facial$/);
  assert.equal((message.match(/M26F02S/g) || []).length, 1);
});

test("M26C02S carries the cervical campaign, creative, landing and CTA to WhatsApp", () => {
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "video", procedure: "lifting-cervical" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1%2C%20quero%20saber%20mais.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };
  const { debug } = loadAttribution({
    consent: "denied",
    journeyEnabled: true,
    links: [link],
    pathname: "/lifting-cervical/",
    readyState: "complete",
    search:
      "?origem=M26C02S&utm_source=meta&utm_medium=paid_social" +
      "&utm_campaign=M26C02S&utm_content=C07H01" +
      "&meta_campaign_id=120000000000000100" +
      "&meta_adset_id=120000000000000101" +
      "&meta_ad_id=120000000000000102",
  });

  const envelope = debug.journeyEnvelopeForLink(link);
  const message = new URL(link.href).searchParams.get("text");
  assert.match(
    message,
    /^Olá! Tenho interesse em cervicoplastia \(lifting cervical\) com a Dra\. Amanda e gostaria de entender melhor como funciona a avaliação\./,
  );
  assert.match(message, /Ref\. M26C02S-C07H01-lifting-cervical/);
  assert.match(message, /JID: J1_[A-Za-z0-9_-]{22}/);
  assert.equal(link.textContent, "Conversar sobre a consulta");
  assert.equal(envelope.first_touch.origin, "Meta Ads");
  assert.equal(envelope.first_touch.campaign_code, "M26C02S");
  assert.equal(envelope.first_touch.creative_code, "C07H01");
  assert.equal(envelope.first_touch.meta_campaign_id, "120000000000000100");
  assert.equal(envelope.first_touch.meta_adset_id, "120000000000000101");
  assert.equal(envelope.first_touch.meta_ad_id, "120000000000000102");
  assert.equal(envelope.first_touch.page_path, "/lifting-cervical/");
  assert.equal(envelope.cta.page_path, "/lifting-cervical/");
  assert.equal(envelope.cta.location, "video");
  assert.equal(envelope.cta.template_id, "procedure_evaluation_v1");
  assert.equal(envelope.conversion_path, "meta_site_whatsapp");
  assert.equal(envelope.confidence, "observed");
  assert.equal(envelope.fallback_reason, "");
});

test("creates a PII-free journey envelope for Meta site and registers it on click", () => {
  const listeners = {};
  const link = {
    addEventListener(type, listener) {
      listeners[type] = listener;
    },
    closest() {
      return null;
    },
    dataset: { ctaLocation: "hero", procedure: "avaliacao-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1%2C%20vim%20pelo%20site.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };
  const loaded = loadAttribution({
    consent: "denied",
    journeyEnabled: true,
    links: [link],
    pathname: "/avaliacao-facial/",
    readyState: "complete",
    search:
      "?origem=M26F02S&utm_source=meta&utm_medium=paid_social" +
      "&utm_campaign=M26F02S&utm_content=C01H01" +
      "&meta_campaign_id=120000000000000000" +
      "&meta_adset_id=120000000000000001" +
      "&meta_ad_id=120000000000000002",
  });

  const message = new URL(link.href).searchParams.get("text");
  const preparedToken = message.match(/JID: (J1_[A-Za-z0-9_-]{22})/)[1];
  assert.match(message, /Ref\. M26F02S-C01H01-avaliacao-facial/);
  listeners.click();
  assert.equal(loaded.window.__beaconCalls.length, 1);
  assert.equal(
    loaded.window.__beaconCalls[0].url,
    "/.netlify/functions/attribution-journey",
  );
  const envelope = JSON.parse(loaded.window.__beaconCalls[0].body);
  const clickedMessage = new URL(link.href).searchParams.get("text");
  const clickedToken = clickedMessage.match(/JID: (J1_[A-Za-z0-9_-]{22})/)[1];
  assert.notEqual(clickedToken, preparedToken);
  assert.equal(envelope.token, clickedToken);
  assert.equal(envelope.first_touch.origin, "Meta Ads");
  assert.equal(envelope.first_touch.campaign_code, "M26F02S");
  assert.equal(envelope.first_touch.creative_code, "C01H01");
  assert.equal(envelope.first_touch.meta_adset_id, "120000000000000001");
  assert.equal(envelope.cta.page_path, "/avaliacao-facial/");
  assert.equal(envelope.cta.location, "hero");
  assert.equal(envelope.conversion_path, "meta_site_whatsapp");
  assert.equal(envelope.confidence, "observed");
  assert.equal(/5511961957144|OlÃ¡|mensagem/i.test(loaded.window.__beaconCalls[0].body), false);

  listeners.click();
  assert.equal(loaded.window.__beaconCalls.length, 2);
  const secondEnvelope = JSON.parse(loaded.window.__beaconCalls[1].body);
  const secondMessage = new URL(link.href).searchParams.get("text");
  const secondToken = secondMessage.match(/JID: (J1_[A-Za-z0-9_-]{22})/)[1];
  assert.notEqual(secondToken, clickedToken);
  assert.equal(secondEnvelope.token, secondToken);

  const retries = [];
  loaded.window.fetch = (url, options) => {
    retries.push({ url, ...options });
    return Promise.resolve();
  };
  listeners.click();
  assert.equal(retries.length, 0);
  loaded.window.navigator.sendBeacon = (url, body) => {
    loaded.window.__beaconCalls.push({url,body});
    return false;
  };
  listeners.click();
  assert.equal(retries.length, 1);
  assert.equal(retries[0].keepalive, true);
  assert.equal(retries[0].url, loaded.window.__beaconCalls.at(-1).url);
  assert.equal(retries[0].body, loaded.window.__beaconCalls.at(-1).body);
});

test("enabled journey transports Google click IDs without exposing them in WhatsApp text", () => {
  const listeners = {};
  const link = {
    addEventListener(type, listener) { listeners[type] = listener; },
    closest() { return null; },
    dataset: { ctaLocation: "hero", procedure: "blefaroplastia" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() { return true; },
    textContent: "Falar com a equipe",
  };
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4journey";
  const loaded = loadAttribution({
    consent: "denied",
    journeyEnabled: true,
    links: [link],
    pathname: "/blefaroplastia/",
    readyState: "complete",
    search: `?utm_source=google&utm_medium=cpc&utm_campaign=G26BLEF&gclid=${gclid}`,
  });
  listeners.click();
  const message = new URL(link.href).searchParams.get("text");
  const envelope = JSON.parse(loaded.window.__beaconCalls[0].body);
  assert.equal(message.includes(gclid), false);
  assert.doesNotMatch(message, /\bGCLID:/);
  assert.match(message, /JID: J1_[A-Za-z0-9_-]{22}/);
  assert.equal(envelope.click_ids.gclid, gclid);
});

test("secondary Google campaigns preserve campaign, ad group and landing in the first-party journey", () => {
  const cases = [
    {
      campaign: "G26MAMA",
      adGroup: "ag_mastopexia",
      pathname: "/mastopexia/",
      procedure: "mastopexia",
    },
    {
      campaign: "G26CORP",
      adGroup: "ag_abdominoplastia",
      pathname: "/abdominoplastia/",
      procedure: "abdominoplastia",
    },
  ];

  for (const item of cases) {
    const link = {
      addEventListener() {},
      closest() { return null; },
      dataset: { ctaLocation: "hero", procedure: item.procedure },
      href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
      matches() { return true; },
      textContent: "Falar com a equipe",
    };
    const loaded = loadAttribution({
      consent: "denied",
      journeyEnabled: true,
      links: [link],
      pathname: item.pathname,
      readyState: "complete",
      search:
        `?utm_source=google&utm_medium=cpc&utm_campaign=${item.campaign}` +
        `&utm_adgroup=${item.adGroup}&gclid=CjwKCAjwsrbTBhAvEiwA0Bpp4${item.campaign}`,
    });
    const envelope = loaded.debug.journeyEnvelopeForLink(link);
    assert.equal(envelope.first_touch.campaign_code, item.campaign);
    assert.equal(envelope.first_touch.adgroup_code, item.adGroup.toUpperCase());
    assert.equal(envelope.first_touch.page_path, item.pathname);
    assert.equal(envelope.cta.location, "hero");
    assert.equal(envelope.conversion_path, "google_site_whatsapp");
  }
});

test("preserves first Meta touch and classifies a consented later return", () => {
  const firstPage = loadAttribution({
    consent: "granted",
    journeyEnabled: true,
    pathname: "/avaliacao-facial/",
    randomSeed: 5,
    readyState: "complete",
    search:
      "?origem=M26F02S&utm_source=meta&utm_medium=paid_social" +
      "&utm_campaign=M26F02S&utm_content=C01H01",
  });
  const persisted = firstPage.localStorage.getItem(
    "amanda_attribution_journey_v1",
  );
  assert.ok(persisted);

  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "final", procedure: "blefaroplastia" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };
  const returnPage = loadAttribution({
    consent: "granted",
    journeyEnabled: true,
    links: [link],
    localInitial: { amanda_attribution_journey_v1: persisted },
    pathname: "/blefaroplastia/",
    randomSeed: 71,
    readyState: "complete",
    runLoaderFirst: true,
  });
  const envelope = returnPage.debug.journeyEnvelopeForLink(link);
  assert.equal(envelope.first_touch.origin, "Meta Ads");
  assert.equal(envelope.first_touch.page_path, "/avaliacao-facial/");
  assert.equal(envelope.last_touch.channel, "unknown");
  assert.equal(envelope.last_touch.referrer_type, "missing");
  assert.equal(envelope.last_non_direct_touch.campaign_code, "M26F02S");
  assert.equal(envelope.cta.page_path, "/blefaroplastia/");
  assert.equal(envelope.conversion_path, "meta_site_return_whatsapp");
});

test("keeps exact click IDs after explicit consent", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4example";
  const { debug } = loadAttribution({
    consent: "granted",
    search: `?utm_campaign=LF01&gclid=${gclid}`,
  });

  assert.equal(debug.readAttributionFromUrl().gclid, gclid);
});

test("continues adding the exact click ID after explicit consent", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4example";
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "hero", procedure: "lifting-facial" },
    href: "https://wa.me/5511961957144?text=Ol%C3%A1.%0A%0ARefer%C3%AAncia%3A%20Lifting%20facial",
    matches() {
      return true;
    },
    textContent: "Falar com a equipe",
  };

  loadAttribution({
    consent: "granted",
    links: [link],
    readyState: "complete",
    search: `?gclid=${gclid}`,
  });

  const message = new URL(link.href).searchParams.get("text");
  assert.match(message, /Ref\. G26ADS-lifting-facial/);
  assert.match(message, new RegExp(`GCLID: ${gclid}$`));
});

test("stored click IDs remain available in the session without consent", () => {
  const gclid = "previous-click-id";
  const { debug, sessionStorage } = loadAttribution({
    consent: "denied",
    sessionInitial: {
      amanda_marketing_attribution: JSON.stringify({
        utm_campaign: "LF01",
        gclid,
      }),
    },
  });

  assert.deepEqual(
    JSON.parse(JSON.stringify(debug.loadStoredAttribution())),
    { utm_campaign: "LF01", gclid },
  );
  assert.deepEqual(
    JSON.parse(sessionStorage.getItem("amanda_marketing_attribution")),
    { utm_campaign: "LF01", gclid },
  );
});

test("the consent loader preserves session click IDs while announcing denial", () => {
  assert.match(loaderSource, /'amanda_marketing_attribution'/);
  assert.match(loaderSource, /consentIndependentClickIdKeys/);
  assert.match(loaderSource, /sessionStorage\.setItem\(marketingAttributionStorageKey/);
  assert.match(loaderSource, /CustomEvent\('amanda:consent-denied'\)/);
});

test("revoking consent clears optional attribution but preserves session click IDs", () => {
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4revoke";
  const manager = loadConsentManager({
    local: {
      amanda_tracking_consent: "granted",
      amanda_click_id_gclid: "legacy-persistent-id",
      amanda_marketing_attribution: JSON.stringify({ gclid }),
      amanda_first_touch: "optional",
      amanda_attribution_journey_v1: JSON.stringify({ version: 1, persistent: true }),
    },
    session: {
      amanda_click_id_gclid: JSON.stringify({
        value: gclid,
        expiresAt: Date.now() + 60_000,
      }),
      amanda_marketing_attribution: JSON.stringify({
        utm_campaign: "LF01",
        gclid,
      }),
      amanda_first_touch: "optional",
      amanda_attribution_journey_v1: JSON.stringify({ version: 1, operational: true }),
    },
  });

  manager.window.AmandaConsent.revoke();

  assert.equal(manager.localStorage.getItem("amanda_click_id_gclid"), null);
  assert.equal(manager.localStorage.getItem("amanda_marketing_attribution"), null);
  assert.equal(manager.localStorage.getItem("amanda_first_touch"), null);
  assert.equal(manager.localStorage.getItem("amanda_attribution_journey_v1"), null);
  assert.ok(manager.sessionStorage.getItem("amanda_click_id_gclid"));
  assert.deepEqual(
    JSON.parse(manager.sessionStorage.getItem("amanda_marketing_attribution")),
    { gclid },
  );
  assert.equal(manager.sessionStorage.getItem("amanda_first_touch"), null);
  assert.ok(manager.sessionStorage.getItem("amanda_attribution_journey_v1"));
  assert.ok(manager.dispatched.includes("amanda:consent-denied"));
});

test("otoplasty campaign keeps campaign, creative and child journey in the WhatsApp reference", () => {
  const link = {
    addEventListener() {},
    dataset: { ctaLocation: "hero" },
    href: "https://wa.me/5511961957144?text=Mensagem%20antiga.%20Ref.%20OT02",
    matches() {
      return true;
    },
    querySelector() {
      return null;
    },
    textContent: "Falar com a equipe",
  };

  loadAttribution({
    links: [link],
    procedure: "otoplastia-infantil",
    readyState: "complete",
    search: "?origem=M26O01W&utm_source=instagram&utm_medium=paid_social&utm_campaign=M26O01W&utm_content=DbHKuWfGP_N",
    setupSource: otoplastySource,
  });

  const message = new URL(link.href).searchParams.get("text");
  assert.match(message, /criança ou adolescente/);
  assert.match(message, /Ref\. M26O01W-DbHKuWfGP_N-OT02$/);
  assert.equal(link.dataset.originalReference, "OT02");
  assert.equal(link.textContent, "Entender a avaliação");
});

test("face actions retain the selected request and rotate only the transport identifier", () => {
  for (const consent of ["denied","granted"]) {
    for (const channel of ["google","facebook","direct"]) {
      const listeners={};
      const link={dataset:{siteContact:"face",chat:"agenda",procedure:"lifting-facial-preco",ctaLocation:"hero",prefillIntent:"consultation",requestText:"Olá! Quais são os horários disponíveis para uma consulta de lifting facial com a Dra. Amanda?"},
        href:"https://wa.me/5511961957144?text=Ol%C3%A1",textContent:"Consultar horários",matches(){return true},addEventListener(k,f){listeners[k]=f}};
      const campaign=channel==="google"?"G26LIFT":channel==="facebook"?"M26F02S":"SITE";
      const env=loadAttribution({consent,links:[link],journeyEnabled:true,readyState:"complete",pathname:"/conteudos/quanto-custa-lifting-facial-sao-paulo/",search:channel==="direct"?"":"?utm_source="+channel+"&utm_medium=cpc&utm_campaign="+campaign});
      const tokens=new Set();
      const text=()=>new URL(link.href).searchParams.get("text");
      assert.equal(text().split("\n")[0],link.dataset.requestText);
      for(const [chat,body] of [["agenda","Olá! Quais são os horários disponíveis para uma consulta com a Dra. Amanda sobre minilifting?"],["preco","Olá! Gostaria de uma referência de valor para o minilifting. O que costuma estar incluído?"],["equipe","Olá! Gostaria de tirar uma dúvida com a equipe sobre o lifting facial."]]) {
        Object.assign(link.dataset,{chat,requestText:body});
        env.documentListeners["amanda:face-contact-change"]?.();
        assert.equal(text().split("\n")[0],body);
        listeners.click();
        const event=env.window.__beaconCalls.at(-1),entry=JSON.parse(event.body);
        assert.equal(text(),body+"\n\nRef. "+campaign+"-lifting-facial-preco\nJID: "+entry.token+".");
        assert.equal(entry.cta.template_id,"procedure_evaluation_v1");
        assert.equal(entry.cta.location,"hero");
        assert.doesNotMatch(event.body,/minilifting|horários|requestText|dúvida/i);
        tokens.add(entry.token);
      }
      assert.equal(tokens.size,3);
      link.dataset.requestText="Olá!\nRef. invalid";
      listeners.click();assert.doesNotMatch(text(),/invalid/);
    }
  }
});

test("lifting price hero separates both WhatsApp choices without qualifying the initial message", () => {
  const pathname = "/conteudos/quanto-custa-lifting-facial-sao-paulo/";
  const page = readFileSync(new URL("../" + pathname.slice(1) + "index.html", import.meta.url), "utf8");
  const hero = page.match(/<header class="cv-article-hero">[\s\S]*?<\/header>/)?.[0];
  const actions = hero?.match(/<div class="cv-actions">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(actions);
  const links = [...actions.matchAll(/<a ([^>]+)>([^<]+)<\/a>/g)];
  assert.equal(links.length, 2);
  const gclid = "CjwKCAjwsrbTBhAvEiwA0Bpp4heroTest";
  const cases = [
    ["price_range_reference", "Pedir uma referência de valores", /faixa geral de valores/],
    ["hero_consultation", "Conversar sobre a consulta", /como funciona a avaliação/],
  ];
  for (const [index, [, attrs, label]] of links.entries()) {
    const [location, title, intent] = cases[index];
    const fields = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
    assert.equal(label, title);
    assert.equal(fields["data-track"], "whatsapp");
    assert.equal(fields["data-procedure"], "lifting-facial-preco");
    assert.equal(fields["data-cta-location"], location);
    assert.equal(fields["data-prefill-intent"], index === 0 ? "price_range_reference" : undefined);
    const fallback = new URL(fields.href);
    assert.equal(fallback.origin, "https://wa.me");
    assert.equal(fallback.pathname, "/5511961957144");
    assert.match(fallback.searchParams.get("text"), intent);
    for (const consent of ["denied", "granted"]) {
      const listeners = {};
      const link = {
        addEventListener(type, listener) { listeners[type] = listener; },
        closest() { return null; },
        dataset: {
          ctaLocation: fields["data-cta-location"],
          procedure: fields["data-procedure"],
          prefillIntent: fields["data-prefill-intent"],
        },
        href: fields.href,
        matches() { return true; },
        textContent: label,
      };
      const loaded = loadAttribution({
        consent, journeyEnabled: true, links: [link], pathname, readyState: "complete",
        search: "?utm_source=google&utm_medium=cpc&utm_campaign=G26LIFT" +
          "&utm_adgroup=ag_lifting_facial_preco&gclid=" + gclid,
      });
      listeners.click();
      const text = new URL(link.href).searchParams.get("text");
      assert.match(text, intent);
      assert.doesNotMatch(text, cases[1 - index][2]);
      assert.match(text, /JID: J1_[A-Za-z0-9_-]{22}/);
      assert.equal(text.includes(gclid), false);
      assertPrefillDoesNotQualify(link, text);
      const calls = loaded.window.__beaconCalls;
      assert.equal(calls.length, 1);
      const envelope = JSON.parse(calls[0].body);
      assert.equal(envelope.cta.location, location);
      assert.equal(envelope.first_touch.campaign_code, "G26LIFT");
      assert.equal(envelope.first_touch.adgroup_code, "AG_LIFTING_FACIAL_PRECO");
      assert.equal(envelope.first_touch.page_path, pathname);
      assert.equal(envelope.click_ids.gclid, gclid);
      assert.equal(envelope.conversion_path, "google_site_whatsapp");
    }
  }
});

function syntheticContact(options = {}) {
  const events = {};
  const link = {
    dataset: { procedure: "home", ctaLocation: "sticky" },
    href: "https://wa.me/00000000000?text=Ol%C3%A1",
    matches() { return true; },
    addEventListener(type, handler) { events[type] = handler; },
  };
  const env = loadAttribution({
    journeyEnabled: true, readyState: "complete", links: [link],
    search: "?utm_campaign=G26MARCA&utm_adgroup=ag_marca&utm_content=123456&gclid=TestCase_ABC123",
    ...options,
  });
  return { ...env, events, message: () => new URL(link.href).searchParams.get("text") };
}

test("sem armazenamento de sessão, preservar a origem sem dar crédito ao clique", () => {
  const page = syntheticContact({
    setupSource: "sessionStorage.setItem = () => { throw Error('quota'); };",
  });
  page.events.click();
  const record = JSON.parse(page.window.__beaconCalls[0].body);
  assert.deepEqual(record.click_ids, {}); assert.equal(record.confidence, "partial");
  assert.equal(record.first_touch.adgroup_code, "AG_MARCA");
  assert.match(page.message(), /Ref\. G26MARCA-123456-home/);
  assert.doesNotMatch(page.message(), /TestCase/);
  assert.equal(page.localStorage.getItem("amanda_attribution_journey_v1"), null);
});

test("clique do meio registra só a abertura do link, sem reutilizar o código preparado", () => {
  const page = syntheticContact();
  const before = page.message();
  page.events.auxclick?.({ button: 2 });
  assert.equal(page.window.__beaconCalls.length, 0);
  page.events.auxclick?.({ button: 1 });
  assert.equal(page.window.__beaconCalls.length, 1);
  const record = JSON.parse(page.window.__beaconCalls[0].body);
  assert.notEqual(page.message(), before);
  assert.ok(page.message().endsWith(record.token + "."));
});

test("do guia ao WhatsApp, digitar sem espaço preserva a pergunta, a campanha e o clique", async () => {
  const { extractAttributionJourneyToken, saveAttributionJourney, resolveAttributionJourney } =
    await import("../netlify/functions/lib/attribution-journey-store.mjs");
  const { stripAttributionTransportToken, classifyAttribution } =
    await import("../netlify/functions/ycloud-webhook.mjs");
  for (const consent of ["granted", "denied"]) {
    const landing = "/conteudos/quanto-custa-lifting-facial-sao-paulo/";
    const first = loadAttribution({ journeyEnabled: true, readyState: "complete", pathname: landing,
      consent, search: "?utm_campaign=G26LIFT&utm_adgroup=ag_lifting_facial_preco&gbraid=MixedCase_AbC123" });
    const keys = ["amanda_attribution_journey_v1", "amanda_attribution_session_v1", "amanda_marketing_attribution"];
    const page = syntheticContact({ consent, search: "", pathname: "/", setupSource:"document.referrer = new URL('"+landing+"?gbraid=MixedCase_AbC123',window.location.href).href;",
      sessionInitial: Object.fromEntries(keys.map(key => [key, first.sessionStorage.getItem(key)])) });
    page.events.click();
    const body = JSON.parse(page.window.__beaconCalls[0].body);
    const records = new Map();
    const getStoreImpl = () => ({
      async setJSON(key, data, conditions) {
        const entry = records.get(key);
        if ((conditions.onlyIfNew && entry) || (conditions.onlyIfMatch && conditions.onlyIfMatch !== entry?.etag))
          return { modified: false };
        records.set(key, { etag: entry ? "second" : "first", data });
        return { modified: true };
      },
      async get(key) { return records.get(key)?.data; },
      async getWithMetadata(key) { return records.get(key); },
    });
    await saveAttributionJourney(body, { getStoreImpl });
    const inbound = page.message() + "Quanto custa a consulta?";
    const token = extractAttributionJourneyToken(inbound);
    assert.equal(token, body.token);
    const journey = await resolveAttributionJourney(token, { getStoreImpl, claimantId: "C1_" + "x".repeat(43) });
    const text = stripAttributionTransportToken(inbound);
    assert.match(text, /Ref\. G26LIFT-home\nQuanto custa a consulta\?$/);
    assert.doesNotMatch(text, /JID|J1_|MixedCase/);
    assert.equal(journey.first_touch.page_path, landing);
    assert.equal(journey.first_touch.adgroup_code, "AG_LIFTING_FACIAL_PRECO");
    assert.equal(journey.cta.page_path, "/");
    assert.equal(journey.cta.location, "sticky");
    const result = classifyAttribution({}, {}, text, journey);
    assert.equal(result.platform, "Google");
    assert.equal(result.clickIds.gbraid, "MixedCase_AbC123");
    assert.ok(!JSON.stringify(result).includes(token));
  }
});

test("o aviso explica o clique sem envio e a política detalha a origem e o código do anúncio", () => {
  const policy = readFileSync(new URL("../privacidade/index.html", import.meta.url), "utf8");
  const face = readFileSync(new URL("../scripts/face/face.js", import.meta.url), "utf8");
  assert.match(face, /banner\.querySelector\("\.privacy-note"\)/);
  assert.match(face, /copy\.append\(title, question, note\)/);
  const note = loaderSource.match(/<details class="privacy-note">([\s\S]+?)<\/details>/)?.[1];
  assert.match(note, /<summary>O que acontece ao abrir o WhatsApp\?<\/summary>/);
  assert.match(note, /como você chegou ao site e o código do anúncio.*recusar os cookies.*sem enviar a mensagem/);
  assert.match(loaderSource, /var first = banner\.querySelector\('\.privacy-note summary'\)/);
  assert.match(loaderSource, /cookies para medir as visitas e avaliar nossos anúncios/);
  assert.match(loaderSource, /<a class="privacy-policy" href="\/privacidade\/">/);
  const summary = policy.split('class="legal-summary"')[1].split("</div>")[0];
  assert.match(summary, /abrir o WhatsApp.*origem da visita e o código do anúncio.*recusar os cookies e não enviar a mensagem/);
  assert.match(policy, /GCLID[\s\S]*GBRAID[\s\S]*WBRAID[\s\S]*servidor da clínica[\s\S]*30 dias/);
  assert.doesNotMatch(policy, /para ser incluído na mensagem/);
  assert.match(loaderSource, /overflow-y:auto;max-height:calc\(100vh/);
});

test("um clique novo não recebe o anúncio ou o identificador do toque anterior",()=>{
  const first=syntheticContact();
  const keys=["amanda_attribution_journey_v1","amanda_attribution_session_v1","amanda_marketing_attribution"];
  const session = page => Object.fromEntries(keys.map(k=>[k,page.sessionStorage.getItem(k)]));
  const second=syntheticContact({sessionInitial:session(first),search:"?utm_campaign=G26LIFT&gbraid=MixedCase_AbC123"});
  const next=syntheticContact({sessionInitial:session(second),search:"",setupSource:"document.referrer=new URL('/?gbraid=MixedCase_AbC123',window.location.href).href;"});
  for(const page of [second,next]){
    page.events.click();
    const env=JSON.parse(page.window.__beaconCalls[0].body);
    assert.equal(env.first_touch.campaign_code,"G26MARCA");
    assert.equal(env.first_touch.creative_code,"123456");
    assert.equal(env.last_non_direct_touch.campaign_code,"G26LIFT");
    assert.equal(env.last_non_direct_touch.creative_code,"");
    assert.deepEqual(env.click_ids,{gbraid:"MixedCase_AbC123"});
    assert.match(page.message(),/Ref\. G26LIFT-home/);
    assert.doesNotMatch(page.message(),/123456|MixedCase|TestCase/);
  }
  const third=syntheticContact({sessionInitial:session(second),search:"?utm_campaign=G26MAMA"});
  third.events.click();
  assert.deepEqual(JSON.parse(third.window.__beaconCalls[0].body).click_ids,{});
});
test("Gemini identificado pelo referenciador não é busca orgânica",()=>{
  for(const [host,channel] of [["gemini.google.com","ai_referral"],["www.google.com.br","organic_search"],["chatgpt.com","ai_referral"]]){
    const page=syntheticContact({search:"",setupSource:"document.referrer='https://"+host+"/';"});
    assert.equal(page.debug.updateJourneyFromCurrentPage().first_touch.channel,channel);
  }
});

test("um documento sem confirmação independente preserva a primeira origem e retém o crédito atual",()=>{
  const first=syntheticContact();
  const keys=["amanda_attribution_journey_v1","amanda_attribution_session_v1","amanda_marketing_attribution"];
  const next=syntheticContact({search:"",sessionInitial:Object.fromEntries(keys.map(k=>[k,first.sessionStorage.getItem(k)]))});
  next.events.click();
  const envelope=JSON.parse(next.window.__beaconCalls[0].body);
  assert.equal(envelope.first_touch.campaign_code,"G26MARCA");
  assert.equal(envelope.confidence,"partial");
  assert.deepEqual(envelope.click_ids,{});
});

test("a origem concorrente impede crédito direto e um clique cancelado não cria vínculo",()=>{
  for(const parameter of ["utm_source=m.facebook.com","utm_source=chat.openai.com","utm_medium=organic","meta_adset_id=12345"]){
    const page=syntheticContact({search:"?gclid=MixedCase_AbC123&utm_campaign=G26BLEF&"+parameter});
    page.events.click({defaultPrevented:true});
    assert.equal(page.window.__beaconCalls?.length||0,0);
    page.events.click();
    assert.deepEqual(JSON.parse(page.window.__beaconCalls[0].body).click_ids,{});
  }
});

test("grupo conflitante e mídia incompatível não recebem crédito de anúncio",()=>{
  for (const params of ["utm_adgroup=abc&UTM_ADGROUP=def","utm_medium=paid.social","utm_medium=e-mail",
      "utm_medium=social_media","utm_source=chatgpt.com&utm_adgroup=abc"]) {
    const page=syntheticContact({search:"?gclid=MixedCase_AbC123&utm_campaign=G26BLEF&utm_content=111111111111&"+params});
    page.events.click();
    const envelope=JSON.parse(page.window.__beaconCalls[0].body);
    assert.deepEqual(envelope.click_ids,{},params);
    assert.equal(envelope.first_touch.adgroup_code||"","",params);
    assert.equal(envelope.first_touch.creative_code||"","",params);
  }
});

test("recusa sobrevive à falha simultânea e o histórico é limpo após o reparo",()=>{
  const history={state:{proof:"controle"},replaceState(value){this.state=value}};
  const local={amanda_tracking_consent:"granted"};
  const failed=loadConsentManager({local,history,fault:true});
  failed.window.AmandaConsent.revoke();
  assert.equal(history.state.amanda_tracking_consent_revoked,true);
  const restored=loadConsentManager({local,history});
  assert.equal(restored.window.AmandaConsent.getState(),"denied");
  assert.equal(restored.localStorage.getItem("amanda_tracking_consent"),"denied");
  assert.deepEqual({...history.state},{proof:"controle"});
  assert.equal(loadConsentManager({local:{amanda_tracking_consent:"granted"},history}).window.AmandaConsent.getState(),"granted");
});

test("a aba receptora preserva a recusa até recuperar o armazenamento sem retransmitir", () => {
  const history = {state:{proof:"aba B"}, replaceState(value) {this.state=value}};
  const local = {amanda_tracking_consent:"granted"};
  let receiver, sent=0;
  class Channel {
    constructor() { receiver=this; }
    postMessage() { sent++; }
  }
  const peer = loadConsentManager({local, history, channel:Channel, fault:true});
  receiver.onmessage({data:"denied"});
  assert.equal(sent, 0);
  assert.equal(peer.window.AmandaConsent.getState(), "denied");
  assert.equal(history.state.amanda_tracking_consent_revoked, true);
  const first = loadConsentManager({local, history});
  assert.equal(first.window.AmandaConsent.getState(), "denied");
  assert.equal(first.localStorage.getItem("amanda_tracking_consent"), "denied");
  assert.deepEqual({...history.state}, {proof:"aba B"});
  assert.equal(loadConsentManager({local:{amanda_tracking_consent:"granted"}, history}).window.AmandaConsent.getState(), "granted");
});

test("recusa recebida migra para a sessão quando só ela volta antes de navegar", () => {
  let receiver;
  class Channel { constructor() { receiver=this; } }
  const history={state:{proof:"aba"},replaceState(value){this.state=value}};
  const local={amanda_tracking_consent:"granted"};
  const peer=loadConsentManager({local,history,channel:Channel,fault:true});
  receiver.onmessage({data:"denied"});
  const session={};
  peer.sessionStorage.setItem=(key,value)=>{session[key]=value};
  assert.equal(peer.window.AmandaConsent.getState(),"denied");
  assert.equal(session.amanda_tracking_consent_revoked,"1");
  assert.equal(history.state.proof,"aba");
  const next=loadConsentManager({local,session});
  assert.equal(next.window.AmandaConsent.getState(),"denied");
  assert.equal(next.localStorage.getItem("amanda_tracking_consent"),"denied");
});

test("recusa pendente sobrevive ao fragmento mesmo sem o marcador da entrada anterior", () => {
  let receiver;
  class Channel { constructor() { receiver=this; } }
  const history={state:{},replaceState(value){this.state=value}};
  const local={amanda_tracking_consent:"granted"};
  const peer=loadConsentManager({local,history,channel:Channel,fault:true});
  receiver.onmessage({data:"denied"});
  history.state={section:"bolsas"};
  const session={};
  peer.sessionStorage.setItem=(k,v)=>{session[k]=v;};
  assert.equal(peer.window.AmandaConsent.getState(),"denied");
  assert.equal(session.amanda_tracking_consent_revoked,"1");
  assert.equal(history.state.section,"bolsas");
  assert.equal(loadConsentManager({local,session}).window.AmandaConsent.getState(),"denied");
});

test("o guia de escolha do cirurgião mantém a pergunta sobre acompanhamento com ou sem consentimento", () => {
  const pathname = "/conteudos/como-escolher-cirurgiao-plastico/";
  const page = readFileSync(new URL(".." + pathname + "index.html", import.meta.url), "utf8");
  const button = page.match(/<a [^>]*data-prefill-intent="aftercare_question"[^>]*>/)[0];
  const href = button.match(/href="([^"]+)"/)[1];
  for (const consent of ["denied","granted"]) {
    const link = {dataset:{procedure:"conteudos",prefillIntent:"aftercare_question"},href,
      textContent:"Perguntar sobre os retornos",addEventListener(){},closest(){return null;},matches(){return true;}};
    loadAttribution({consent,journeyEnabled:true,links:[link],pathname,readyState:"complete"});
    const text = new URL(link.href).searchParams.get("text");
    assert.equal(text.split("\n")[0],"Olá! Quem me acompanha depois de uma cirurgia com a Dra. Amanda?");
    assertPrefillDoesNotQualify(link,text);
  }
});
