/* Source-only guide measurement. Existing navigation and tool_open stay intact. */
(function () {
  "use strict";
  var link = document.querySelector('a[href="/great-lakes-winter-freighter-guide/"][data-track-tool="winter-freighter-guide"][data-placement="soo-schedule-handoff"]');
  if (!link) return;

  var exposed = false;
  var opened = false;
  var observer;
  function emit(name) {
    if (typeof window.gtag !== "function") return false;
    try {
      window.gtag("event", name, { transport_type: "beacon" });
      return true;
    } catch (_error) {
      return false;
    }
  }
  function expose() {
    if (!exposed) {
      exposed = emit("soo_winter_guide_exposure");
      if (exposed && observer) observer.disconnect();
    }
    return exposed;
  }
  if (typeof window.IntersectionObserver === "function") {
    observer = new window.IntersectionObserver(function (entries) {
      if (document.visibilityState !== "visible") return;
      if (entries.some(function (entry) {
        return entry.target === link && entry.isIntersecting && entry.intersectionRatio >= 0.5;
      })) expose();
    }, { threshold: [0.5] });
    observer.observe(link);
    document.addEventListener("visibilitychange", function () {
      if (!exposed && document.visibilityState === "visible") {
        observer.unobserve(link);
        observer.observe(link);
      }
    });
  }

  // Observe a completed bubbling click, including native keyboard activation.
  // Do not block navigation or count cancelled/programmatic or auxiliary clicks.
  window.addEventListener("click", function (event) {
    if (opened || event.defaultPrevented || !event.isTrusted || event.button !== 0) return;
    var target = event.target;
    if (!target || !link.contains(target)) return;
    // An actual activation also proves exposure, including keyboard navigation
    // and browsers without IntersectionObserver. Preserve numerator/denominator.
    if (expose()) opened = emit("soo_winter_guide_open");
  });
})();
