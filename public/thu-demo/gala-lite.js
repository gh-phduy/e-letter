(() => {
  'use strict';

  const EVENT_START_MS = Date.parse('2026-12-05T15:00:00+07:00');
  const MAPS_URL =
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('Luxury Palace, 171 Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh');

  const cfg = window.ACTA_CONFIG || {};
  const sbUrl = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const sbKey = (cfg.SUPABASE_ANON_KEY || '').trim();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 0. ZALO IN-APP BROWSER GATE
  // Now that default mode is 100% Pure-CSS 3D (zero <video>, zero <iframe>),
  // letters open directly & smoothly inside Zalo iOS/Android!
  // Gate activates only if ?mode=video is explicitly forced inside Zalo, or ?test_zalo=1.
  const searchParams = new URLSearchParams(window.location.search);
  const useVideoMode = searchParams.get('mode') === 'video';
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isZalo =
    (useVideoMode &&
      (/Zalo/i.test(ua) || typeof window.ZaloJavaScriptInterface !== 'undefined')) ||
    searchParams.get('test_zalo') === '1';

  const zaloGate = document.getElementById('zalo-gate');
  if (isZalo && zaloGate) {
    const appEl = document.getElementById('letter-app');
    if (appEl) appEl.hidden = true;
    zaloGate.hidden = false;

    const browserNameEl = document.getElementById('zalo-browser-name');
    const step1El = document.getElementById('zalo-step-1');
    const step2El = document.getElementById('zalo-step-2');
    const androidActions = document.getElementById('zalo-android-actions');
    const openChromeLink = document.getElementById('zalo-open-chrome');
    const copyBtn = document.getElementById('zalo-copy-btn');
    const copyLabel = document.getElementById('zalo-copy-label');

    const cleanUrl = window.location.href.replace(/[?&]test_zalo=1/, '');
    if (isIOS) {
      if (browserNameEl) browserNameEl.textContent = 'Safari';
      if (step1El)
        step1El.innerHTML =
          'Chạm biểu tượng <strong>•••</strong> ở <strong>góc trên bên phải</strong> màn hình';
      if (step2El)
        step2El.innerHTML =
          'Chọn <strong>Mở bằng trình duyệt mặc định</strong> (hoặc <strong>Safari</strong>)';
    } else if (isAndroid) {
      if (browserNameEl) browserNameEl.textContent = 'Chrome';
      if (step1El)
        step1El.innerHTML =
          'Hoặc chạm biểu tượng <strong>⋮</strong> ở <strong>góc trên bên phải</strong> màn hình';
      if (step2El)
        step2El.innerHTML = 'Chọn <strong>Mở bằng trình duyệt</strong> (Chrome)';
      if (androidActions && openChromeLink) {
        const noProto = cleanUrl.replace(/^https?:\/\//i, '');
        openChromeLink.href =
          'intent://' +
          noProto +
          '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' +
          encodeURIComponent(cleanUrl) +
          ';end';
        androidActions.hidden = false;
      }
    }

    copyBtn?.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(cleanUrl);
        } else {
          const ta = document.createElement('textarea');
          ta.value = cleanUrl;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        if (copyLabel) copyLabel.textContent = 'Đã copy link! Dán vào trình duyệt nhé';
      } catch {
        if (copyLabel) copyLabel.textContent = 'Giữ vào thanh địa chỉ để sao chép link';
      }
    });
    // Stop here: do NOT download MP4 video, do NOT track open inside Zalo WebView
    return;
  }

  const app = document.getElementById('letter-app');
  const intro = document.getElementById('intro');
  const letterContent = document.getElementById('letter-content');
  const cssEnvelope = document.getElementById('css-envelope');
  const motionIntro = document.getElementById('motion-intro');
  const motionOpen = document.getElementById('motion-open');
  const salonOpenBtn = document.getElementById('salon-open-btn');
  const notFoundEl = document.getElementById('slug-not-found');
  const notFoundMsg = document.getElementById('slug-not-found-msg');
  const rsvpForm = document.getElementById('rsvp-form');
  const rsvpName = document.getElementById('name');
  const rsvpAttendingExtras = document.getElementById('attending-extras');
  const rsvpSubmit = document.getElementById('rsvp-submit');
  const rsvpStatus = document.getElementById('rsvp-status');
  const mealDropdown = document.getElementById('meal-dropdown');
  const mealTrigger = document.getElementById('meal-trigger');
  const mealLabel = document.getElementById('meal-label');
  const mealMenu = document.getElementById('meal-menu');
  const dietaryInput = document.getElementById('primaryDietary');
  const messageInput = document.getElementById('message');
  const mapsBtn = document.getElementById('maps-link');

  let recipientName = 'Nguyễn Phương Duy';
  let recipientSlug = '';
  let selectedMeal = '';
  let phase = 'sealed'; // 'sealed' | 'opening' | 'reading'
  let openTracked = false;
  let portalStarted = false;
  let rafId = null;
  let safetyTimer = null;

  // 1. Opening Mode Selection:
  //    Default = Pure-CSS 1:1 3D Envelope (zero video, 60-120fps on Zalo/iOS/Android/Web)
  //    ?mode=video = Preserved real MP4 video flow for side-by-side comparison
  if (useVideoMode && motionIntro) {
    if (cssEnvelope) cssEnvelope.hidden = true;
    motionIntro.hidden = false;
    motionIntro.preload = 'auto';
    const isTall = window.matchMedia('(max-aspect-ratio: 1/2)').matches;
    const variant = isTall ? 'acta-open-tall-lite' : 'acta-open-lite';
    motionIntro.poster = '/thu-demo/motion/' + variant + '-poster.jpg?v=1';
    motionIntro.src = '/thu-demo/motion/' + variant + '.mp4?v=1';
  } else {
    if (cssEnvelope) cssEnvelope.hidden = false;
    if (motionIntro) motionIntro.hidden = true;
  }

  // 2. Apply recipient name everywhere instantaneously (no iframe reload!)
  function applyRecipient(name, slug, code) {
    recipientName = name;
    recipientSlug = slug || '';
    document.title = 'Thư mời ' + recipientName + ' · Đại tiệc 7 năm Acta';
    motionOpen.setAttribute('aria-label', 'Mở lá thư dành cho ' + recipientName);
    document.querySelectorAll('[data-recipient]').forEach((el) => {
      el.textContent = recipientName;
    });
    if (rsvpName && (!rsvpName.value || rsvpName.value === 'Nguyễn Phương Duy')) {
      rsvpName.value = recipientName;
    }
    if (window.ActaSeating && typeof window.ActaSeating.setGuestContext === 'function') {
      window.ActaSeating.setGuestContext({
        name: recipientName,
        slug: recipientSlug,
        code: code || '',
      });
    } else {
      window.__ACTA_PENDING_GUEST__ = {
        name: recipientName,
        slug: recipientSlug,
        code: code || '',
      };
    }
  }

  async function sbRpc(fn, body) {
    const res = await fetch(sbUrl + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: 'Bearer ' + sbKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  // 3. Resolve dynamic [slug] from Supabase
  async function resolveSlug() {
    const pathSlug = decodeURIComponent(
      window.location.pathname.replace(/^\/+|\/+$/g, ''),
    );
    if (
      !pathSlug ||
      pathSlug === 'thu-demo' ||
      pathSlug.startsWith('thu-demo/') ||
      pathSlug === 'index.html'
    ) {
      return;
    }
    if (!sbUrl || !sbKey) {
      notFoundMsg.textContent = 'Chưa cấu hình kết nối Supabase.';
      notFoundEl.hidden = false;
      return;
    }
    try {
      const rows = await sbRpc('get_invitation_by_slug', { p_slug: pathSlug });
      if (!Array.isArray(rows) || !rows.length) {
        notFoundEl.hidden = false;
        return;
      }
      applyRecipient(rows[0].full_name, rows[0].slug, rows[0].code || '');
    } catch {
      notFoundMsg.textContent =
        'Không thể tải thông tin thư mời từ máy chủ. Vui lòng thử lại sau.';
      notFoundEl.hidden = false;
    }
  }
  resolveSlug();

  // 4. Countdown timer
  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMinutes = document.getElementById('cd-minutes');
  function calcRemaining() {
    const diff = Math.max(0, EVENT_START_MS - Date.now());
    return {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff / 3600000) % 24),
      minutes: Math.floor((diff / 60000) % 60),
    };
  }
  function updateCountdown(skipIfAnimating = false) {
    if (skipIfAnimating && cdDays?.dataset.animating) return;
    const r = calcRemaining();
    if (cdDays) cdDays.textContent = String(r.days).padStart(2, '0');
    if (cdHours) cdHours.textContent = String(r.hours).padStart(2, '0');
    if (cdMinutes) cdMinutes.textContent = String(r.minutes).padStart(2, '0');
  }
  updateCountdown(false);
  window.setInterval(() => updateCountdown(true), 30000);

  // 5. Smooth Count-Up & Scroll Reveals (lightweight single IntersectionObserver)
  function animateCount(el, target, duration, padLen) {
    if (!el || el.dataset.counted || reducedMotion.matches) return;
    el.dataset.counted = '1';
    el.dataset.animating = '1';
    const fmt = (n) => (padLen ? String(n).padStart(padLen, '0') : String(n));
    const start = performance.now();
    let prev = -1;
    function tick(now) {
      const p = Math.min(1, (now - start) / duration);
      const val = Math.min(target, Math.floor((1 - Math.pow(1 - p, 3)) * (target + 0.35)));
      if (val !== prev) {
        prev = val;
        el.textContent = fmt(val);
      }
      if (p < 1) {
        window.requestAnimationFrame(tick);
      } else {
        el.textContent = fmt(target);
        delete el.dataset.animating;
      }
    }
    window.requestAnimationFrame(tick);
  }

  function initScrollEnhancements() {
    if ('IntersectionObserver' in window && !reducedMotion.matches) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const el = entry.target;
            el.classList.add('sr-visible');
            if (el.id === 'anniversary-medallion') {
              animateCount(el.querySelector('span'), 7, 900, 0);
            } else if (el.classList.contains('countdown-unit')) {
              const v = el.querySelector('.countdown-value');
              const num = parseInt(v?.textContent || '0', 10);
              if (num > 0) animateCount(v, num, 900, 2);
            }
            io.unobserve(el);
          }
        },
        { threshold: 0.12, rootMargin: '0px 0px -24px 0px' },
      );
      document.querySelectorAll('.sr-reveal').forEach((el) => io.observe(el));
    } else {
      document.querySelectorAll('.sr-reveal').forEach((el) => el.classList.add('sr-visible'));
    }

    // Desktop floating nav (throttled via rAF, runs ONLY on >= 900px)
    const nav = document.querySelector('.desktop-gala-nav');
    if (nav) {
      const links = Array.from(nav.querySelectorAll('.desktop-gala-link'));
      const ids = links.map((a) => a.dataset.navTarget).filter(Boolean);
      let pending = false;
      const updateNav = () => {
        pending = false;
        if (window.innerWidth < 900) return;
        const heroH = document.getElementById('home')?.offsetHeight || 700;
        nav.classList.toggle('nav-visible', window.scrollY > heroH * 0.62);
        let active = '';
        for (const id of ids) {
          const sec = document.getElementById(id);
          if (sec && sec.getBoundingClientRect().top <= window.innerHeight * 0.42) {
            active = id;
          }
        }
        links.forEach((a) => a.classList.toggle('is-active', a.dataset.navTarget === active));
      };
      const onScroll = () => {
        if (!pending) {
          pending = true;
          window.requestAnimationFrame(updateNav);
        }
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      updateNav();
    }
  }

  // 6. Opening Sequence: Envelope Video (0->0.94s) -> Portal Bloom -> Pure CSS GPU Velvet Curtains
  function trackOpen() {
    if (!recipientSlug || openTracked || !sbUrl || !sbKey) return;
    openTracked = true;
    sbRpc('record_invitation_open', { p_slug: recipientSlug }).catch(() => {});
  }

  function revealLetter() {
    if (phase !== 'opening') return;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    window.clearTimeout(safetyTimer);
    motionIntro.pause();
    phase = 'reading';

    letterContent.hidden = false;
    document.body.classList.remove('locked');
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (reducedMotion.matches) {
      app.classList.remove('opening', 'portal-blooming');
      app.classList.add('reading', 'hero-text-reveal', 'curtain-done');
      motionIntro.removeAttribute('src');
      motionIntro.load();
      initScrollEnhancements();
      return;
    }

    // Dissolve Golden Portal & launch GPU velvet curtain sweep
    app.classList.add('portal-dissolving', 'curtain-opening');
    window.setTimeout(() => {
      app.classList.add('hero-text-reveal');
    }, 520);
    window.setTimeout(() => {
      app.classList.add('reading');
      app.classList.remove('opening', 'css-opening', 'portal-blooming', 'portal-dissolving');
      // Free video decoder memory completely if video mode was used
      if (useVideoMode && motionIntro) {
        motionIntro.removeAttribute('src');
        motionIntro.load();
      }
    }, 640);
    window.setTimeout(() => {
      app.classList.remove('curtain-opening');
      app.classList.add('curtain-done');
      initScrollEnhancements();
    }, 1520);
  }

  function watchVideo() {
    if (phase !== 'opening') return;
    const t = motionIntro.currentTime || 0;
    if (!portalStarted && t >= 0.62) {
      portalStarted = true;
      app.classList.add('portal-blooming');
    }
    if (t >= 0.94) {
      revealLetter();
      return;
    }
    rafId = window.requestAnimationFrame(watchVideo);
  }

  function openEnvelope() {
    if (phase !== 'sealed') return;
    phase = 'opening';
    trackOpen();
    motionOpen.disabled = true;
    if (salonOpenBtn) salonOpenBtn.disabled = true;
    app.classList.add('opening');

    if (reducedMotion.matches) {
      revealLetter();
      return;
    }

    // Pure-CSS 1:1 3D Envelope opening timeline (Zero <video>, 100% GPU compositor)
    if (!useVideoMode) {
      app.classList.add('css-opening');
      window.setTimeout(() => {
        if (phase === 'opening') {
          portalStarted = true;
          app.classList.add('portal-blooming');
        }
      }, 620);
      safetyTimer = window.setTimeout(revealLetter, 920);
      return;
    }

    // Preserved Real Video Flow (?mode=video)
    motionIntro.addEventListener(
      'webkitbeginfullscreen',
      () => {
        try {
          if (motionIntro.webkitExitFullscreen) motionIntro.webkitExitFullscreen();
        } catch {}
        app.classList.add('portal-blooming');
        window.setTimeout(revealLetter, 220);
      },
      { once: true },
    );

    safetyTimer = window.setTimeout(() => {
      if (phase === 'opening') {
        app.classList.add('portal-blooming');
        window.setTimeout(revealLetter, 260);
      }
    }, 1500);

    rafId = window.requestAnimationFrame(watchVideo);
    const playPromise = motionIntro.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        app.classList.add('portal-blooming');
        window.setTimeout(revealLetter, 260);
      });
    }
  }

  motionOpen.addEventListener('click', openEnvelope);
  if (salonOpenBtn) salonOpenBtn.addEventListener('click', openEnvelope);
  motionIntro.addEventListener('ended', revealLetter);
  motionIntro.addEventListener('error', () => {
    if (phase === 'opening') revealLetter();
  });

  // 7. Bulletproof Google Maps button (Mobile Zalo/Messenger WebView + Desktop Web)
  if (mapsBtn) {
    mapsBtn.href = MAPS_URL;
    mapsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const win = window.open(MAPS_URL, '_blank', 'noopener,noreferrer');
      if (!win || win.closed) {
        window.location.href = MAPS_URL;
      }
    });
  }

  // 8. RSVP Form (Clean 3-field submission: Name, Attendance, Message)
  rsvpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const statusChoice = rsvpForm.querySelector('input[name="attendance"]:checked')?.value;
    if (!statusChoice) {
      rsvpStatus.style.color = '#f5b8b8';
      rsvpStatus.textContent = 'Vui lòng chọn dự kiến tham dự hoặc chưa thể tham dự.';
      return;
    }

    const rsvp_note = messageInput?.value.trim() || null;

    if (!recipientSlug || !sbUrl || !sbKey) {
      rsvpStatus.style.color = '#e9c477';
      rsvpStatus.textContent =
        'Bản xem thử: phản hồi chưa được gửi đến Ban tổ chức (hãy mở bằng link thư mời riêng).';
      return;
    }

    rsvpSubmit.disabled = true;
    rsvpStatus.style.color = '#e9c477';
    rsvpStatus.textContent = 'Đang gửi phản hồi đến Ban tổ chức…';
    try {
      await sbRpc('submit_invitation_rsvp', {
        p_slug: recipientSlug,
        p_status: statusChoice,
        p_meal: null,
        p_dietary: null,
        p_note: rsvp_note,
      });
      rsvpStatus.style.color = '#8ce0a8';
      rsvpStatus.textContent =
        statusChoice === 'declined'
          ? 'Cảm ơn Quý vị đã phản hồi. Hẹn đồng hành cùng Quý vị ở những dịp sắp tới!'
          : 'Cảm ơn Quý vị đã xác nhận tham dự! Ban tổ chức rất hân hạnh đón tiếp.';
    } catch (err) {
      rsvpStatus.style.color = '#f5b8b8';
      rsvpStatus.textContent = 'Không gửi được phản hồi (' + err.message + '), vui lòng thử lại.';
    } finally {
      rsvpSubmit.disabled = false;
    }
  });
})();
