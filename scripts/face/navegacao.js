(() => {
  "use strict";
  const header = document.querySelector("body > header");
  const bar = document.querySelector(".am-bar");
  if (!header || !bar) return;
  const menu = bar.querySelector("button");
  const shortcuts = bar.querySelector("nav");
  const mobile = matchMedia("(max-width: 1030px)");
  function expand(open) {
    menu.setAttribute("aria-expanded", String(open));
  }
  menu.addEventListener("click", () => expand(menu.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("click", event => {
    if (!menu.contains(event.target)) expand(false);
  });
  document.addEventListener("focusin", event => {
    if (!bar.contains(event.target)) expand(false);
  });
  bar.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      expand(false);
      menu.focus();
    }
  });
  mobile.addEventListener("change", () => expand(false));

  // The original header and menu stay in the document. Only the short bar follows the reader.
  document.documentElement.classList.add("am-ready");
  function showBar() {
    const hide = header.getBoundingClientRect().bottom > 0;
    if (bar.hidden === hide) return;
    bar.hidden = hide;
    if (hide) expand(false);
  }
  let frame;
  function onScroll() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      showBar();
    });
  }
  addEventListener("resize", onScroll);
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("pageshow", showBar);
  addEventListener("pagehide", () => expand(false));
  showBar();

  // The institutional pages manage their two-button dock in face.js. On
  // the other templates leave the page action and footer clear when visible.
  if ("IntersectionObserver" in window && !document.getElementById("contactbar")) {
    const visible = new Set();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const target = entry.target;
        if (entry.isIntersecting && (target.matches("footer") || entry.intersectionRatio >= 0.5)) {
          visible.add(target);
        } else {
          visible.delete(target);
        }
      }
      document.documentElement.classList.toggle("am-inline-contact", visible.size > 0);
    }, { rootMargin: "-54px 0px 0px", threshold: [0, 0.5] });
    const watch = () => {
      document.querySelectorAll('main a[href^="https://wa.me/"], body > footer').forEach(node => observer.observe(node));
    };
    // Some article and procedure actions are added just after DOMContentLoaded.
    if (document.readyState === "complete") watch();
    else addEventListener("load", watch, { once: true });
  }

  // An explicit academic link may open the matching section, never a clinical gallery.
  function openAcademic(hash) {
    const target = document.getElementById(hash.slice(1));
    if (target?.matches("details.am-academic")) target.open = true;
  }
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    openAcademic(link.hash);
    if (!shortcuts.contains(link) || !mobile.matches) return;
    const target = document.getElementById(link.hash.slice(1));
    if (target) {
      const focus = target.matches("details") ? target.querySelector("summary") : target;
      if (!focus.hasAttribute("tabindex") && !focus.matches("summary,button,a")) focus.tabIndex = -1;
      focus.focus({ preventScroll: true });
    }
  });
  addEventListener("hashchange", () => openAcademic(location.hash));
  openAcademic(location.hash);
})();
