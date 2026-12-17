(function () {
  "use strict";

  var configurations = {
    "mastopexia": {
      label: "Mastopexia",
      title: "Posso levantar as mamas sem prótese?",
      note: "A Dra. Amanda avalia quanto tecido mamário você tem e mostra o que muda com ou sem implante, inclusive nas cicatrizes."
    },
    "mastopexia-com-protese": {
      label: "Mastopexia com prótese",
      title: "Que diferença faria a prótese?",
      note: "A Dra. Amanda compara a mastopexia com e sem implante. Se houver indicação de prótese, vocês conversam sobre tamanho e projeção."
    },
    "protese-de-mama": {
      label: "Prótese de mama",
      title: "Como escolher o volume?",
      note: "Se tiver fotos de referência, pode trazer. A Dra. Amanda mede as mamas e o tórax e explica como cada modelo pode ficar em você."
    },
    "mamoplastia-redutora": {
      label: "Mamoplastia redutora",
      title: "Quanto é possível reduzir?",
      note: "Conte como o peso das mamas interfere na sua rotina. Depois do exame, a Dra. Amanda explica quanto pode retirar e onde ficariam as cicatrizes."
    },
    "abdominoplastia": {
      label: "Abdominoplastia",
      title: "Preciso retirar pele ou fazer lipo?",
      note: "A Dra. Amanda examina a pele, a gordura e a parede abdominal. Ela explica quando combinar as cirurgias ou esperar."
    },
    "lipoaspiracao": {
      label: "Lipoaspiração",
      title: "A lipo seria suficiente?",
      note: "A Dra. Amanda avalia a gordura e a flacidez nas áreas que incomodam. Pergunte como a pele pode ficar depois da lipo."
    },
    "pos-bariatrica": {
      label: "Cirurgia pós-bariátrica",
      title: "Dá para operar uma região de cada vez?",
      note: "A Dra. Amanda explica por onde começar, onde ficarão as cicatrizes e que cuidados você precisará ter com a alimentação e a recuperação."
    },
    "braquioplastia": {
      label: "Braquioplastia",
      title: "Onde ficaria a cicatriz no braço?",
      note: "A Dra. Amanda examina os braços, as axilas e o tórax. Ela mostra o traçado previsto e explica como seria a recuperação."
    },
    "lip-lifting": {
      label: "lip lifting",
      brand: "Cirurgia Plástica Facial",
      title: "O que muda no sorriso?",
      note: "A Dra. Amanda observa a distância entre o nariz e o lábio quando você sorri e em repouso. Conte se já fez preenchimento e tire suas dúvidas sobre a cicatriz."
    },
    "ninfoplastia": {
      label: "ninfoplastia",
      brand: "Cirurgia Plástica Íntima",
      title: "Posso falar só do que me incomoda?",
      note: "Sim. Você pode começar contando quando sente atrito ou desconforto. A Dra. Amanda ouve suas dúvidas em um ambiente reservado."
    }
  };

  var consultationCopyProcedures = {
    "mastopexia": true,
    "mastopexia-com-protese": true,
    "protese-de-mama": true,
    "mamoplastia-redutora": true,
    "abdominoplastia": true,
    "lipoaspiracao": true,
    "pos-bariatrica": true,
    "braquioplastia": true
  };

  function locationFor(link) {
    if (link.closest("header")) return "header";
    if (link.closest(".hero")) return "hero";
    if (link.closest("#consulta")) return "consultation";
    if (link.closest(".cta")) return "final";
    if (link.classList.contains("whatsapp-float")) return "sticky";
    var section = link.closest("section");
    return section && (section.id || section.dataset.section) || "page";
  }

  function install() {
    var root = document.documentElement;
    var procedure = root.dataset.procedure || "";
    var config = configurations[procedure];
    if (!config || root.dataset.secondaryPremiumReady === "true") return;
    var usesConsultationCopy = !!consultationCopyProcedures[procedure];

    root.dataset.secondaryPremium = "true";
    root.dataset.secondaryPremiumReady = "true";
    document.body.classList.add("secondary-premium", "has-sticky");

    var brandLine = document.querySelector(".brand span");
    if (brandLine) {
      brandLine.textContent = "Cirurgia Plástica · Pinheiros";
    }

    var navCta = document.querySelector(".nav-cta[data-track='whatsapp']");
    if (navCta) navCta.textContent = "Conversar sobre a consulta";

    var heroCta = document.querySelector(".hero-actions [data-track='whatsapp']");
    if (heroCta) heroCta.textContent = "Conversar sobre a consulta";

    var heroNote = document.querySelector(".hero-note");
    if (heroNote) heroNote.textContent = usesConsultationCopy
      ? "Consulta presencial particular: R$ 500 · Clínica LIV Faria Lima, em Pinheiros · CRM-SP 191605 · RQE 110472."
      : "Dra. Amanda Schroeder · CRM-SP 191605 · RQE 110472 · Membro da SBCP";

    document.querySelectorAll("a[data-track='whatsapp']").forEach(function (link) {
      link.dataset.ctaLocation = link.dataset.ctaLocation || locationFor(link);
    });

    if (heroNote && heroCta && heroCta.parentNode) {
      heroCta.parentNode.before(heroNote);
      heroNote.innerHTML = "<strong>Consulta presencial particular · R$ 500</strong><br>Clínica LIV Faria Lima · Pinheiros, SP<br>CRM-SP 191605 · RQE 110472";
    }
    var existing = document.querySelector(".secondary-practical");
    var anchor = document.querySelector(".cta");
    var sourceLink = navCta || heroCta || document.querySelector("a[data-track='whatsapp']");
    if (!existing && anchor && sourceLink) {
      var practical = document.createElement("section");
      var practicalCtaAttributes = usesConsultationCopy ? ' data-original-reference="' + procedure + '"' : "";
      var practicalCtaLabel = "Conversar sobre a consulta";
      practical.className = "secondary-practical";
      practical.dataset.section = "consultation_offer";
      practical.innerHTML =
        '<div class="container secondary-practical__grid">' +
          '<div><span class="eyebrow">Na consulta</span><h2>' + config.title + '</h2><p>' + config.note + '</p>' +
          '<a class="btn" data-track="whatsapp" data-procedure="' + procedure + '"' + practicalCtaAttributes + ' data-cta-location="consultation_offer" href="' + sourceLink.href + '" target="_blank" rel="noopener">' + practicalCtaLabel + '</a></div>' +
          '<div class="secondary-practical__facts" aria-label="Informações da consulta">' +
            '<div><span>Consulta presencial</span><strong>R$ 500</strong></div>' +
            '<div><span>Pagamento</span><strong>Pix, débito ou parcelamento</strong></div>' +
          '</div>' +
        '</div>';
      // Keep the procedure-specific question near the assessment. The FAQ
      // and directions separate it from the last opportunity to book.
      var questions = document.querySelector("#faq");
      (questions || anchor).insertAdjacentElement("beforebegin", practical);
    }

    var finalCta = document.querySelector(".cta [data-track='whatsapp']");
    if (finalCta) {
      finalCta.textContent = "Conversar sobre a consulta";
      finalCta.dataset.ctaLocation = "final";
    }

    var floating = document.querySelector(".whatsapp-float[data-track='whatsapp']");
    if (floating) {
      floating.textContent = "Conversar sobre a consulta";
      floating.dataset.ctaLocation = "sticky";
      floating.setAttribute("aria-label", "Conversar sobre a consulta pelo WhatsApp");
    }
  }

  function scheduleInstall() {
    window.setTimeout(install, 0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", scheduleInstall);
  else scheduleInstall();
}());
