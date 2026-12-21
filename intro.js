/* ═══════════════════════════════════════════════════════════════════════════
   MAGICTRAILS — FILM-GATE PHOTOGRAPHIC PRELOADER (~2.1s)

   Awwwards-style editorial contact-sheet reveal + seamless GPU clip-path
   expansion straight into the live Hero:
     0.00 – 1.02s  Medium-format viewfinder opens on warm parchment (#f4ecdd)
                   and cycles cleanly through the 4 real Himalayan treks
                   (Chopta Tungnath, Buran Ghati, Roopkund, Kuari Pass)
                   using lightweight 480w WebPs (~98 KB total).
     1.02 – 2.14s  Locks onto the preloaded responsive Hero frame, then
                   expands via GPU clip-path: inset() + inverse de-zoom to
                   match .hero-bg pixel-for-pixel as header & headline glide in.

   Network & lifecycle safeguards:
     - Skipped pre-paint on repeat visits in the same session,
       prefers-reduced-motion, #section deep links, Save-Data, and 2G links
       (pass ?intro=1 to force a replay).
     - Waits for Slide 1 to decode before opening the shutter (never opens
       onto an empty frame); if Slide 1 still isn't ready after 900ms on an
       ultra-slow link, cleanly fades straight into the live hero.
     - Only updates a frame's caption if that photo is actually decoded, so
       photo and trek label never go out of sync.
     - Verifies the Hero frame is decoded before expanding (with a 450ms
       grace window on hiccups, then clean fallback).
     - Instant smooth skip on click, tap, wheel, touch swipe, or keypress.
     - Removes itself from the DOM once finished (0 ms idle cost).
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

  var slides  = root.querySelectorAll('.mt-intro__slide');
  var heroImg = root.querySelector('.mt-intro__hero');
  var fillEl  = root.querySelector('.mt-intro__fill');
  var idxEl   = root.querySelector('[data-intro-idx]');
  var nameEl  = root.querySelector('[data-intro-name]');

  var STEPS = [
    { at: 40,  idx: '01', name: 'Chopta Tungnath', pct: 0.18 },
    { at: 240, idx: '02', name: 'Buran Ghati',     pct: 0.36 },
    { at: 440, idx: '03', name: 'Roopkund',        pct: 0.54 },
    { at: 640, idx: '04', name: 'Kuari Pass',      pct: 0.72 },
    { at: 840, idx: '05', name: 'Kedarkantha',     pct: 0.88 }
  ];

  var HERO_LOCK        = 1060;
  var EXPAND_DELAY     = 140;  /* pause on framed hero before fullscreen expansion */
  var REVEAL_OFFSET    = 680;  /* reveal live header & kinetic headline mid-expansion */
  var DONE_OFFSET      = 900;  /* begin invisible fade-out once expanded */
  var FINISH_OFFSET    = 1120; /* remove overlay from DOM */
  var ALL_SLIDES_WAIT  = 320;  /* brief grace so all 4 tiny slides decode before frame 1 */
  var SLIDE1_TIMEOUT   = 900;  /* ultra-slow network bailout so shutter never opens blank */
  var HERO_WAIT_CAP    = 450;  /* max extra wait if heroImg is still decoding at HERO_LOCK */

  var timers = [];
  var finished = false;
  var skipping = false;
  var revealed = false;
  var started = false;
  var expanding = false;

  function isReady(img) {
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  function decodeImg(img) {
    if (!img) return Promise.resolve(false);
    if (isReady(img)) {
      return img.decode
        ? img.decode().then(function () { return true; }, function () { return isReady(img); })
        : Promise.resolve(true);
    }
    return new Promise(function (resolve) {
      var done = false;
      function settle(ok) {
        if (done) return;
        done = true;
        img.removeEventListener('load', onLoad);
        img.removeEventListener('error', onErr);
        resolve(ok);
      }
      function onLoad() {
        if (img.decode) {
          img.decode().then(function () { settle(isReady(img)); }, function () { settle(isReady(img)); });
        } else {
          settle(isReady(img));
        }
      }
      function onErr() { settle(false); }
      img.addEventListener('load', onLoad);
      img.addEventListener('error', onErr);
      if (isReady(img)) onLoad();
    });
  }

  function showSlide(n) {
    /* Stack slides cumulatively so a still-decoding frame can never reveal blank ground */
    var el = slides[n];
    if (!isReady(el)) return false;
    el.style.zIndex = String(n + 2);
    el.classList.add('is-on');
    return true;
  }

  function revealHero() {
    if (revealed) return;
    revealed = true;
    docEl.classList.add('mt-intro-free');
    dispatchReveal();
  }

  function clearTimers() {
    for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers = [];
  }

  function unbind() {
    root.removeEventListener('click', skip);
    window.removeEventListener('wheel', skip);
    window.removeEventListener('touchmove', skip);
    window.removeEventListener('keydown', onKey);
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

  /* Graceful exit when the network is too slow for the contact sheet */
  function fastBypass() {
    if (finished || skipping) return;
    skipping = true;
    clearTimers();
    unbind();
    revealHero();
    root.classList.add('is-done');
    timers.push(setTimeout(finish, 300));
  }

  function skip() {
    if (finished || skipping) return;
    if (!isReady(heroImg)) { fastBypass(); return; }
    skipping = true;
    clearTimers();
    unbind();
    root.classList.add('is-open', 'is-hero', 'is-expand');
    revealHero();
    timers.push(setTimeout(function () {
      root.classList.add('is-done');
    }, 520));
    timers.push(setTimeout(finish, 820));
  }

  function onKey(e) {
    if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') skip();
  }

  root.addEventListener('click', skip);
  window.addEventListener('wheel', skip, { passive: true });
  window.addEventListener('touchmove', skip, { passive: true });
  window.addEventListener('keydown', onKey);

  var heroReadyP = window.Promise ? decodeImg(heroImg) : null;

  function lockAndExpand() {
    if (expanding || finished || skipping) return;
    expanding = true;

    if (!isReady(heroImg)) {
      fastBypass();
      return;
    }

    root.classList.add('is-hero');
    if (idxEl) idxEl.textContent = '06';
    if (nameEl) nameEl.textContent = 'Himalaya · India';
    if (fillEl) fillEl.style.transform = 'scaleX(1)';

    timers.push(setTimeout(function () {
      if (finished || skipping) return;
      root.classList.add('is-expand');
    }, EXPAND_DELAY));

    timers.push(setTimeout(function () {
      if (finished || skipping) return;
      revealHero();
    }, REVEAL_OFFSET));

    timers.push(setTimeout(function () {
      if (finished || skipping) return;
      root.classList.add('is-done');
    }, DONE_OFFSET));

    timers.push(setTimeout(finish, FINISH_OFFSET));
  }

  function startSequence() {
    if (started || finished || skipping) return;
    if (!isReady(slides[0])) {
      /* Ultra-slow connection: avoid opening onto a blank box */
      if (isReady(heroImg)) skip();
      else fastBypass();
      return;
    }
    started = true;

    requestAnimationFrame(function () {
      if (finished || skipping) return;
      root.classList.add('is-open');
      showSlide(0);
      if (fillEl) fillEl.style.transform = 'scaleX(0.22)';
    });

    for (var i = 1; i < STEPS.length; i++) {
      (function (step, k) {
        timers.push(setTimeout(function () {
          if (finished || skipping) return;
          if (showSlide(k)) {
            if (idxEl) idxEl.textContent = step.idx;
            if (nameEl) nameEl.textContent = step.name;
          }
          if (fillEl) fillEl.style.transform = 'scaleX(' + step.pct + ')';
        }, step.at));
      })(STEPS[i], i);
    }

    timers.push(setTimeout(function () {
      if (finished || skipping) return;
      if (isReady(heroImg)) {
        lockAndExpand();
      } else if (heroReadyP) {
        timers.push(setTimeout(lockAndExpand, HERO_WAIT_CAP));
        heroReadyP.then(lockAndExpand);
      } else {
        fastBypass();
      }
    }, HERO_LOCK));
  }

  /* Gate startup cleanly: wait for Slide 1, plus a short 320ms grace so all 4
     tiny 480w frames decode together on normal connections, with a 900ms cap. */
  if (window.Promise && slides.length) {
    var slide1Ready = false;
    var gracePassed = false;
    var allDecoded  = false;

    function maybeStart() {
      if (started || finished || skipping) return;
      if (slide1Ready && (allDecoded || gracePassed)) startSequence();
    }

    var allPromises = [];
    for (var s = 0; s < slides.length; s++) {
      allPromises.push(decodeImg(slides[s]));
    }

    allPromises[0].then(function (ok) {
      slide1Ready = !!ok;
      if (!ok) {
        /* Slide 1 failed to load — bypass cleanly */
        startSequence();
        return;
      }
      maybeStart();
    });

    Promise.all(allPromises).then(function () {
      allDecoded = true;
      maybeStart();
    });

    timers.push(setTimeout(function () {
      gracePassed = true;
      maybeStart();
    }, ALL_SLIDES_WAIT));

    timers.push(setTimeout(function () {
      if (!started) startSequence();
    }, SLIDE1_TIMEOUT));
  } else {
    startSequence();
  }
})();
