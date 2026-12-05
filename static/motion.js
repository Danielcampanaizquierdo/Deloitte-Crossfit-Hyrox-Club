/* Motion layer: Lenis (smooth scroll) + GSAP (entrances, scroll reveals) and
   a few React Bits-style effects (blur-in title, count-up, spotlight cards,
   shiny text). Progressive enhancement only: it never changes content, and
   it is skipped entirely when the visitor prefers reduced motion. */
(function () {
  "use strict";
  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  var Lenis = window.Lenis;
  if (!gsap || !ScrollTrigger || !Lenis) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  gsap.registerPlugin(ScrollTrigger);

  /* ── Lenis: smooth scroll, kept in sync with GSAP's ticker ───────────── */
  var lenis = new Lenis({
    lerp: 0.1,
    smoothWheel: true,
    // Scrollable panels keep their native scrolling.
    prevent: function (node) {
      return !!(node.closest && node.closest(".modal, .fab-menu, textarea, .wod-board"));
    },
  });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);

  // Modals and the nav menu lock the page by setting body overflow.
  function syncLock() {
    if (document.body.style.overflow === "hidden") lenis.stop();
    else lenis.start();
  }
  new MutationObserver(syncLock).observe(document.body, {
    attributes: true,
    attributeFilter: ["style", "class"],
  });

  /* ── Hero entrance (blur-in title, staggered copy) ───────────────────── */
  var hero = document.querySelector(".hero");
  if (hero) {
    var h1 = hero.querySelector("h1");
    var tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    if (h1) {
      tl.fromTo(h1, { autoAlpha: 0, y: 36, filter: "blur(14px)" },
        { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 0.9, clearProps: "filter,transform" }, 0);
    }
    tl.fromTo(hero.querySelectorAll(".actions, .hero-stats, .pill"),
      { autoAlpha: 0, y: 22 },
      { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.1, clearProps: "transform" }, 0.25);
    // Intro copy: deliberately quiet. It arrives last, slowly, out of a blur.
    var intro = hero.querySelector(".hero-copy > p");
    if (intro) {
      tl.fromTo(intro, { autoAlpha: 0, y: 10, filter: "blur(8px)" },
        { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 1.4, ease: "power2.out", clearProps: "filter,transform" }, 0.9);
    }
    var card = hero.querySelector(".hero-card");
    if (card) {
      tl.fromTo(card, { autoAlpha: 0, x: 40, scale: 0.97 },
        { autoAlpha: 1, x: 0, scale: 1, duration: 0.9, clearProps: "transform" }, 0.2);
    }

    // Count-up on the hero figures. Only the existing text node's value is
    // changed, so the framework keeps owning that node.
    hero.querySelectorAll(".hero-stats dd").forEach(function (el) {
      var node = el.firstChild;
      if (!node || el.childNodes.length !== 1 || node.nodeType !== 3) return;
      var end = parseInt(node.nodeValue, 10);
      if (!(end > 0) || String(end) !== node.nodeValue.trim()) return;
      var counter = { v: 0 };
      node.nodeValue = "0";
      gsap.to(counter, {
        v: end, duration: 1.6, delay: 0.5, ease: "power2.out",
        onUpdate: function () { node.nodeValue = String(Math.round(counter.v)); },
        onComplete: function () { node.nodeValue = String(end); },
      });
    });
  }

  /* ── Scroll reveals for the active tab ───────────────────────────────── */
  var REVEAL = ".section-head, .card, .stat, .calendar, .filters, .admin-box, .pending, .empty-state, .leader-card";

  function initSection(section) {
    var els = Array.prototype.filter.call(section.querySelectorAll(REVEAL), function (el) {
      return !el.hasAttribute("data-rv");
    });
    if (!els.length) return;
    els.forEach(function (el) { el.setAttribute("data-rv", ""); });
    gsap.set(els, { autoAlpha: 0, y: 12 });
    ScrollTrigger.batch(els, {
      start: "top 92%",
      once: true,
      onEnter: function (batch) {
        gsap.to(batch, {
          autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.04, ease: "power3.out",
          overwrite: true, clearProps: "transform,opacity,visibility",
        });
      },
    });
    ScrollTrigger.refresh();
  }

  var sections = document.querySelectorAll(".content");
  sections.forEach(function (section) {
    new MutationObserver(function () {
      if (section.classList.contains("active")) {
        lenis.scrollTo(0, { immediate: true });
        initSection(section);
        lenis.resize();
      }
    }).observe(section, { attributes: true, attributeFilter: ["class"] });
    if (section.classList.contains("active")) initSection(section);
  });

  // Lone pages (the access screen) have no tabs. Its blocks rise once as they
  // scroll into view, in a short stagger; the CSS owns the easing.
  if (!sections.length) {
    var gateEls = document.querySelectorAll(".gate-reveal");
    if (gateEls.length) {
      document.documentElement.classList.add("js-gate");
      ScrollTrigger.batch(gateEls, {
        start: "top 94%",
        once: true,
        onEnter: function (batch) {
          batch.forEach(function (el, i) {
            setTimeout(function () { el.classList.add("is-in"); }, i * 60);
          });
        },
      });
    }
  }

  /* ── Ribbon: drifts on its own, speeds up while the page scrolls ─────── */
  var ribbon = document.querySelector(".ribbon-track");
  var drift = ribbon && ribbon.getAnimations ? ribbon.getAnimations()[0] : null;
  if (drift) {
    lenis.on("scroll", function (e) {
      drift.playbackRate = 1 + Math.min(Math.abs(e.velocity || 0) * 0.35, 5);
    });
  }

  /* ── Spotlight cards (follows the pointer) ───────────────────────────── */
  document.addEventListener("pointermove", function (e) {
    var target = e.target;
    var card = target && target.closest ? target.closest(".card, .stat, .hero-card") : null;
    if (!card) return;
    var rect = card.getBoundingClientRect();
    card.style.setProperty("--mx", e.clientX - rect.left + "px");
    card.style.setProperty("--my", e.clientY - rect.top + "px");
  }, { passive: true });
})();
