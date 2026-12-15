(() => {
  "use strict";
  const get = (s) => document.querySelector(s),
    many = (s) => [...document.querySelectorAll(s)];
  const menu = get("#menu"),
    toggle = get(".menutog"),
    texts = {};
  function flip(on) {
    toggle.setAttribute("aria-expanded", on);
    toggle.setAttribute("aria-label", on ? "Fechar menu" : "Abrir menu");
    menu.classList.toggle("expanded", on);
  }
  toggle.addEventListener("click", () =>
    flip(!menu.classList.contains("expanded")),
  );
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".menutog")) flip(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("expanded")) {
      flip(false);
      toggle.focus();
    }
  });

  many("dialog").forEach((d) => {
    const pause = () => d.querySelector("video")?.pause(),
      dismiss = () => {
        pause();
        d.close();
      };
    d.addEventListener("cancel", pause);
    d.querySelectorAll("button").forEach((b) => (b.onclick = dismiss));
    d.onclick = (e) => {
      if (e.target === d) {
        const a = d.getBoundingClientRect();
        if (
          e.clientX < a.left ||
          e.clientX > a.right ||
          e.clientY < a.top ||
          e.clientY > a.bottom
        )
          dismiss();
      }
    };
  });
  const film = get("[data-video]"),
    movie = get("#movie"),
    video = get("video");
  if (film) {
    film.onclick = () => {
      movie.showModal();
      video.play().catch(() => {});
    };
    movie.onclose = () => {
      if (!movie.open) video.pause();
    };
  }

  const inputs = many("input[type=checkbox]");
  if (inputs.length) {
    const count = () =>
      (get("#total").textContent =
        inputs.filter((b) => b.checked).length +
        " de " +
        inputs.length +
        " esclarecidas");
    inputs.forEach((b) => (b.onchange = count));
    get("#reset").onclick = () => {
      inputs.forEach((b) => (b.checked = false));
      count();
    };
    count();
  }
  if (location.hash) {
    let target = document.getElementById(location.hash.substring(1));
    if (target)
      document.fonts.ready.then(() =>
        target.scrollIntoView({ behavior: "instant" }),
      );
  }

  many("[data-film]").forEach(
    (button) =>
      (button.onclick = () => {
        const dr = button.dataset.film === "amanda";
        video.setAttribute(
          "aria-label",
          dr ? "Apresentação da Dra. Amanda" : "Apresentação da Clínica LIV",
        );
        video.width = 720;
        video.height = dr ? 1224 : 1280;
        video.poster =
          "/campanhas/assets/" +
          (dr
            ? "amanda-apresentacao-poster.jpg"
            : "video-apresentacao-clinica-liv-poster.webp");
        video.src =
          "/campanhas/assets/" +
          (dr
            ? "amanda-apresentacao.mp4"
            : "video-apresentacao-clinica-liv.mp4");
        movie.showModal();
        video.play().catch(() => {});
      }),
  );
  if (get("#copy")) {
    const items = many(".pick .option"),
      cp = get("#copy"),
      tip = get("#tip"),
      box = get(".pick textarea");
    const chosen = () =>
      items.filter((i) => i.getAttribute("aria-pressed") === "true");
    items.forEach(
      (i) =>
        (i.onclick = () => {
          i.setAttribute(
            "aria-pressed",
            i.getAttribute("aria-pressed") !== "true",
          );
          let n = chosen().length;
          cp.disabled = !n;
          tip.textContent =
            n === 1
              ? "1 selecionada"
              : n
                ? n + " selecionadas"
                : "Nenhuma selecionada";
          box.hidden = true;
          box.value = "";
        }),
    );
    cp.onclick = async () => {
      let text = chosen()
        .map(
          (it, i) => i + 1 + ". " + it.textContent.replace(/\s+/g, " ").trim(),
        )
        .join("\n");
      try {
        await navigator.clipboard.writeText(text);
        tip.textContent = "Lista copiada";
      } catch {
        box.value = text;
        box.hidden = false;
        box.focus();
        box.select();
        tip.textContent = "Copie o texto selecionado abaixo.";
      }
    };
  }

  // Only literal page copy and the closed radio choices can supply this field.
  // The comparison checklist and anything the person types stay in the browser.
  for (const link of many('a[data-chat][data-track="whatsapp"]')) {
    link.dataset.siteContact = "face";
    link.dataset.requestText = new URL(link.href).searchParams.get("text") || "";
  }
  const qScope = document.querySelector(".choice");
  if (qScope) {
    const bleph = location.pathname.includes("blefaroplastia");
    const casesPrice = bleph
      ? [
          "Minha dúvida é sobre o custo da blefaroplastia só das pálpebras superiores. Como posso me planejar?",
          "Quero entender os custos de uma blefaroplastia apenas nas pálpebras inferiores. A equipe pode me orientar?",
          "Gostaria de uma referência de valores para a blefaroplastia das pálpebras superiores e inferiores juntas.",
          "Gostaria de entender como os valores da blefaroplastia variam. Ainda não sei quais pálpebras seriam tratadas.",
        ]
      : [
          "Gostaria de uma referência de valor para o minilifting. O que costuma estar incluído?",
          "Gostaria de uma referência de valores para lifting facial só do rosto.",
          "Quero entender o orçamento para face e pescoço. Como muda o valor se o lifting facial incluir também o lifting cervical?",
          "Quero entender o que pode mudar o custo do lifting facial. Estou em dúvida sobre a extensão da cirurgia.",
        ];
    function updateMsg() {
      const el = qScope.querySelector("input:checked");
      const note = get(".scope-note");
      const teamReview = el && (bleph ? ["0", "1"].includes(el.value) : el.value === "2");
      const explanations = bleph
        ? [
            "Para as superiores, a equipe confere o pedido antes de informar o valor.",
            "Para as inferiores, a equipe confere o pedido antes de informar o valor.",
            "A referência é para as duas regiões juntas. O orçamento vem após a avaliação.",
            "A referência geral é para as duas regiões juntas. A avaliação define o seu caso.",
          ]
        : [
            "A referência é para o minilifting. A extensão é definida na avaliação.",
            "A referência é para o rosto, sem incluir o lifting do pescoço.",
            "Para face e pescoço, a equipe confere o pedido antes de informar o valor.",
            "A referência geral é para o rosto. A avaliação define se o pescoço entra no plano.",
          ];
      note.hidden = !teamReview;
      note.parentElement.setAttribute("aria-live", "polite");
      note.textContent = teamReview ? explanations[el.value] : "";
      const explanation = get(".v-explain");
      if (explanation) {
        explanation.dataset.initial ||= explanation.textContent;
        explanation.textContent = el && !teamReview ? explanations[el.value] : explanation.dataset.initial;
      }
      texts.preco = el
        ? "Olá! " + casesPrice[el.value]
        : bleph
          ? "Olá! Gostaria de uma referência de valor para a blefaroplastia. O que está incluído?"
          : "Olá! Gostaria de uma referência de valor para o lifting facial. O que está incluído?";
      const subject =
        el && el.value !== "3"
          ? bleph
            ? [
                "blefaroplastia das pálpebras superiores",
                "blefaroplastia das pálpebras inferiores",
                "blefaroplastia das pálpebras superiores e inferiores",
              ][el.value]
            : ["minilifting", "lifting facial", "lifting de face e pescoço"][
                el.value
              ]
          : bleph
            ? "blefaroplastia"
            : "lifting facial";
      texts.agenda =
        "Olá! Quais são os horários disponíveis para uma consulta com a Dra. Amanda sobre " +
        subject +
        "?";
      // O rastreamento é o único responsável por incluir a referência de campanha.
      for (const link of many("[data-chat]")) {
        if (link.dataset.chat === "preco") {
          const label = teamReview ? "Consultar a equipe" : "Perguntar sobre valores";
          const node = [...link.childNodes].find((child) => child.nodeType === 3 && child.textContent.trim());
          if (node) node.textContent = " " + label;
          link.setAttribute("aria-label", label + (teamReview ? " sobre valores" : "") + " pelo WhatsApp");
        }
        const text = texts[link.dataset.chat];
        if (text) link.dataset.requestText = text;
      }
      document.dispatchEvent(new CustomEvent("amanda:face-contact-change"));
    }
    window.addEventListener("pageshow", updateMsg);
    qScope.addEventListener("change", updateMsg);
    updateMsg();
  }

  // Fixed choices affect the WhatsApp draft only. Leave the page and campaign
  // reference, measurement fields and consent flow to conversion-tracking.
  const costOptions = get(".cg-topic");
  if (costOptions) {
    const topics = document.body.classList.contains("custos-mama")
      ? ["mastopexia", "prótese de mama", "redução de mama"]
      : ["lipoaspiração", "abdominoplastia", "as diferenças entre lipoaspiração e abdominoplastia"];
    const contacts = many('a[data-chat][data-track="whatsapp"]').map(link => [link, link.dataset.requestText]);
    function applyTopic() {
      const chosen = costOptions.querySelector("input:checked");
      const topic = chosen && topics[chosen.value];
      for (const [link, initial] of contacts) {
        const message = {
          preco: "Olá! Tenho uma dúvida sobre " + topic + ". O que está incluído no orçamento e o que é cobrado à parte?",
          agenda: "Olá! Quais são os horários disponíveis para uma consulta com a Dra. Amanda sobre " + topic + "?",
          equipe: "Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre " + topic + ".",
        }[link.dataset.chat];
        link.dataset.requestText = topic && message ? message : initial;
      }
      document.dispatchEvent(new CustomEvent("amanda:face-contact-change"));
    }
    costOptions.hidden = false;
    costOptions.addEventListener("change", applyTopic);
    window.addEventListener("pageshow", applyTopic);
  }

  const userTopics = many(".topics button");
  userTopics.forEach((btn) =>
    btn.addEventListener("click", () => {
      for (let tab of userTopics) {
        const on = tab === btn;
        tab.setAttribute("aria-pressed", String(on));
        document.getElementById(tab.getAttribute("aria-controls")).hidden = !on;
      }
    }),
  );

  // Acesso às opções e aos contatos durante a leitura.
  (function () {
    document.body.classList.add("journey");
    const dock = get("#contactbar"),
      hero = get(".hero"),
      end = get('#consulta [data-chat="agenda"]'),
      specific = get(".visit-op"),
      m = get("#menu");
    let frame = 0;
    function updateDock() {
      frame = 0;
      const hand = matchMedia("(max-width: 740px)").matches,
        blocked = !!get(".cookie-consent:not(.v-consent)") || m.classList.contains("expanded");
      const alt = specific?.getBoundingClientRect(),
        altVisible = alt && alt.top >= 0 && alt.bottom <= innerHeight - 14;
      const hide =
        !hand ||
        blocked ||
        hero.getBoundingClientRect().bottom > 12 ||
        altVisible ||
        end.getBoundingClientRect().bottom < innerHeight - 12;
      if (dock.hidden !== hide) dock.hidden = hide;
    }
    function later() {
      if (!frame) frame = requestAnimationFrame(updateDock);
    }
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    window.addEventListener("pageshow", later);
    // tracking-loader owns consent and both event handlers. Reuse its nodes
    // without granting consent, changing the user's choice or loading tags.
    function placeConsent() {
      const banner = get(".cookie-consent:not(.v-consent)");
      if (!banner) return;
      const accept = banner.querySelector(".accept");
      const reject = banner.querySelector(".reject");
      const policy = banner.querySelector(".privacy-policy");
      if (!accept || !reject || !policy) return;
      const panel = document.createElement("div");
      panel.className = "wrap v-panel";
      const copy = document.createElement("div");
      const title = document.createElement("div");
      title.className = "v-title";
      policy.classList.remove("privacy-policy");
      policy.target = "_blank";
      policy.rel = "noopener";
      policy.textContent = "Política de privacidade ↗";
      title.append("Sua privacidade ", policy);
      const explanation = document.createElement("p");
      const note = banner.querySelector(".privacy-note")?.textContent?.trim();
      explanation.textContent = "Cookies de medição exigem seu aceite. " +
        (note || "Ao abrir o WhatsApp, a clínica pode registrar a origem da visita mesmo sem o envio da mensagem.");
      copy.append(title, explanation);
      const actions = document.createElement("div");
      actions.className = "v-actions";
      accept.textContent = "Aceitar cookies";
      actions.append(accept, reject);
      panel.append(copy, actions);
      banner.replaceChildren(panel);
      banner.classList.add("v-consent");
      banner.setAttribute("role", "region");
      (get(".v-routes") || hero).after(banner);
    }
    const mo = new MutationObserver(() => {
      placeConsent();
      later();
    });
    placeConsent();
    get("[data-privacy-settings]")?.addEventListener("click", () => {
      requestAnimationFrame(() => {
        const banner = get(".cookie-consent");
        banner?.scrollIntoView({ block: "center" });
        banner?.querySelector("button")?.focus({ preventScroll: true });
      });
    });
    mo.observe(document.body, { childList: true });
    [m, ...many("dialog")].forEach((e) =>
      mo.observe(e, {
        attributes: true,
        attributeFilter: ["open", "class", "hidden"],
      }),
    );
    function navigate() {
      let id = location.hash.slice(1),
        panel = ["superiores", "bolsas"].includes(id)
          ? document.getElementById(id)
          : null;
      if (panel) {
        panel.open = true;
        let item = panel.querySelector("summary");
        item.focus({ preventScroll: true });
        requestAnimationFrame(() => {
          panel.scrollIntoView({ block: "start", behavior: "instant" });
          later();
        });
      }
      if (id === "resultados" && get(".lab4 .topics"))
        get(".lab4 .topics button").click();
      later();
    }
    many(".dive a").forEach((a) =>
      a.addEventListener("click", () => {
        let pane = document.getElementById(a.hash.slice(1));
        if (pane && pane.tagName === "DETAILS") pane.open = true;
        if (location.hash === a.hash) navigate();
      }),
    );
    window.addEventListener("hashchange", navigate);
    document.fonts.ready.then(navigate);
    updateDock();
    if (get("#pending")) {
      const left = get("#pending"),
        select = get("#selected"),
        note = get("#feedback"),
        lines = many(".checks input");
      function remain() {
        return lines
          .filter((x) => !x.checked)
          .map((x) =>
            x.closest("label").textContent.replace(/\s+/g, " ").trim(),
          );
      }
      function refresh() {
        select.hidden = true;
        select.value = "";
        left.disabled = !remain().length;
        note.textContent = left.disabled ? "Lista concluída." : "";
      }
      lines.forEach((x) => x.addEventListener("change", refresh));
      get("#reset").addEventListener("click", refresh);
      refresh();
      left.onclick = async () => {
        let a = remain();
        if (!a.length) return;
        let data = a.map((t, i) => i + 1 + ". " + t).join("\n");
        try {
          await navigator.clipboard.writeText(data);
          note.textContent =
            a.length === 1
              ? "1 pergunta copiada"
              : a.length + " perguntas copiadas";
        } catch {
          select.value = data;
          select.hidden = false;
          select.focus();
          select.select();
          note.textContent = "Copie o texto selecionado.";
        }
      };
    }
  })();
})();
