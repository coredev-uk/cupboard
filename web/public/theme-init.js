// Runs before first paint: applies the chosen appearance so there is no flash. Mirrors src/lib/theme.svelte.ts.
(function () {
  try {
    var choice = localStorage.getItem("cupboard-theme");
    if (choice !== "light" && choice !== "dark") return;
    document.documentElement.dataset.theme = choice;
    var colour = choice === "dark" ? "#151920" : "#f3f1ea";
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      metas[i].setAttribute("content", colour);
      metas[i].removeAttribute("media");
    }
  } catch (e) {}
})();
