/* ==========================================================
   shubh_gangwar.ipynb — vanilla JS interactions
   ========================================================== */
(() => {
  'use strict';

  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------
     Custom cursor — blinking caret + trailing ring
  ------------------------------------------------------ */
  if (!isTouch) {
    const caret = document.getElementById('cursorCaret');
    const ring = document.getElementById('cursorRing');
    let mouseX = -100, mouseY = -100;
    let ringX = -100, ringY = -100;

    window.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      caret.style.transform = `translate(${mouseX}px, ${mouseY}px) translate(-50%, -50%)`;
    });

    function animateRing() {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      ring.style.transform = `translate(${ringX}px, ${ringY}px) translate(-50%, -50%)`;
      requestAnimationFrame(animateRing);
    }
    animateRing();

    document.querySelectorAll('a, button, input, textarea, .pill').forEach((el) => {
      el.addEventListener('mouseenter', () => ring.classList.add('is-active'));
      el.addEventListener('mouseleave', () => ring.classList.remove('is-active'));
    });
  }

  /* ------------------------------------------------------
     Topbar — subtle shadow/opacity on scroll
  ------------------------------------------------------ */
  const topbar = document.getElementById('topbar');
  document.addEventListener('scroll', () => {
    topbar.style.boxShadow = window.scrollY > 20 ? '0 12px 30px rgba(0,0,0,.25)' : 'none';
  }, { passive: true });

  /* ------------------------------------------------------
     Mobile menu
  ------------------------------------------------------ */
  const burger = document.getElementById('burger');
  const mobileMenu = document.getElementById('mobileMenu');

  burger.addEventListener('click', () => {
    const isOpen = mobileMenu.classList.toggle('is-open');
    burger.classList.toggle('is-open', isOpen);
    burger.setAttribute('aria-expanded', String(isOpen));
    document.body.style.overflow = isOpen ? 'hidden' : '';
  });
  mobileMenu.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      mobileMenu.classList.remove('is-open');
      burger.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
    });
  });

  /* ------------------------------------------------------
     Smooth scroll with topbar offset
  ------------------------------------------------------ */
  document.querySelectorAll('a[data-nav]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      const top = target.getBoundingClientRect().top + window.scrollY - 76;
      window.scrollTo({ top, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  });

  /* ------------------------------------------------------
     Magnetic buttons
  ------------------------------------------------------ */
  if (!isTouch && !prefersReducedMotion) {
    document.querySelectorAll('.magnetic').forEach((el) => {
      let bounds;
      el.addEventListener('mouseenter', () => { bounds = el.getBoundingClientRect(); });
      el.addEventListener('mousemove', (e) => {
        if (!bounds) bounds = el.getBoundingClientRect();
        const relX = e.clientX - bounds.left - bounds.width / 2;
        const relY = e.clientY - bounds.top - bounds.height / 2;
        el.style.transform = `translate(${relX * 0.22}px, ${relY * 0.3}px)`;
      });
      el.addEventListener('mouseleave', () => { el.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------
     Cell execution — reveal + In[ ] → In[*] → In[n] +
     footer "cells executed" counter
  ------------------------------------------------------ */
  const cells = document.querySelectorAll('.cell');
  const cellCountEl = document.getElementById('cellCount');
  let executedCount = 0;

  const cellObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const cell = entry.target;
      cell.classList.add('in-view');

      const execLabel = cell.querySelector('[data-exec]');
      if (execLabel && !execLabel.dataset.done) {
        execLabel.dataset.done = 'true';
        const numEl = execLabel.querySelector('.n');
        const finalNum = numEl ? numEl.textContent : '';
        if (numEl) {
          execLabel.classList.add('busy');
          numEl.textContent = '*';
          setTimeout(() => {
            execLabel.classList.remove('busy');
            numEl.textContent = finalNum;
          }, 500 + Math.random() * 400);
        }
        executedCount++;
        if (cellCountEl) cellCountEl.textContent = String(executedCount);
      }

      cellObserver.unobserve(cell);
    });
  }, { threshold: 0.2, rootMargin: '0px 0px -80px 0px' });

  cells.forEach((cell) => cellObserver.observe(cell));

  /* ------------------------------------------------------
     Animated stat counters (about section)
  ------------------------------------------------------ */
  const statVals = document.querySelectorAll('.stat-val');
  const statObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = parseInt(el.dataset.count, 10) || 0;
      const duration = 1000;
      const start = performance.now();
      function tick(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(eased * target);
        if (progress < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      statObserver.unobserve(el);
    });
  }, { threshold: 0.6 });
  statVals.forEach((el) => statObserver.observe(el));

  /* ------------------------------------------------------
     Figure 1 — live "training run" loss/accuracy chart
     Loss decays with noise, accuracy climbs — loops gently.
  ------------------------------------------------------ */
  const lossPath = document.getElementById('lossPath');
  const accPath = document.getElementById('accPath');
  const lossVal = document.getElementById('lossVal');
  const accVal = document.getElementById('accVal');

  function buildChart(progress) {
    // progress: 0..1, how far through the "training run" animation we are
    const points = 24;
    const w0 = 30, w1 = 305, h0 = 170, h1 = 15;
    let lossD = '';
    let accD = '';
    let lastLoss = 1, lastAcc = 0;

    for (let i = 0; i <= points; i++) {
      const t = i / points;
      const visibleT = Math.min(t, progress);
      const x = w0 + (w1 - w0) * t;

      // loss: exponential decay + gentle noise, only drawn up to `progress`
      const noise = Math.sin(i * 12.9) * 0.03;
      const loss = Math.max(0.04, Math.exp(-visibleT * 3.2) + noise * (1 - visibleT));
      const acc = Math.min(0.97, 1 - Math.exp(-visibleT * 2.6)) + Math.sin(i * 7.3) * 0.01;

      if (t <= progress) {
        const yLoss = h0 - (h0 - h1) * (1 - loss);
        const yAcc = h0 - (h0 - h1) * Math.max(0, acc);
        lossD += (lossD ? ' L ' : 'M ') + x.toFixed(1) + ' ' + yLoss.toFixed(1);
        accD += (accD ? ' L ' : 'M ') + x.toFixed(1) + ' ' + yAcc.toFixed(1);
        lastLoss = loss;
        lastAcc = Math.max(0, acc);
      }
    }
    if (lossPath) lossPath.setAttribute('d', lossD);
    if (accPath) accPath.setAttribute('d', accD);
    if (lossVal) lossVal.textContent = 'loss: ' + lastLoss.toFixed(2);
    if (accVal) accVal.textContent = 'acc: ' + Math.round(lastAcc * 100) + '%';
  }

  function runChartLoop() {
    if (prefersReducedMotion) {
      buildChart(1);
      return;
    }
    const cycleMs = 5200;
    const pauseMs = 1400;

    function frame(now) {
      const cyclePos = now % (cycleMs + pauseMs);
      const progress = Math.min(cyclePos / cycleMs, 1);
      buildChart(progress);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  const heroObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        runChartLoop();
        heroObserver.disconnect();
      }
    });
  }, { threshold: 0.2 });
  const heroSection = document.getElementById('hero');
  if (heroSection) heroObserver.observe(heroSection);

  /* ------------------------------------------------------
     Contact form (front-end only — no backend wired up)
  ------------------------------------------------------ */
  const contactForm = document.getElementById('contactForm');
  const formNote = document.getElementById('formNote');

  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const runBtn = contactForm.querySelector('.btn-run');
      const originalHTML = runBtn.innerHTML;
      runBtn.innerHTML = 'running<span class="arrow">…</span>';

      setTimeout(() => {
        runBtn.innerHTML = originalHTML;
        formNote.textContent = 'Out[8]: message sent locally — wire this form up to an email service or backend to actually receive it.';
        contactForm.reset();
      }, 700);
    });
  }
})();
