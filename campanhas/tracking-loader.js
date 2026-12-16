(function () {
  'use strict';

  var config = window.AMANDA_TRACKING_CONFIG || {};
  var storageKey = 'amanda_tracking_consent';
  var attributionKeys = [
    'amanda_attribution',
    'amanda_first_touch',
    'amanda_campaign_origin'
  ];
  var consentIndependentClickIdKeys = [
    'amanda_click_id_gclid',
    'amanda_click_id_gbraid',
    'amanda_click_id_wbraid'
  ];
  var marketingAttributionStorageKey = 'amanda_marketing_attribution';
  var journeyStorageKey = 'amanda_attribution_journey_v1';
  var marketingClickIdParams = ['gclid', 'gbraid', 'wbraid'];
  var googleScriptId = 'amanda-google-gtag';

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };

  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500
  });
  window.gtag('set', 'ads_data_redaction', true);

  var declinedHere = false;
  // The current history entry can change without unloading the document.
  // Only carry a real refusal across fragments, not a transient read error.
  var pendingRefusal = false;
  var refusalKey = storageKey + '_revoked';
  var failureKey = storageKey + '_write_failed';
  // A minimal, first-party denial flag survives a failed Web Storage
  // write. It carries no identifier and can never grant consent.
  function deniedByCookie() {
    try { return /(?:^|;\s*)amanda_tracking_stop=1(?:;|$)/.test(document.cookie || ''); }
    catch (_) { return null; }
  }
  function persistStop(stop) {
    try {
      document.cookie='amanda_tracking_stop='+(stop?'1':'')+'; Max-Age='+(stop?'31536000':'0')+'; Path=/; SameSite=Lax; Secure';
    } catch (_) {}
  }
  // If consent storage and cookies both fail, carry only the refusal across
  // a reload of this history entry. Never put an identifier or grant here.
  function entryDenied() {
    try { return window.history.state && window.history.state[refusalKey] === true; }
    catch (_) { return false; }
  }
  function rememberEntryDenial(stop) {
    try {
      var previous = window.history.state;
      if (previous != null && Object.prototype.toString.call(previous) !== '[object Object]') return;
      var next = Object.assign({}, previous);
      if (stop) next[refusalKey] = true;
      else delete next[refusalKey];
      window.history.replaceState(next, '');
    } catch (_) {}
  }
  // A tab may regain only one storage mechanism before navigating away.
  // A history flag belongs to the current entry and cannot protect the next.
  function repairDenial() {
    pendingRefusal = true;
    try {
      if (localStorage.getItem(storageKey)!=='denied') localStorage.setItem(storageKey,'denied');
      if (localStorage.getItem(storageKey)==='denied') {
        pendingRefusal = false;
        if (entryDenied()) rememberEntryDenial(false);
        try { sessionStorage.removeItem(refusalKey); } catch (_) {}
        return;
      }
    } catch (_) {}
    try { sessionStorage.setItem(refusalKey,'1'); } catch (_) {}
    if (!deniedByCookie()) persistStop(true);
    // Keep the entry fallback until a durable shared refusal is confirmed.
    if (!entryDenied()) rememberEntryDenial(true);
  }
  function getConsent() {
    // An unreadable cookie is not a receipt. Carry failed writes until the
    // shared decision is durable, then retire the tab-local fallbacks.
    var cookieStop = deniedByCookie();
    var temporaryStop = entryDenied();
    try { temporaryStop = temporaryStop || sessionStorage.getItem(refusalKey)==='1'; } catch (_) {}
    if (pendingRefusal || cookieStop || temporaryStop) {
      repairDenial();
      return 'denied';
    }
    if (cookieStop === null) return 'denied';
    if (declinedHere) return 'denied';

    try {
      if (localStorage.getItem(refusalKey)==='1' || localStorage.getItem(failureKey)==='1') return 'denied';
      var value = localStorage.getItem(storageKey);
      return value === 'granted' || value === 'denied' ? value : null;
    } catch (error) {
      return null;
    }
  }

  var refusalChannel;
  var activeGrant = false;
  function failClosed() {
    activeGrant = false;
    declinedHere = window.__amandaMeasurementDenied = true;
    updateGoogleConsent(false);
    clearSiteAttribution();
    deleteMeasurementCookies();
    document.dispatchEvent(new CustomEvent('amanda:consent-denied'));
  }
  function setConsent(value) {
    var granting=value==='granted';
    activeGrant=false;
    // Do not unlock measurement while preference storage is being modified.
    declinedHere = window.__amandaMeasurementDenied = true;
    if (!granting) {
      pendingRefusal = true;
      try { sessionStorage.setItem(refusalKey,'1'); } catch (_) {}
      try { localStorage.setItem(refusalKey,'1'); } catch (_) {}
      try { if (refusalChannel) refusalChannel.postMessage('denied'); } catch (_) {}
    }
    try {
      if (granting) {
        // Clear a previous refusal only as part of an explicit new decision.
        var sessionAvailable=false;
        try { sessionAvailable=!!window.sessionStorage; } catch (_) {}
        if (sessionAvailable && sessionStorage.getItem(refusalKey)==='1') {
          sessionStorage.removeItem(refusalKey);
          if (sessionStorage.getItem(refusalKey)==='1') throw Error('session_denied');
        }
        if (localStorage.getItem(refusalKey)==='1') localStorage.removeItem(refusalKey);
        if (localStorage.getItem(failureKey)==='1') localStorage.removeItem(failureKey);
      }
      localStorage.setItem(storageKey,value);
      if (localStorage.getItem(storageKey)===value) {
        pendingRefusal = false;
        if (!granting) {
          if (entryDenied()) rememberEntryDenial(false);
          try { sessionStorage.removeItem(refusalKey); } catch (_) {}
          return true;
        }
        if (deniedByCookie()) persistStop(false);
        if (entryDenied()) rememberEntryDenial(false);
        declinedHere=false;
        if (getConsent()==='granted') {
          window.__amandaMeasurementDenied=false;
          return true;
        }
      }
    } catch (_) {}
    try { localStorage.setItem(refusalKey,'1'); } catch (_) {}
    try { sessionStorage.setItem(refusalKey,'1'); } catch (_) {}
    persistStop(true);
    rememberEntryDenial(true);
    try { localStorage.setItem(failureKey,'1'); } catch (_) {}
    try { localStorage.removeItem(storageKey); } catch (_) {}
    failClosed();
    if (document.querySelector && document.querySelector(".consent-write-error")) return false;
    var notice=document.createElement('p');
    notice.setAttribute('role','status');
    notice.className='consent-write-error';
    notice.textContent='Medição desativada nesta página. Não foi possível salvar a preferência neste navegador.';
    document.body.appendChild(notice);
    return false;
  }

  function updateGoogleConsent(granted) {
    window.gtag('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
      ad_storage: granted && config.allowAdStorageAfterConsent ? 'granted' : 'denied',
      ad_user_data: granted && config.allowAdUserDataAfterConsent ? 'granted' : 'denied',
      ad_personalization: 'denied'
    });
  }

  function sendGa4PageView() {
    if (!config.ga4Id || window.__amandaGa4PageViewSent) return;
    window.gtag('event', 'page_view', {
      send_to: config.ga4Id,
      page_location: window.location.href,
      page_path: window.location.pathname,
      page_title: document.title
    });
    window.__amandaGa4PageViewSent = true;
  }

  function loadGoogleTags(options) {
    options = options || {};
    if (!config.ga4Id && !config.googleAdsId) return;

    if (!document.getElementById(googleScriptId) && !document.querySelector('script[src*="googletagmanager.com/gtag/js"]')) {
      var script = document.createElement('script');
      script.id = googleScriptId;
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.googleAdsId || config.ga4Id);
      document.head.appendChild(script);
    }

    if (!window.__amandaGoogleConfigured) {
      window.__amandaGoogleConfigured = true;
      window.gtag('set', 'allow_ad_personalization_signals', false);
      window.gtag('js', new Date());
      if (config.ga4Id) {
        window.gtag('config', config.ga4Id, {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false
        });
      }
      if (config.googleAdsId) {
        window.gtag('config', config.googleAdsId, {
          send_page_view: false,
          allow_ad_personalization_signals: false
        });
      }
    }
    if (options.sendPageView && getConsent() === 'granted') sendGa4PageView();
  }

  function loadMetaPixel() {
    if (!config.metaPixelId || getConsent() !== 'granted' || window.fbq) return;
    !function(f,b,e,v,n,t,s){
      if(f.fbq)return;n=f.fbq=function(){n.callMethod?
      n.callMethod.apply(n,arguments):n.queue.push(arguments)};
      if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
      n.queue=[];t=b.createElement(e);t.async=!0;
      t.src=v;s=b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t,s)
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', config.metaPixelId);
    if (config.trackMetaPageViews !== false && !window.__amandaMetaPageViewSent) {
      window.fbq('track', 'PageView');
      window.__amandaMetaPageViewSent = true;
    }
    window.__amandaMetaLoaded = true;
  }

  function clearPersistentClickIdStorage() {
    consentIndependentClickIdKeys.forEach(function (key) {
      try { localStorage.removeItem(key); } catch (error) {}
    });
    try { localStorage.removeItem(marketingAttributionStorageKey); } catch (error) {}
    try { localStorage.removeItem(journeyStorageKey); } catch (error) {}
  }

  function clearSiteAttribution() {
    attributionKeys.forEach(function (key) {
      try { localStorage.removeItem(key); } catch (error) {}
      try { sessionStorage.removeItem(key); } catch (error) {}
    });

    // A recusa remove persistência e sinais opcionais, mas não apaga o click
    // ID nem a jornada operacional da sessão atual. Esses dados ficam apenas
    // nesta aba/sessão e só acompanham a conversa se a pessoa clicar
    // voluntariamente para abrir o WhatsApp. A cópia persistente da jornada é
    // sempre removida sem consentimento.
    clearPersistentClickIdStorage();
    try {
      var stored = JSON.parse(sessionStorage.getItem(marketingAttributionStorageKey) || '{}');
      var clickIds = {};
      marketingClickIdParams.forEach(function (param) {
        var value = stored && typeof stored[param] === 'string' ? stored[param].trim() : '';
        if (/^[A-Za-z0-9._~-]{10,300}$/.test(value)) clickIds[param] = value;
      });
      if (Object.keys(clickIds).length) {
        sessionStorage.setItem(marketingAttributionStorageKey, JSON.stringify(clickIds));
      } else {
        sessionStorage.removeItem(marketingAttributionStorageKey);
      }
    } catch (error) {
      try { sessionStorage.removeItem(marketingAttributionStorageKey); } catch (storageError) {}
    }
  }

  function rootCookieDomain() {
    var parts = window.location.hostname.split('.');
    if (parts.length < 2) return '';
    var usesCountryCodeSecondLevel = parts.length >= 3 && parts[parts.length - 1].length === 2 && /^(com|org|net|gov|edu)$/i.test(parts[parts.length - 2]);
    return '.' + parts.slice(usesCountryCodeSecondLevel ? -3 : -2).join('.');
  }

  function deleteMeasurementCookies() {
    var prefixes = ['_ga', '_gid', '_gat', '_gcl_', '_fbp', '_fbc'];
    var domains = ['', window.location.hostname, rootCookieDomain()];
    var cookies;
    try { cookies = document.cookie || ''; } catch (_) { return; }
    cookies.split(';').forEach(function (part) {
      var name = part.split('=')[0].trim();
      if (!prefixes.some(function (prefix) { return name.indexOf(prefix) === 0; })) return;
      domains.forEach(function (domain) {
        try { document.cookie = name + '=; Max-Age=0; path=/' + (domain ? '; domain=' + domain : '') + '; SameSite=Lax'; } catch (_) {}
      });
    });
  }

  function removeBanner() {
    var banner = document.querySelector('.cookie-consent');
    if (banner) {
      var trigger = banner.returnFocus;
      banner.remove();
      if (trigger && trigger.isConnected) trigger.focus();
    }
  }

  function injectConsentBanner(force) {
    if (!force && getConsent()) return;
    removeBanner();

    if (!document.getElementById('amanda-consent-style')) {
      var style = document.createElement('style');
      style.id = 'amanda-consent-style';
      style.textContent = '.cookie-consent{position:fixed;box-sizing:border-box;overflow-y:auto;max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px - env(safe-area-inset-bottom));left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:9999;max-width:700px;margin:0 auto;padding:22px 24px;background:#fffaf7;border:1px solid rgba(80,55,48,.18);box-shadow:0 20px 60px rgba(55,35,28,.18);border-radius:18px;color:#392720;font-size:14px;line-height:1.5}.cookie-consent-title{display:block;margin:0 0 8px;font-size:18px;line-height:1.25;letter-spacing:-.01em}.cookie-consent p{margin:0;color:rgba(57,39,32,.82)}.cookie-consent-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:18px}.cookie-consent button{min-height:44px;border:1px solid #51362f;border-radius:999px;padding:10px 16px;font:inherit;font-weight:600;cursor:pointer}.cookie-consent .accept{background:#51362f;color:#fffaf7}.cookie-consent .reject{background:transparent;color:#392720}.cookie-consent button:focus-visible,.cookie-consent .privacy-policy:focus-visible{outline:3px solid rgba(81,54,47,.42);outline-offset:3px}.cookie-consent .privacy-policy{grid-column:1/-1;justify-self:start;color:rgba(57,39,32,.78);font-size:13px;text-decoration:underline;text-underline-offset:3px;padding:2px 4px}@media(max-width:560px){.cookie-consent{left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));padding:18px;font-size:13.5px}.cookie-consent-title{font-size:17px}.cookie-consent-actions{grid-template-columns:1fr;gap:9px;margin-top:16px}.cookie-consent button{min-height:46px}.cookie-consent .privacy-policy{justify-self:center;margin-top:2px}}';
      style.textContent +=
        'body.has-cookie-consent:not(.show-whatsapp-float):has(.consent-inline) .whatsapp-float{visibility:hidden}.cookie-consent.consent-inline{position:static;inset:auto;transform:none;width:100%;max-width:1100px;max-height:none;overflow:visible;margin:14px auto;padding:14px 16px;border:1px solid #ccd9ce;border-radius:10px;background:#ebf1e9;color:#20483f;text-align:left;box-shadow:none;grid-column:1/-1}' +
        '.consent-inline.cookie-consent p{font:14px/1.4 Arial,sans-serif;letter-spacing:normal;margin:5px 0!important;padding:0!important;border:0!important;color:#20483f}' +
        '.consent-inline.cookie-consent .cookie-consent-actions{display:flex!important;flex-direction:row!important;flex-flow:row wrap;gap:8px;margin-top:10px}' +
        '.consent-inline.cookie-consent .cookie-consent-actions button{width:auto!important;background:#fffdf8;color:#17473b;font:600 14px/1.2 Arial,sans-serif;border:1px solid #356d60;border-radius:6px;padding:8px 4px;min-height:46px;flex:1 1 115px;min-width:0;white-space:normal;box-shadow:none}' +
        '.consent-inline.cookie-consent .cookie-consent-actions a{color:#20483f;font-size:14px;flex-basis:100%;text-decoration:underline}' +
        '.cookie-consent.consent-inline :focus-visible{outline:3px solid #854c28;outline-offset:2px}' +
        '.cookie-consent details.privacy-note{background:none;border:0;box-shadow:none;margin:4px 0 0;padding:0;color:inherit}' +
        '.cookie-consent details.privacy-note summary{display:list-item;list-style:revert;cursor:pointer;color:inherit;padding:8px 0;min-height:0;font:500 14px/1.45 Arial,sans-serif;text-decoration:underline;text-underline-offset:3px}' +
        '.cookie-consent details.privacy-note summary::after,.cookie-consent details.privacy-note summary::before{content:none}' +
        '.cookie-consent details.privacy-note summary:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
        '.cookie-consent details.privacy-note p{margin:2px 0 8px}';
      document.head.appendChild(style);
    }

    var banner = document.createElement('div');
    banner.className = 'cookie-consent';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Preferências de privacidade');
    banner.innerHTML =
      '<strong class="cookie-consent-title">Cookies e privacidade</strong>' +
      '<p class="cookie-question">Podemos usar cookies para medir as visitas e avaliar nossos anúncios?</p>' +
      '<details class="privacy-note">' +
        '<summary>O que acontece ao abrir o WhatsApp?</summary>' +
        '<p>A clínica pode registrar como você chegou ao site e o código do anúncio em que clicou. Isso vale mesmo se você recusar os cookies ou sair sem enviar a mensagem.</p>' +
      '</details>' +
      '<div class="cookie-consent-actions">' +
        '<button class="accept" type="button">Aceitar cookies</button>' +
        '<button class="reject" type="button">Continuar sem cookies</button>' +
        '<a class="privacy-policy" href="/privacidade/">Política de privacidade</a>' +
      '</div>';
    document.body.appendChild(banner);
    // On a first visit, keep the disclosure adjacent to the content, never over the links.
    // Requested preferences retain the existing focused dialog and Escape handling.
    var main = !force && document.querySelector('main');
    if (main && main.querySelector && !document.querySelector('.heroGrid, a[data-chat], .oti2-hero')) {
      var anchor = main.querySelector('.hero-copy, .cv-hero-copy') || main.querySelector('.hero, .article-hero, h1');
      if (anchor && anchor.parentNode && banner.classList) {
        banner.classList.add('consent-inline');
        banner.setAttribute('role', 'region');
        if (anchor.matches('.hero-copy, .cv-hero-copy')) (anchor.querySelector('.hero-inner') || anchor).appendChild(banner);
        else anchor.parentNode.insertBefore(banner, anchor.nextSibling);
      }
    }
    if (force) {
      banner.returnFocus = document.activeElement;
      banner.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          removeBanner();
        }
        if (event.key !== 'Tab' || getComputedStyle(banner).position !== 'fixed') return;
        var first = banner.querySelector('.privacy-note summary');
        var last = banner.querySelector('.privacy-policy');
        if (event.shiftKey && event.target === first || !event.shiftKey && event.target === last) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      });
      banner.querySelector('.privacy-note summary').focus();
    }

    banner.querySelector('.accept').addEventListener('click', function () {
      if (!setConsent('granted') || getConsent()!=='granted') return;
      var warning=document.querySelector('.consent-write-error');
      if (warning && warning.parentNode) warning.parentNode.removeChild(warning);
      activateGrant();
    });

    banner.querySelector('.reject').addEventListener('click', function () {
      setConsent('denied');
      clearSiteAttribution();
      updateGoogleConsent(false);
      document.dispatchEvent(new CustomEvent('amanda:consent-denied'));
      removeBanner();
      updateDebugState();
    });
  }

  function revokeConsent() {
    setConsent('denied');
    updateGoogleConsent(false);
    clearSiteAttribution();
    deleteMeasurementCookies();
    document.dispatchEvent(new CustomEvent('amanda:consent-denied'));
    updateDebugState();
  }

  function updateDebugState() {
    if (!config.debug) return;
    var cookies = '';
    try { cookies = document.cookie || ''; } catch (_) {}
    window.AmandaConsentDebug = {
      consent: getConsent() || 'undecided',
      googleLoaded: !!document.querySelector('script[src*="googletagmanager.com/gtag/js"]'),
      metaLoaded: !!window.__amandaMetaLoaded,
      hasGoogleCookies: /(?:^|;\s*)_(?:ga|gid|gat|gcl_)/.test(cookies),
      hasMetaCookies: /(?:^|;\s*)_(?:fbp|fbc)/.test(cookies),
      sessionClicks: window.__amandaWhatsAppClicks || 0,
      conversionDeduplicated: !!window.__amandaWhatsAppConversionSent,
      lastEvent: window.__amandaLastMeasurementEvent || null,
      mode: getConsent() === 'granted' ? 'consented' : 'cookieless'
    };
    if (window.console) console.info('[Amanda Consent Debug]', window.AmandaConsentDebug);
  }

  function activateGrant() {
    if (activeGrant || getConsent()!=='granted') return;
    activeGrant=true;
    updateGoogleConsent(true);
    document.dispatchEvent(new CustomEvent('amanda:consent-granted'));
    loadGoogleTags({ sendPageView: true });
    loadMetaPixel();
    removeBanner();
    updateDebugState();
  }
  function syncConsent() {
    var choice=getConsent();
    if (choice==='granted') activateGrant();
    else if (choice==='denied' || activeGrant) failClosed();
  }
  function effectiveConsent() {
    var choice=getConsent();
    // A frozen tab may miss all cross-tab notifications. Revoke before
    // measuring the next interaction, even when only the denial cookie survived.
    if (activeGrant && choice!=='granted') failClosed();
    return declinedHere ? 'denied' : choice;
  }
  window.AmandaConsent = {
    getState: effectiveConsent,
    fullConsentGranted: function () { return activeGrant && !window.__amandaMeasurementDenied && effectiveConsent() === 'granted'; },
    loadMetaPixel: loadMetaPixel,
    openPreferences: function () {
      revokeConsent();
      injectConsentBanner(true);
    },
    revoke: revokeConsent,
    updateDebugState: updateDebugState
  };

  try {
    if (window.BroadcastChannel) {
      refusalChannel=new window.BroadcastChannel(refusalKey);
      refusalChannel.onmessage=function(event) {
        if (event.data!=='denied') return;
        // The receiver can be the first tab to reload. Record its own veto
        // before trying the shared store. Never echo the notification.
        rememberEntryDenial(true);
        failClosed();
        repairDenial();
      };
    }
  } catch (_) {}
  if (window.addEventListener) {
    window.addEventListener('storage',function(event) {
      if (event.key===storageKey && event.newValue==='granted' &&
          deniedByCookie()===false) {
        try {
          if (localStorage.getItem(storageKey)==='granted' &&
              !localStorage.getItem(refusalKey) && !localStorage.getItem(failureKey)) {
            // Only a new, verified transition can retire a pending veto.
            if (event.oldValue==='denied') {
              pendingRefusal = false;
              if (entryDenied()) rememberEntryDenial(false);
              try { sessionStorage.removeItem(refusalKey); } catch (_) {}
            }
            if (!entryDenied()) declinedHere=window.__amandaMeasurementDenied=false;
          }
        } catch (_) {}
      }
      if (!event.key || event.key===storageKey || event.key===refusalKey || event.key===failureKey) syncConsent();
    });
    window.addEventListener('pageshow',syncConsent);
    function retryPendingRefusal() {
      if (pendingRefusal || entryDenied()) repairDenial();
    }
    window.addEventListener('hashchange',retryPendingRefusal);
    window.addEventListener('pagehide',retryPendingRefusal);
    document.addEventListener('click',effectiveConsent,true);
    document.addEventListener('visibilitychange',function(){ if (!document.hidden) syncConsent(); });
  }
  var initialConsent = getConsent();
  window.__amandaMeasurementDenied = initialConsent === "denied";
  // A inicialização jamais apaga uma jornada persistente consentida antes de
  // conversion-tracking.js poder restaurá-la. Sem consentimento, limpamos
  // somente a persistência opcional; a atribuição operacional da sessão é
  // tratada pelo script do CTA.
  if (initialConsent !== 'granted') clearPersistentClickIdStorage();
  updateGoogleConsent(initialConsent === 'granted');
  if (initialConsent === 'granted') {
    activeGrant=true;
    loadGoogleTags({ sendPageView: true });
    loadMetaPixel();
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!getConsent()) injectConsentBanner(false);
    document.querySelectorAll('[data-privacy-settings], [data-consent-open]').forEach(function (button) {
      button.addEventListener('click', function (event) {
        event.preventDefault();
        window.AmandaConsent.openPreferences();
      });
    });
    updateDebugState();
  });
})();
