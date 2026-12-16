// As comparações restritas só saem dos templates por ação no aviso.
// A navegação é local. A confirmação vale apenas para a abertura atual.
(() => {
  "use strict";
  for (const fold of document.querySelectorAll("details.cg-fold, details.clinical-case, details#implante")) {
    if (fold.hasAttribute("data-combined-case")) {
      const photos = Array.from(fold.querySelectorAll("template[data-case-photo]"),
        source => [source, source.content.querySelector("img")]);
      const summary = fold.querySelector("summary");
      const status = document.createElement("span");
      status.className = "cg-status";
      status.setAttribute("role", "status");
      summary.querySelector(".cg-confirm").append(status);
      let pending;
      function close() {
        pending?.abort();
        pending = null;
        fold.open = false;
        fold.removeAttribute("aria-busy");
        status.textContent = "";
        for (const [source, image] of photos) {
          if (image.src) URL.revokeObjectURL(image.src);
          image.removeAttribute("src");
          source.content.append(image);
        }
      }
      summary.addEventListener("click", async event => {
        if (event.defaultPrevented) return;
        event.preventDefault();
        if (fold.open || pending) return close();
        const controller = new AbortController();
        pending = controller;
        fold.setAttribute("aria-busy", "true");
        status.textContent = "Carregando fotos…";
        fold.open = true;
        try {
          const blobs = await Promise.all(photos.map(async ([, image]) => {
            const response = await fetch("/.netlify/functions/case-photo", {
              method: "POST", mode: "same-origin", credentials: "omit", cache: "no-store",
              redirect: "error", referrerPolicy: "strict-origin", signal: controller.signal,
              headers: { "X-Case-Access": "over-18", "X-Case-View": image.dataset.caseView },
            });
            if (!response.ok || response.headers.get("Content-Type") !== "image/webp") throw new Error();
            const blob = await response.blob();
            if (!blob.size) throw new Error();
            return blob;
          }));
          if (pending !== controller) return;
          photos.forEach(([source, image], index) => {
            image.src = URL.createObjectURL(blobs[index]);
            source.after(image);
          });
          pending = null;
          fold.removeAttribute("aria-busy");
          status.textContent = "";
        } catch {
          if (pending !== controller) return;
          close();
          status.textContent = "As fotos não carregaram. Toque para tentar novamente.";
        }
      });
      window.addEventListener("pagehide", close);
      continue;
    }
    const targetsFold = hash => hash === "#" + fold.id ||
      (fold.classList.contains("home-cases") && ["#rejuvenescimento-facial", "#visao-geral-face"].includes(hash));
    const reveal = () => {
      if (targetsFold(location.hash) && !fold.open) fold.open = true;
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    // Reopen when the visitor closed a panel and taps the same link again.
    document.addEventListener("click", event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest("a[href]");
      if (link && targetsFold(link.getAttribute("href"))) fold.open = true;
    });
  }
  for (const book of document.querySelectorAll(".cg-book")) {
    const cases = [...book.querySelectorAll(".cg-case")];
    const count = book.querySelector(".cg-count");
    const title = book.querySelector(".cg-title");
    const steps = book.querySelector(".cg-step");
    const frames = book.querySelector(".cg-frames");
    let current = 0;
    function show(index, angle = 0) {
      current = (index + cases.length) % cases.length;
      cases.forEach((item, i) => { item.hidden = i !== current; });
      const item = cases[current];
      const views = item.querySelectorAll(".cg-view");
      views.forEach((view, i) => { view.hidden = i !== angle; });
      item.querySelectorAll("[data-angle]").forEach((button, i) =>
        button.setAttribute("aria-pressed", String(i === angle)));
      title.textContent = item.dataset.label;
      if (steps) count.textContent = "Caso " + (current + 1) + " de " + cases.length;
    }
    function enlarge() {
      const view = cases[current].querySelector(".cg-view:not([hidden])");
      const photo = view.querySelector("img");
      if (!photo) return;
      const dialog = document.createElement("dialog");
      dialog.className = "cg-lightbox";
      dialog.setAttribute("aria-label", "Comparação ampliada");
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "Fechar ×";
      const img = photo.cloneNode();
      img.loading = "eager";
      const caption = document.createElement("p");
      caption.textContent = count.textContent + " · " + view.querySelector("figcaption").textContent;
      const zoom = document.createElement("button");
      zoom.type = "button";
      zoom.textContent = "Aumentar +";
      const controls = document.createElement("div");
      controls.className = "cg-controls";
      controls.append(zoom, close);
      const panel = document.createElement("div");
      panel.className = "cg-pan";
      panel.append(img);
      zoom.addEventListener("click", () => {
        const large = panel.classList.toggle("cg-large");
        zoom.textContent = large ? "Ajustar −" : "Aumentar +";
        panel.scrollTo((panel.scrollWidth - panel.clientWidth) / 2, (panel.scrollHeight - panel.clientHeight) / 2);
      });
      dialog.append(controls, panel, caption);
      const limits = book.closest(".cg").querySelector(".cg-info p");
      if (limits) dialog.append(limits.cloneNode(true));
      document.body.append(dialog);
      dialog.addEventListener("click", e => {
        if (e.target === close || e.target === dialog) dialog.close();
      });
      const dismiss = () => dialog.remove();
      window.addEventListener("pagehide", dismiss, { once: true });
      dialog.addEventListener("close", () => {
        window.removeEventListener("pagehide", dismiss);
        dialog.remove();
      }, { once: true });
      dialog.showModal();
      close.focus();
    }
    for (const button of book.querySelectorAll("[data-dir]")) {
      button.addEventListener("click", () => show(current + Number(button.dataset.dir)));
    }
    for (const item of cases) {
      for (const button of item.querySelectorAll("[data-angle]")) {
        button.addEventListener("click", () => show(current, Number(button.dataset.angle)));
      }
      item.querySelector(".cg-zoom").addEventListener("click", enlarge);
      item.querySelector(".cg-tools").hidden = false;
    }
    frames.addEventListener("click", event => {
      if (event.target.matches(".cg-view img")) enlarge();
    });
    if (steps) {
      steps.hidden = false;
      let start;
      frames.addEventListener("touchstart", e => {
        start = e.touches.length === 1 ? e.touches[0] : null;
      }, { passive: true });
      frames.addEventListener("touchend", e => {
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.clientX;
        const dy = e.changedTouches[0].clientY - start.clientY;
        start = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) show(current + (dx < 0 ? 1 : -1));
      }, { passive: true });
      steps.addEventListener("keydown", e => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          show(current + (e.key === "ArrowRight" ? 1 : -1));
        }
      });
    }
    show(0);
    book.classList.add("cg-ready");
  }
})();
