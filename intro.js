/* ═══════════════════════════════════════════════════════════════════════════
   MAGICTRAILS — MINIMALIST 5-SECOND DAWN INTRO

   Pure SVG + CSS compositor choreography (0 ms/frame JS cost, zero WebGL):
     0.0 – 2.9s  Delicate Himalayan contour ridgelines draw across warm
                 parchment as soft dawn warmth and the Fraunces wordmark
                 breathe gently into stillness.
     3.5 – 5.0s  The centerpiece lifts softly into haze while the parchment
                 veil dissolves smoothly over hero.webp, handing off straight
                 into .hero-title.kinetic.

   Lifecycle & safeguards:
     - Runs only when <head> bootstrap marks html.mt-intro-pending (bypassed
       on repeat visits in the same session, prefers-reduced-motion, and
       #treks/#about/#contact deep links; pass ?intro=1 to force a replay).
     - Soft 0.65s skip on tap, click, scroll, touch swipe, or keypress.
     - Unmounts itself from the DOM once complete.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var docEl = document.documentElement;
  var root = document.getElementById('mt-intro');

  function dispatchReveal() {
    try {
      window.dispatchEvent(new CustomEvent('mt:intro-reveal'));
    } catch (e) {
      var ev = document.createEvent('Event');
      ev.initEvent('mt:intro-reveal', false, false);
      window.dispatchEvent(ev);
    }
  }

  function markSeen() {
    try { sessionStorage.setItem('mt_intro_seen', '1'); } catch (e) {}
  }

  if (!docEl.classList.contains('mt-intro-pending') || !root) {
    if (root && root.parentNode) root.parentNode.removeChild(root);
    return;
  }

  var TOTAL = 5000;
  var LEAVE_AT = 3700;
  var HERO_AT = 4080;

  var timers = [];
  var finished = false;
  var skipping = false;
  var revealed = false;

  function revealHero() {
    if (revealed) return;
    revealed = true;
    docEl.classList.add('mt-intro-free');
    dispatchReveal();
  }

  function unbind() {
    root.removeEventListener('click', skip);
    window.removeEventListener('wheel', skip);
    window.removeEventListener('touchmove', skip);
    window.removeEventListener('keydown', onKey);
  }

  function clearTimers() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
  }

  function finish() {
    if (finished) return;
    finished = true;
    clearTimers();
    unbind();
    markSeen();
    docEl.classList.remove('mt-intro-pending', 'mt-intro-free');
    if (root && root.parentNode) root.parentNode.removeChild(root);
    revealHero();
  }

  function skip() {
    if (finished || skipping) return;
    skipping = true;
    clearTimers();
    unbind();
    root.style.transitionDuration = '0.65s';
    root.classList.add('is-leaving');
    revealHero();
    timers.push(setTimeout(finish, 680));
  }

  function onKey(e) {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') skip();
  }

  root.addEventListener('click', skip);
  window.addEventListener('wheel', skip, { passive: true });
  window.addEventListener('touchmove', skip, { passive: true });
  window.addEventListener('keydown', onKey);

  /* Kick off CSS keyframes on the next frame so initial styles are committed */
  requestAnimationFrame(function () {
    if (finished) return;
    root.classList.add('is-playing');
  });

  timers.push(setTimeout(function () {
    if (!finished) root.classList.add('is-leaving');
  }, LEAVE_AT));

  timers.push(setTimeout(function () {
    if (!finished) revealHero();
  }, HERO_AT));

  timers.push(setTimeout(finish, TOTAL));
})();
