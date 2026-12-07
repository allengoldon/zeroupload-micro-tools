/**
 * ZeroUpload Micro-Tools Hub · App Shell & Theme/Navigation Controller
 */
(function () {
  "use strict";

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem("zu_theme"); } catch (e) {}
    if (saved === "dark" || (!saved && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
    var btn = document.getElementById("zu-theme-toggle");
    if (btn) {
      btn.addEventListener("click", function () {
        var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", next);
        try { localStorage.setItem("zu_theme", next); } catch (e) {}
      });
    }
  }

  function initSuiteMounts() {
    var wb = window.ZeroUploadWorkbench;
    if (!wb) return;

    var singleMount = document.querySelector("[data-suite-mount]");
    var tabs = document.querySelectorAll("[data-suite-tab]");
    if (tabs.length > 0 && singleMount) {
      var activate = function (suiteId) {
        for (var i = 0; i < tabs.length; i++) {
          var tid = tabs[i].getAttribute("data-suite-tab");
          tabs[i].classList.toggle("active", tid === suiteId);
        }
        singleMount.setAttribute("data-suite-mount", suiteId);
        wb.mountSuite(suiteId, singleMount);
        if (window.location.hash !== "#" + suiteId) {
          try { history.replaceState(null, "", "#" + suiteId); } catch (e) {}
        }
      };

      for (var i = 0; i < tabs.length; i++) {
        tabs[i].addEventListener("click", function () {
          activate(this.getAttribute("data-suite-tab"));
        });
      }

      var initial = window.location.hash ? window.location.hash.slice(1) : singleMount.getAttribute("data-suite-mount");
      var valid = false;
      for (var j = 0; j < tabs.length; j++) {
        if (tabs[j].getAttribute("data-suite-tab") === initial) valid = true;
      }
      activate(valid ? initial : tabs[0].getAttribute("data-suite-tab"));

      var searchEl = document.getElementById("zu-hub-search");
      var cards = document.querySelectorAll("[data-suite-card]");
      if (searchEl && cards.length > 0) {
        searchEl.addEventListener("input", function () {
          var q = searchEl.value.trim().toLowerCase();
          for (var c = 0; c < cards.length; c++) {
            var txt = cards[c].textContent.toLowerCase();
            cards[c].style.display = (!q || txt.indexOf(q) !== -1) ? "" : "none";
          }
        });
      }
      return;
    }

    if (singleMount) {
      wb.mountSuite(singleMount.getAttribute("data-suite-mount"), singleMount);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initSuiteMounts();
  });
})();
