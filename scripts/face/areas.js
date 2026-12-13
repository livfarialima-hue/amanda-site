(() => {
  "use strict";
  // A contagem e a cópia das perguntas pendentes são comuns aos guias em face.js.
  const checklist = document.querySelector(".checks");
  if (checklist) {
    const progress = document.querySelector("progress");
    const update = () => {
      progress.value = checklist.querySelectorAll("input:checked").length;
    };
    checklist.addEventListener("change", update);
    document.getElementById("reset").addEventListener("click", update);
    update();
  }

  // Também abrir o caso ao chegar por uma âncora antiga do site.
  function revealCase() {
    const panel = document.querySelector(".clinical-case");
    if (panel && location.hash === "#" + panel.id) panel.open = true;
  }
  window.addEventListener("hashchange", revealCase);
  revealCase();
})();
