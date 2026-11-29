// The parent opener owns reveal timing; text never flashes over a blank load.
// Renders silky, per-pixel anti-aliased velvet drapery curtains in WebGL so
// folds curve, ripple, and glide smoothly off the sides with zero pixelation.
(() => {
  if (window.parent === window) return;
  document.documentElement.classList.add('awaiting-open');
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let ready = false;
  let preparing = false;
  let scrollRevealsReady = false;
  let curtainTimer = null;
  let rafId = null;
  let curtainState = 'closed'; // 'closed' | 'opening' | 'open'
  let textRevealed = false;
  let velvetImg = null;
  let glState = null;

  const urlParams = new URLSearchParams(window.location.search);
  let dynamicName = (urlParams.get('name') || '').trim();
  let dynamicCode = (urlParams.get('code') || '').trim();
  let dynamicSlug = (urlParams.get('slug') || '').trim();
  if (dynamicSlug) window.__ACTA_SLUG__ = dynamicSlug;
  let lastAppliedName = 'Nguyễn Phương Duy';

  function applyDynamicRecipient() {
    if (dynamicSlug) window.__ACTA_SLUG__ = dynamicSlug;
    if (!dynamicName) return;
    const prevName = lastAppliedName;
    const nameEl = document.querySelector('.hero-recipient-name');
    if (nameEl && nameEl.textContent !== dynamicName) {
      nameEl.textContent = dynamicName;
    }
    // Replace previous/fixture name in welcome tagline / paragraphs
    const rootEl = document.getElementById('root');
    if (rootEl) {
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (node.nodeValue && prevName && node.nodeValue.includes(prevName)) {
          node.nodeValue = node.nodeValue.replaceAll(prevName, dynamicName);
        }
      }
      // Pre-fill React controlled RSVP full name input cleanly if empty or still fixture
      const rsvpNameInput = rootEl.querySelector('#name, form input[type="text"]');
      if (rsvpNameInput && (!rsvpNameInput.value || rsvpNameInput.value === prevName)) {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value',
        )?.set;
        if (setter) setter.call(rsvpNameInput, dynamicName);
        else rsvpNameInput.value = dynamicName;
        rsvpNameInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    lastAppliedName = dynamicName;
  }

  const DURATION_MS = 2200;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  const notify = () =>
    window.parent.postMessage(
      { type: 'acta:interior-ready' },
      window.location.origin,
    );

  const VERT_SRC = `
    attribute vec2 a_pos;
    varying vec2 v_uv;
    void main() {
      v_uv = a_pos * 0.5 + 0.5;
      v_uv.y = 1.0 - v_uv.y;
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const FRAG_SRC = `
    precision highp float;
    uniform sampler2D u_velvet;
    uniform float u_t;
    uniform vec2 u_res;
    varying vec2 v_uv;

    float easeInOutCubic(float x) {
      return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5;
    }

    // Sweep curtains cleanly all the way open off the edges so the full-bleed
    // Royal Burgundy & Champagne-Gold Gala cover shines completely unobstructed.
    float openEdge(float v) {
      return -0.02;
    }

    vec3 closedPlateGradient(float u, vec3 col) {
      // Exact match to the closed velvet lighting in acta-opening-curtain-v2.mp4
      vec4 g0 = vec4(24.0/255.0, 1.0/255.0, 6.0/255.0, 0.466667);
      vec4 g1 = vec4(24.0/255.0, 1.0/255.0, 6.0/255.0, 0.0);
      vec4 g2 = vec4(239.0/255.0, 194.0/255.0, 130.0/255.0, 0.070588);
      vec4 g3 = vec4(23.0/255.0, 3.0/255.0, 7.0/255.0, 0.533333);
      vec4 g;
      if (u < 0.4) {
        g = mix(g0, g1, u / 0.4);
      } else if (u < 0.85) {
        g = mix(g1, g2, (u - 0.4) / 0.45);
      } else {
        g = mix(g2, g3, (u - 0.85) / 0.15);
      }
      return mix(col, g.rgb, g.a);
    }

    vec3 goldTrimColor(float v) {
      vec3 c0 = vec3(128.0, 96.0, 46.0) / 255.0;
      vec3 c1 = vec3(242.0, 215.0, 157.0) / 255.0;
      vec3 c2 = vec3(145.0, 97.0, 36.0) / 255.0;
      return v < 0.45 ? mix(c0, c1, v / 0.45) : mix(c1, c2, (v - 0.45) / 0.55);
    }

    void main() {
      float t = clamp(u_t, 0.0, 1.0);
      float x = v_uv.x;
      float v = clamp((v_uv.y + 0.03) / 1.06, 0.0, 1.0);
      float sx = x < 0.5 ? x : 1.0 - x;
      float aa = 1.5 / max(u_res.x, 1.0);

      // Hand-pull originates around mid-height (v = 0.42): middle parts first,
      // top rings glide along the rail, heavy bottom hem trails softly with inertia.
      float distFromPull = v < 0.42 ? (0.42 - v) * 0.28 : (v - 0.42) * 0.42;
      float localT = clamp((t - distFromPull) / (1.0 - distFromPull * 0.78), 0.0, 1.0);
      float p = t <= 0.0 ? 0.0 : (t >= 1.0 ? 1.0 : easeInOutCubic(localT));

      float moveEnv = sin(3.14159265 * p);
      float wavePhase = t * 10.0;
      float ripple = (0.022 * sin(v * 6.8 - wavePhase)
                    + 0.008 * sin(v * 12.5 - wavePhase * 1.45))
                    * pow(v, 0.82) * moveEnv;

      float settle = 0.0;
      if (t > 0.60 && t < 1.0) {
        float sT = (t - 0.60) / 0.40;
        settle = 0.016 * v * v * exp(-4.4 * sT) * sin(6.6 * sT);
      }

      float edge = clamp(mix(0.505, openEdge(v), p) + ripple + settle, -0.03, 0.515);

      // Soft cast shadow on the gala stage just past the curved velvet edge (fades out cleanly as curtains clear the frame)
      float edgeFade = smoothstep(-0.015, 0.05, edge);
      float shadowDist = max(0.0, sx - edge);
      float shadowAlpha = exp(-shadowDist / 0.028) * 0.44 * smoothstep(0.0, 0.14, t) * edgeFade;
      vec4 shadowCol = vec4(vec3(0.055, 0.005, 0.016) * shadowAlpha, shadowAlpha);

      // Smooth per-pixel coverage mask for the curtain silhouette
      float mask = smoothstep(edge + aa, edge - aa, sx);
      if (mask <= 0.001) {
        gl_FragColor = shadowCol;
        return;
      }

      // Plush horizontal gathering (1.55x max compression) while outer folds glide offscreen
      // so the velvet keeps wide, sculptural pleats instead of squished stripes.
      float gatherScale = mix(1.0, 1.55, p);
      float uLinear = 1.0 - (edge - sx) * gatherScale / 0.505;
      float waveRip = sin(uLinear * 11.0 - v * 4.5 + t * 7.0) * 0.012 * moveEnv * v;
      float u = clamp(uLinear + waveRip, 0.0, 1.0);

      // Subtle downward catenary drape in V near the pulled inner edge
      float vSag = v - 0.028 * p * pow(u, 1.8) * sin(3.14159265 * v);
      vec3 tex = texture2D(u_velvet, vec2(u, clamp(vSag, 0.0, 1.0))).rgb;

      // Apply closed-plate gradient (100% seamless handoff at t=0)
      vec3 col = closedPlateGradient(u, tex);

      // Dynamic 3D velvet fold sheen & shadow deepening while moving / gathered
      float pleatLight = cos(uLinear * 11.0 - v * 4.5 + t * 7.0) * 0.055 * moveEnv * v;
      col += vec3(0.26, 0.07, 0.05) * max(0.0, pleatLight);
      col *= 1.0 - max(0.0, -pleatLight) * 1.4;

      // Soft rounded turnover highlight + edge occlusion along the curved inner fold
      float edgeProximity = smoothstep(0.84, 0.97, u) * smoothstep(1.0, 0.96, u);
      col += vec3(0.18, 0.11, 0.06) * edgeProximity * p * 0.45;
      float innerDark = smoothstep(0.95, 1.0, u) * p * 0.28;
      col *= (1.0 - innerDark);

      // Curved gold braided piping along the inner hem
      float trimCenter = 1.0 - 0.0084;
      float trimHalf = max(0.0028, aa * 1.6);
      float trimMask = smoothstep(trimHalf + aa, trimHalf * 0.4, abs(u - trimCenter));
      float trimAlpha = mix(0.65, 0.22, smoothstep(0.0, 0.85, t));
      col = mix(col, goldTrimColor(v), trimMask * trimAlpha);

      // Composite anti-aliased curtain cleanly over its cast shadow (premultiplied alpha)
      vec4 curtainCol = vec4(col, 1.0);
      gl_FragColor = mix(shadowCol, curtainCol, mask);
    }
  `;

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function initWebGL(canvas) {
    if (glState && glState.canvas === canvas) return glState;
    const gl =
      canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
      }) ||
      canvas.getContext('experimental-webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
        preserveDrawingBuffer: true,
      });
    if (!gl) return null;

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    glState = {
      canvas,
      gl,
      prog,
      buf,
      tex,
      texUploaded: false,
      aPos: gl.getAttribLocation(prog, 'a_pos'),
      uVelvet: gl.getUniformLocation(prog, 'u_velvet'),
      uT: gl.getUniformLocation(prog, 'u_t'),
      uRes: gl.getUniformLocation(prog, 'u_res'),
    };
    return glState;
  }

  function resizeCanvas(canvas) {
    const stage = document.querySelector('.hero-curtain-stage');
    if (!stage || !canvas) return null;
    const rect = stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(stage.clientWidth || rect.width));
    const h = Math.max(1, Math.round(stage.clientHeight || rect.height));
    // Cap DPR at 1.5 for silky 60fps mobile WebGL rendering (44% fewer shader pixels than 2x)
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    return { pw, ph };
  }

  function renderFrame(tNorm) {
    const canvas = document.querySelector('.hero-curtain-canvas');
    if (!canvas || !velvetImg || !velvetImg.naturalWidth) return;
    const dims = resizeCanvas(canvas);
    if (!dims) return;

    const state = initWebGL(canvas);
    if (!state) return;
    const { gl, prog, buf, tex, aPos, uVelvet, uT, uRes } = state;

    if (!state.texUploaded) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        velvetImg,
      );
      state.texUploaded = true;
    }

    gl.viewport(0, 0, dims.pw, dims.ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(uVelvet, 0);
    gl.uniform1f(uT, tNorm);
    gl.uniform2f(uRes, dims.pw, dims.ph);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function measureCurtain() {
    const height = document.querySelector('.hero-stage')?.clientHeight;
    if (height && root.clientHeight) {
      root.style.setProperty(
        '--curtain-closed-y',
        String(Math.min(1, root.clientHeight / height)),
      );
    }
  }

  function stopAnimation() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function releaseCurtainGpu() {
    const canvas = document.querySelector('.hero-curtain-canvas');
    if (canvas) {
      canvas.width = 1;
      canvas.height = 1;
    }
  }

  function finishCurtain() {
    const wasOpening =
      curtainState === 'opening' || root.classList.contains('curtain-opening');
    stopAnimation();
    window.clearTimeout(curtainTimer);
    curtainTimer = null;
    curtainState = 'open';
    textRevealed = true;
    root.classList.remove('awaiting-open', 'curtain-opening');
    root.classList.add('hero-text-reveal', 'curtain-done');
    releaseCurtainGpu();
    if (wasOpening)
      window.parent.postMessage(
        { type: 'acta:curtain-complete' },
        window.location.origin,
      );
  }

  function openCurtain() {
    if (!root.classList.contains('awaiting-open') && curtainState !== 'closed')
      return;
    measureCurtain();
    root.classList.remove('awaiting-open', 'curtain-done');
    if (reducedMotion.matches) {
      curtainState = 'open';
      textRevealed = true;
      root.classList.add('hero-text-reveal', 'curtain-done');
      releaseCurtainGpu();
      return;
    }
    curtainState = 'opening';
    textRevealed = false;
    root.classList.remove('hero-text-reveal');
    root.classList.add('curtain-opening');
    renderFrame(0);
    const startTime = performance.now();
    function tick(now) {
      if (curtainState !== 'opening') return;
      const tNorm = clamp((now - startTime) / DURATION_MS, 0, 1);
      renderFrame(tNorm);
      // Trigger choreographed typography reveal right as curtains clear the center frame
      if (!textRevealed && tNorm >= 0.54) {
        textRevealed = true;
        root.classList.add('hero-text-reveal');
      }
      if (tNorm < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
        finishCurtain();
      }
    }
    stopAnimation();
    rafId = window.requestAnimationFrame(tick);
    curtainTimer = window.setTimeout(finishCurtain, DURATION_MS + 500);
  }

  function initScrollReveals() {
    if (scrollRevealsReady || reducedMotion.matches) return;
    if (typeof IntersectionObserver !== 'function') return;
    const rootEl = document.getElementById('root');
    if (!rootEl) return;
    scrollRevealsReady = true;

    const animateCountUp = (numEl, target = 7, duration = 1150, padLen = 0) => {
      if (!numEl || numEl.dataset.counted) return;
      numEl.dataset.counted = '1';
      const fmt = (n) => (padLen > 0 ? String(n).padStart(padLen, '0') : String(n));
      numEl.textContent = fmt(0);
      const start = performance.now();
      let lastVal = 0;
      function step(now) {
        const p = clamp((now - start) / duration, 0, 1);
        // Smooth ease-out cubic: starts brisk, decelerates gracefully onto target
        const eased = 1 - Math.pow(1 - p, 3);
        const val = Math.min(target, Math.floor(eased * (target + 0.35)));
        if (val !== lastVal) {
          lastVal = val;
          numEl.textContent = fmt(val);
        }
        if (p < 1) {
          window.requestAnimationFrame(step);
        } else {
          numEl.textContent = fmt(target);
          numEl.classList.add('medallion-landed');
        }
      }
      window.requestAnimationFrame(step);
    };

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('sr-visible');
            if (entry.target.classList.contains('anniversary-medallion')) {
              const numEl = entry.target.querySelector('span:first-child');
              animateCountUp(numEl, 7, 1150, 0);
            } else if (entry.target.classList.contains('countdown-unit')) {
              const valEl = entry.target.querySelector('.countdown-value');
              const target = parseInt(valEl?.textContent || '0', 10);
              if (Number.isFinite(target) && target > 0) {
                animateCountUp(valEl, target, 1100, 2);
              }
            }
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' },
    );

    const register = (el, kind = 'up', delayMs = 0) => {
      if (!el || el.classList.contains('sr-reveal')) return;
      if (el.closest('.hero-stage')) return;
      // Skip elements already animated by Framer Motion inline transforms/opacity
      if (el.style.opacity !== '' || el.style.transform !== '') return;
      el.classList.add('sr-reveal');
      if (kind && kind !== 'up') el.setAttribute('data-sr', kind);
      if (delayMs > 0) el.style.setProperty('--sr-delay', delayMs + 'ms');
      io.observe(el);
    };

    // 1. Tailored choreography for Anniversary section
    const ann = document.getElementById('anniversary');
    if (ann) {
      register(ann.querySelector('.anniversary-medallion'), 'scale', 0);
      register(ann.querySelector('.anniversary-community'), 'up', 90);
      register(ann.querySelector('#anniversary-title'), 'up', 160);
      register(ann.querySelector('.anniversary-message'), 'up', 230);
      register(ann.querySelector('.anniversary-invitation'), 'up', 300);
      ann.querySelectorAll('.anniversary-values > span').forEach((s, i) =>
        register(s, 'scale', 350 + i * 90),
      );
    }

    // 2. Tailored choreography for Event Details section
    const details = document.getElementById('event-details');
    if (details) {
      register(details.querySelector('.event-card'), 'scale', 0);
      const copyNodes = details.querySelectorAll(
        '.event-card-eyebrow, #event-details-title, .event-card-date, .event-card-time, .event-card-divider, .event-card-venue, .event-card-venue-type, .event-card-address, .event-card-actions, .event-card-note',
      );
      copyNodes.forEach((node, i) => {
        const kind = node.classList.contains('event-card-divider')
          ? 'divider'
          : 'up';
        register(node, kind, Math.min(i * 65, 420));
      });
    }

    // 3. Tailored choreography for Countdown section
    const countdown = document.getElementById('event-countdown');
    if (countdown) {
      register(countdown.querySelector('.countdown-heading'), 'up', 0);
      register(countdown.querySelector('.countdown-column-left'), 'left', 120);
      register(countdown.querySelector('.countdown-column-right'), 'right', 120);
      countdown
        .querySelectorAll('.countdown-unit')
        .forEach((u, i) => register(u, 'scale', 140 + i * 95));
      register(countdown.querySelector('.countdown-message'), 'up', 360);
    }

    // 4. Audit & enhance every remaining section + footer (excluding hero and already-animated Framer blocks)
    const sections = rootEl.querySelectorAll('section, footer');
    sections.forEach((sec) => {
      if (
        sec.id === 'anniversary' ||
        sec.id === 'event-details' ||
        sec.id === 'event-countdown' ||
        sec.classList.contains('hero-stage') ||
        sec.querySelector('.hero-stage')
      ) {
        return;
      }
      const targets = sec.querySelectorAll(
        'h2, h3, form, [data-orientation="vertical"] > div, img, footer > div',
      );
      let idx = 0;
      targets.forEach((el) => {
        if (el.closest('.sr-reveal')) return;
        // Skip if element or close ancestor is already driven by Framer Motion inline styles
        if (
          el.style.opacity !== '' ||
          el.style.transform !== '' ||
          el.closest('[style*="opacity: 0"], [style*="transform:"]')
        ) {
          return;
        }
        const kind = el.tagName === 'IMG' ? 'scale' : 'up';
        register(el, kind, Math.min(idx * 75, 340));
        idx++;
      });
      // If footer itself had no matched sub-targets, animate the footer cleanly
      if (sec.tagName === 'FOOTER' && idx === 0) {
        register(sec, 'up', 0);
      }
    });

    // 5. Desktop floating Gala navigation visibility & active chapter highlight
    const nav = document.querySelector('.desktop-gala-nav');
    if (nav) {
      const navLinks = Array.from(nav.querySelectorAll('.desktop-gala-link'));
      const trackedIds = navLinks
        .map((a) => a.getAttribute('data-nav-target'))
        .filter(Boolean);
      const updateNav = () => {
        const heroH = document.querySelector('.hero-stage')?.offsetHeight || 720;
        nav.classList.toggle('nav-visible', window.scrollY > heroH * 0.62);
        let activeId = '';
        for (const id of trackedIds) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.42) {
            activeId = id;
          }
        }
        navLinks.forEach((a) =>
          a.classList.toggle(
            'is-active',
            a.getAttribute('data-nav-target') === activeId,
          ),
        );
      };
      window.addEventListener('scroll', updateNav, { passive: true });
      window.addEventListener('resize', updateNav, { passive: true });
      updateNav();
    }
  }

  function prepare() {
    if (ready) {
      if (curtainState === 'closed') renderFrame(0);
      notify();
      return;
    }
    if (preparing) return;
    const cover = document.querySelector('.hero-stage > img');
    const canvas = document.querySelector('.hero-curtain-canvas');
    if (!cover || !canvas) return;
    observer.disconnect();
    preparing = true;
    const velvet = new Image();
    velvet.src = '../motion/curtain-velvet-v1.webp';
    velvetImg = velvet;
    Promise.allSettled([
      cover.decode(),
      velvet.decode(),
      document.fonts.load(
        '400 48px "Maison Script"',
        'Đại tiệc 7 năm Nguyễn Phương Duy',
      ),
      document.fonts.load(
        '600 14px "Cormorant Garamond"',
        'LIÊN MINH CỘNG ĐỒNG AFFILIATE THỰC CHIẾN 05.12.2026',
      ),
      document.fonts.load(
        'italic 500 16px "Cormorant Garamond"',
        'Hội tụ – Tôn vinh – Vươn tầm Trân trọng kính mời',
      ),
      document.fonts.load(
        '400 12px "Be Vietnam Pro"',
        '15:00 – 21:00 · TP. Hồ Chí Minh XEM THƯ MỜI',
      ),
      document.fonts.ready,
    ]).then(() => {
      ready = true;
      applyDynamicRecipient();
      measureCurtain();
      renderFrame(curtainState === 'open' ? 1 : 0);
      initScrollReveals();
      notify();
    });
  }

  const observer = new MutationObserver(() => {
    if (
      document.querySelector('.hero-stage > img') &&
      document.querySelector('.hero-curtain-canvas')
    ) {
      observer.disconnect();
      prepare();
    }
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  window.addEventListener('message', (event) => {
    if (
      event.origin !== window.location.origin ||
      event.source !== window.parent
    )
      return;
    if (event.data?.type === 'acta:set-recipient') {
      if (event.data.name) dynamicName = String(event.data.name).trim();
      if (event.data.code) dynamicCode = String(event.data.code).trim();
      if (event.data.slug) dynamicSlug = String(event.data.slug).trim();
      applyDynamicRecipient();
    }
    if (event.data?.type === 'acta:prepare') prepare();
    if (event.data?.type === 'acta:opening-complete') openCurtain();
    if (event.data?.type === 'acta:finish-curtain') finishCurtain();
    if (event.data?.type === 'acta:reset') {
      stopAnimation();
      window.clearTimeout(curtainTimer);
      curtainTimer = null;
      curtainState = 'closed';
      textRevealed = false;
      root.classList.remove('curtain-opening', 'hero-text-reveal', 'curtain-done');
      root.classList.add('awaiting-open');
      window.scrollTo({ top: 0, behavior: 'instant' });
      measureCurtain();
      renderFrame(0);
    }
  });

  window.addEventListener('resize', () => {
    if (root.classList.contains('awaiting-open')) measureCurtain();
    if (ready && curtainState === 'closed') {
      renderFrame(0);
    }
  });

  reducedMotion.addEventListener('change', (event) => {
    if (event.matches && curtainState === 'opening') finishCurtain();
  });

  prepare();
})();
