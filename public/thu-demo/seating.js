(() => {
  'use strict';

  const DAIHOI_PHOTO_BASE = 'https://daihoi.apps.actapilot.com/api/photo?key=';
  const ZOOM_STEPS = [1, 1.3, 1.65, 2.1];
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

  const cfg = window.ACTA_CONFIG || {};
  const sbUrl = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const sbKey = (cfg.SUPABASE_ANON_KEY || '').trim();

  const root = document.getElementById('seating-root');
  if (!root) return;

  const state = {
    layout: null,
    usingSeedFallback: false,
    zoomIdx: 0,
    viewFilter: 'all', // 'all' | 'free-seats' | 'free-stalls'
    guestContext: {
      name: '',
      code: '',
      slug: '',
    },
    modalEl: null,
    cropperEl: null,
    lightboxEl: null,
    lbImages: [],
    lbIndex: 0,
    activePhotoKey: '',
    activePhotoPreviewUrl: '',
    activeStallImages: [],
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────────────────

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function norm(s) {
    return String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'd')
      .toLowerCase()
      .trim();
  }

  function initials(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function photoUrl(key) {
    if (!key) return '';
    const k = String(key).trim();
    if (/^(https?:|data:|blob:)/i.test(k)) return k;
    if (k.startsWith('sb:') && sbUrl) {
      return sbUrl + '/storage/v1/object/public/event-photos/' + k.slice(3);
    }
    return DAIHOI_PHOTO_BASE + encodeURIComponent(k);
  }

  function normalizeWebsite(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    return 'https://' + u;
  }

  function randomId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
  }

  function computeStats(tables) {
    let totalSeats = 0;
    let taken = 0;
    let fullTables = 0;
    for (const t of tables) {
      const len = t.seats.length;
      const c = t.seats.filter((s) => s.registered).length;
      totalSeats += len;
      taken += c;
      if (len > 0 && c === len) fullTables += 1;
    }
    return {
      totalSeats,
      taken,
      free: totalSeats - taken,
      totalTables: tables.length,
      fullTables,
      percent: totalSeats > 0 ? Math.round((taken / totalSeats) * 100) : 0,
    };
  }

  function rimGradient(seats, activeSeatId) {
    const n = seats.length || 10;
    const step = 360 / n;
    const segs = seats.map((seat, i) => {
      const a = (i * step).toFixed(1);
      const b = ((i + 1) * step).toFixed(1);
      let color = 'rgba(233, 196, 119, 0.18)';
      if (activeSeatId && seat.id === activeSeatId) color = '#ffffff';
      else if (seat.registered) color = '#e9c477';
      return `${color} ${a}deg ${b}deg`;
    });
    return segs.join(', ');
  }

  function findSeat(seatId) {
    if (!state.layout) return null;
    for (const table of state.layout.tables) {
      for (const seat of table.seats) {
        if (seat.id === seatId) return { table, seat };
      }
    }
    return null;
  }

  function findStall(stallId) {
    if (!state.layout) return null;
    return state.layout.stalls.find((s) => s.id === stallId) || null;
  }

  function findInvitedGuestSeat() {
    if (!state.layout) return null;
    const code = String(state.guestContext.code || '').trim().toUpperCase();
    const nameN = norm(state.guestContext.name);
    if (code) {
      for (const t of state.layout.tables) {
        for (const s of t.seats) {
          if (s.registered && String(s.actaCode || '').trim().toUpperCase() === code) {
            return { table: t, seat: s };
          }
        }
      }
    }
    if (state.guestContext.slug && nameN.length >= 2) {
      for (const t of state.layout.tables) {
        for (const s of t.seats) {
          if (s.registered && norm(s.name) === nameN) {
            return { table: t, seat: s };
          }
        }
      }
    }
    return null;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Supabase API & Storage Upload
  // ─────────────────────────────────────────────────────────────────────────

  async function sbRpc(fn, body) {
    if (!sbUrl || !sbKey) throw new Error('Chưa cấu hình Supabase.');
    const res = await fetch(sbUrl + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: 'Bearer ' + sbKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body || {}),
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg = (data && (data.message || data.error || data.hint)) || 'HTTP ' + res.status;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function uploadImageBlob(blob, folder) {
    const fileName = `${folder}/${randomId()}.jpg`;
    if (state.usingSeedFallback || !sbUrl || !sbKey) {
      const dataUrl = await blobToDataUrl(blob);
      return { key: dataUrl, previewUrl: dataUrl };
    }
    const res = await fetch(
      sbUrl + '/storage/v1/object/event-photos/' + fileName,
      {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: 'Bearer ' + sbKey,
          'Content-Type': 'image/jpeg',
          'x-upsert': 'true',
        },
        body: blob,
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error('Tải ảnh thất bại (' + res.status + '): ' + errText.slice(0, 140));
    }
    const key = 'sb:' + fileName;
    return { key, previewUrl: photoUrl(key) };
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
      reader.readAsDataURL(blob);
    });
  }

  async function loadLayout() {
    try {
      const data = await sbRpc('get_event_layout', {});
      if (data && Array.isArray(data.tables) && data.tables.length > 0) {
        state.layout = data;
        state.usingSeedFallback = false;
        renderMain();
        return;
      }
    } catch {
      // Fallback to local seed JSON if Supabase SQL has not been applied yet
    }

    try {
      const res = await fetch('/thu-demo/seating-seed.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const seed = await res.json();
      seed.stats = computeStats(seed.tables);
      state.layout = seed;
      state.usingSeedFallback = true;
      renderMain();
    } catch (err) {
      root.innerHTML =
        '<div class="st-panel"><p class="st-err">Không thể tải sơ đồ chỗ ngồi (' +
        esc(err.message) +
        '). Vui lòng tải lại trang.</p></div>';
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Client-side Image Compress & 3:4 Portrait Cropper
  // ─────────────────────────────────────────────────────────────────────────

  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Không đọc được tệp ảnh.'));
      };
      img.src = url;
    });
  }

  async function compressStallImage(file, maxEdge = 1400) {
    const img = await loadImageFromFile(file);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    if (Math.max(w, h) > maxEdge) {
      const ratio = maxEdge / Math.max(w, h);
      w = Math.round(w * ratio);
      h = Math.round(h * ratio);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Nén ảnh thất bại.'))),
        'image/jpeg',
        0.82,
      );
    });
  }

  function openPortraitCropper(file) {
    return new Promise((resolve, reject) => {
      loadImageFromFile(file)
        .then((img) => {
          const overlay = document.createElement('div');
          overlay.className = 'st-crop-overlay';
          overlay.innerHTML = `
            <div class="st-crop-card" role="dialog" aria-modal="true" aria-label="Căn chỉnh ảnh đại diện 3:4">
              <div class="st-sheet-head">
                <div class="st-sheet-head-text">
                  <div class="st-sheet-eyebrow">Ảnh đại diện 3:4</div>
                  <h3 class="st-sheet-title" style="font-size:21px">Căn chỉnh ảnh</h3>
                </div>
                <button type="button" class="st-icon-btn" data-crop-cancel aria-label="Đóng">×</button>
              </div>
              <div class="st-crop-stage">
                <canvas width="600" height="800"></canvas>
                <div class="st-crop-grid"></div>
              </div>
              <div class="st-crop-controls">
                <div class="st-crop-zoom-row">
                  <span>Thu phóng</span>
                  <input type="range" min="1" max="4" step="0.02" value="1" data-crop-zoom />
                  <span data-crop-pct>1.0×</span>
                </div>
                <div class="st-crop-actions">
                  <button type="button" class="st-btn-secondary" data-crop-reset>Đặt lại</button>
                  <button type="button" class="st-btn-secondary" data-crop-cancel>Huỷ</button>
                  <button type="button" class="st-submit-btn" style="flex:1.4;padding:11px 14px" data-crop-apply>Dùng ảnh này</button>
                </div>
              </div>
            </div>
          `;
          document.body.appendChild(overlay);
          state.cropperEl = overlay;

          const canvas = overlay.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          const zoomInput = overlay.querySelector('[data-crop-zoom]');
          const zoomPct = overlay.querySelector('[data-crop-pct]');
          const stage = overlay.querySelector('.st-crop-stage');

          const cw = canvas.width;
          const ch = canvas.height;
          const baseScale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
          let zoom = 1;
          let offX = 0;
          let offY = 0;

          function clampOffsets() {
            const drawW = img.naturalWidth * baseScale * zoom;
            const drawH = img.naturalHeight * baseScale * zoom;
            const maxX = Math.max(0, (drawW - cw) / 2);
            const maxY = Math.max(0, (drawH - ch) / 2);
            offX = Math.max(-maxX, Math.min(maxX, offX));
            offY = Math.max(-maxY, Math.min(maxY, offY));
          }

          function draw() {
            clampOffsets();
            ctx.fillStyle = '#1b160e';
            ctx.fillRect(0, 0, cw, ch);
            const drawW = img.naturalWidth * baseScale * zoom;
            const drawH = img.naturalHeight * baseScale * zoom;
            const x = (cw - drawW) / 2 + offX;
            const y = (ch - drawH) / 2 + offY;
            ctx.drawImage(img, x, y, drawW, drawH);
            zoomInput.value = String(zoom);
            zoomPct.textContent = zoom.toFixed(1) + '×';
          }
          draw();

          let dragging = false;
          let lastX = 0;
          let lastY = 0;
          stage.addEventListener('pointerdown', (e) => {
            dragging = true;
            lastX = e.clientX;
            lastY = e.clientY;
            stage.setPointerCapture(e.pointerId);
          });
          stage.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            const rect = stage.getBoundingClientRect();
            const sx = cw / rect.width;
            const sy = ch / rect.height;
            offX += (e.clientX - lastX) * sx;
            offY += (e.clientY - lastY) * sy;
            lastX = e.clientX;
            lastY = e.clientY;
            draw();
          });
          stage.addEventListener('pointerup', () => {
            dragging = false;
          });
          stage.addEventListener('pointercancel', () => {
            dragging = false;
          });
          stage.addEventListener(
            'wheel',
            (e) => {
              e.preventDefault();
              zoom = Math.max(1, Math.min(4, zoom - e.deltaY * 0.002));
              draw();
            },
            { passive: false },
          );
          zoomInput.addEventListener('input', () => {
            zoom = Number(zoomInput.value);
            draw();
          });
          overlay.querySelector('[data-crop-reset]').addEventListener('click', () => {
            zoom = 1;
            offX = 0;
            offY = 0;
            draw();
          });

          function closeCrop(res) {
            overlay.remove();
            state.cropperEl = null;
            resolve(res);
          }

          overlay.querySelectorAll('[data-crop-cancel]').forEach((btn) => {
            btn.addEventListener('click', () => closeCrop(null));
          });
          overlay.querySelector('[data-crop-apply]').addEventListener('click', () => {
            const out = document.createElement('canvas');
            out.width = 750;
            out.height = 1000;
            const octx = out.getContext('2d');
            const scaleOut = 750 / cw;
            const drawW = img.naturalWidth * baseScale * zoom * scaleOut;
            const drawH = img.naturalHeight * baseScale * zoom * scaleOut;
            const x = (750 - drawW) / 2 + offX * scaleOut;
            const y = (1000 - drawH) / 2 + offY * scaleOut;
            octx.fillStyle = '#ffffff';
            octx.fillRect(0, 0, 750, 1000);
            octx.drawImage(img, x, y, drawW, drawH);
            out.toBlob(
              (blob) => closeCrop(blob),
              'image/jpeg',
              0.86,
            );
          });
        })
        .catch(reject);
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Main Render: Stats + Floorplan + Event Info Grid
  // ─────────────────────────────────────────────────────────────────────────

  function renderMain() {
    const data = state.layout;
    if (!data) return;
    const stats = computeStats(data.tables);
    const totalStalls = data.stalls.length;
    const regStalls = data.stalls.filter((s) => s.registered).length;
    const freeStalls = totalStalls - regStalls;
    const leftStalls = data.stalls.filter((s) => s.side === 'left');
    const rightStalls = data.stalls.filter((s) => s.side === 'right');
    const myMatch = findInvitedGuestSeat();
    const zoom = ZOOM_STEPS[state.zoomIdx] || 1;

    const mySeatBanner = myMatch
      ? `<div class="seating-my-seat">
          <span>Quý vị <strong>${esc(myMatch.seat.name)}</strong> đã xác nhận chỗ ngồi tại <strong>Bàn ${pad2(myMatch.table.no)} · Ghế ${myMatch.seat.no}</strong></span>
          <button type="button" class="seating-my-seat-btn" data-open-seat="${esc(myMatch.seat.id)}">Xem vị trí của tôi</button>
        </div>`
      : '';

    const demoNotice = state.usingSeedFallback
      ? `<div class="st-demo-banner">
          <strong>Chế độ xem trước dữ liệu mẫu:</strong> Đang hiển thị toàn bộ ${stats.taken} khách &amp; ${regStalls} gian hàng từ dữ liệu đồng bộ. Để lưu đăng ký trực tiếp lên Supabase, vui lòng chạy <code>sql/setup_seating_supabase.sql</code> một lần trong Supabase SQL Editor.
        </div>`
      : '';

    const tablesHtml = data.tables
      .map((table) => {
        const isFull =
          table.seats.length > 0 && table.seats.every((s) => s.registered);
        const dimTable =
          (state.viewFilter === 'free-seats' && isFull) ||
          state.viewFilter === 'free-stalls';
        const seatsHtml = table.seats
          .map((seat, i) => {
            const angle = ((360 / table.seats.length) * i - 90) * (Math.PI / 180);
            const r = 36.5;
            const x = (50 + r * Math.cos(angle)).toFixed(2) + '%';
            const y = (50 + r * Math.sin(angle)).toFixed(2) + '%';
            const isMine = myMatch && myMatch.seat.id === seat.id;
            const cls = [
              'st-mini-seat',
              seat.registered ? 'is-taken' : '',
              isMine ? 'is-mine' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const tip = seat.registered
              ? `Bàn ${pad2(table.no)} · Ghế ${seat.no}: ${seat.name}`
              : `Bàn ${pad2(table.no)} · Ghế ${seat.no} (Trống — chạm để đăng ký)`;
            return `<button type="button" class="${cls}" style="--x:${x};--y:${y}" data-open-seat="${esc(seat.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${seat.no}</button>`;
          })
          .join('');
        return `
          <div class="st-mini${isFull ? ' is-full' : ''}${dimTable ? ' is-dim' : ''}">
            <button type="button" class="st-mini-center" style="--rim:${rimGradient(table.seats)}" data-open-table="${table.no}" title="Xem sơ đồ Bàn ${pad2(table.no)}" aria-label="Xem sơ đồ Bàn ${pad2(table.no)}">
              <span class="st-mini-core">${pad2(table.no)}</span>
            </button>
            ${seatsHtml}
          </div>
        `;
      })
      .join('');

    const stallColumnHtml = (list) =>
      list
        .map((st) => {
          const tip = st.registered
            ? `Gian ${st.code}: ${st.company}`
            : `Gian ${st.code} (Trống — chạm để đăng ký)`;
          const dim =
            state.viewFilter === 'free-seats' ||
            (state.viewFilter === 'free-stalls' && st.registered);
          const hl = state.viewFilter === 'free-stalls' && !st.registered;
          return `<button type="button" class="st-stall-btn${st.registered ? ' is-taken' : ''}${dim ? ' is-dim' : ''}${hl ? ' is-highlight' : ''}" data-open-stall="${esc(st.id)}" title="${esc(tip)}" aria-label="${esc(tip)}">${esc(st.code)}</button>`;
        })
        .join('');

    root.innerHTML = `
      <div class="seating-shell">
        <header class="seating-head">
          <p class="section-eyebrow">Đại hội ACTA 2026 · Đăng ký chỗ ngồi &amp; Gian hàng</p>
          <h2 id="seating-title" class="section-title-script">Sơ đồ Đại tiệc</h2>
          <p class="seating-head-sub">
            Chạm vào một bàn để xem 10 vị trí, chạm vào ghế để xem hoặc đăng ký chỗ ngồi, chạm vào gian hàng hai cánh để đăng ký trưng bày doanh nghiệp.
          </p>
          ${mySeatBanner}
        </header>

        <div class="st-stats-bar" aria-label="Thống kê chỗ ngồi và gian hàng">
          <div class="st-stat-card">
            <div class="st-stat-val">${stats.taken}<span>/${stats.totalSeats}</span></div>
            <div class="st-stat-lbl">Khách đã đăng ký</div>
          </div>
          <div class="st-stat-card">
            <div class="st-stat-val">${stats.free}</div>
            <div class="st-stat-lbl">Chỗ còn trống</div>
          </div>
          <div class="st-stat-card">
            <div class="st-stat-val">${stats.fullTables}<span>/${stats.totalTables}</span></div>
            <div class="st-stat-lbl">Bàn đã đầy</div>
          </div>
          <div class="st-stat-card">
            <div class="st-stat-val">${regStalls}<span>/${totalStalls}</span></div>
            <div class="st-stat-lbl">Gian hàng đã đăng ký</div>
          </div>
        </div>

        <div class="st-panel">
          <div class="st-panel-head">
            <h3 class="st-panel-title">Sơ đồ chỗ ngồi</h3>
            <p class="st-panel-sub">Chạm vào một bàn để xem 10 vị trí · chạm vào ghế để xem hoặc đăng ký · chạm vào gian hàng hai cánh để đăng ký</p>
          </div>

          ${demoNotice}

          <div class="st-controls-row">
            <div class="st-search-wrap">
              <svg class="st-search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input id="st-guest-search" type="search" class="st-search-input" placeholder="Tìm tên, mã ACTA, công ty, tỉnh…" autocomplete="off" />
              <button type="button" id="st-search-clear" class="st-search-clear" hidden aria-label="Xoá tìm kiếm">×</button>
              <div id="st-search-results" class="st-search-results" hidden></div>
            </div>
            <div class="st-filter-pills" role="group" aria-label="Lọc nhanh sơ đồ">
              <button type="button" class="st-filter-pill${state.viewFilter === 'all' ? ' is-active' : ''}" data-view-filter="all">Tất cả</button>
              <button type="button" class="st-filter-pill${state.viewFilter === 'free-seats' ? ' is-active' : ''}" data-view-filter="free-seats">Bàn còn chỗ (${stats.free})</button>
              <button type="button" class="st-filter-pill${state.viewFilter === 'free-stalls' ? ' is-active' : ''}" data-view-filter="free-stalls">Gian trống (${freeStalls})</button>
            </div>
          </div>

          <div class="st-legend">
            <span class="st-legend-item"><span class="st-dot st-dot-empty"></span>Ghế trống</span>
            <span class="st-legend-item"><span class="st-dot st-dot-taken"></span>Ghế đã đăng ký</span>
            <span class="st-legend-item"><span class="st-dot st-dot-full"></span>Vòng vàng = bàn đã đầy</span>
            <span class="st-legend-item"><span class="st-dot st-dot-stall-empty"></span>Gian hàng trống</span>
            <span class="st-legend-item"><span class="st-dot st-dot-stall-taken"></span>Gian đã đăng ký</span>
          </div>

          <div class="st-plan-bar">
            <span class="st-plan-hint">↔ Kéo ngang để xem hết sơ đồ · 5 bàn mỗi hàng</span>
            <div class="st-zoombar" aria-label="Thu phóng sơ đồ">
              <button type="button" class="st-zoom-btn" data-zoom="-1" ${state.zoomIdx === 0 ? 'disabled' : ''} aria-label="Thu nhỏ">−</button>
              <span class="st-zoom-pct">${Math.round(zoom * 100)}%</span>
              <button type="button" class="st-zoom-btn" data-zoom="1" ${state.zoomIdx === ZOOM_STEPS.length - 1 ? 'disabled' : ''} aria-label="Phóng to">+</button>
            </div>
          </div>

          <div class="st-plan-scroll">
            <div class="st-venue" style="--plan-zoom:${zoom}">
              <div class="st-side-col" aria-label="Gian hàng cánh trái A01 đến A20">
                ${stallColumnHtml(leftStalls)}
              </div>
              <div class="st-venue-center">
                <div class="st-led-strip">
                  <div class="st-led-box">
                    <div class="st-led-title">LED CÁNH</div>
                    <div class="st-led-dim">4m × 3m</div>
                  </div>
                  <div class="st-led-box is-main">
                    <div class="st-led-title">LED CHÍNH</div>
                    <div class="st-led-dim">10m × 3m</div>
                  </div>
                  <div class="st-led-box">
                    <div class="st-led-title">LED CÁNH</div>
                    <div class="st-led-dim">4m × 3m</div>
                  </div>
                </div>
                <div class="st-stage">
                  <div class="st-stage-vi">SÂN KHẤU</div>
                  <div class="st-stage-en">STAGE</div>
                </div>
                <div class="st-tables-grid">
                  ${tablesHtml}
                </div>
              </div>
              <div class="st-side-col" aria-label="Gian hàng cánh phải B01 đến B20">
                ${stallColumnHtml(rightStalls)}
              </div>
            </div>
          </div>

          <p class="st-venue-note">
            Số ở giữa là số bàn · số quanh bàn là số ghế (bấm vào ghế để xem hoặc đăng ký) · hai cánh là khu gian hàng doanh nghiệp (bấm vào gian để xem hoặc đăng ký)
          </p>
        </div>

        <div class="st-panel">
          <h3 class="st-panel-title" style="font-size:24px;margin-bottom:4px">Thông tin đại hội</h3>
          <div class="st-info-grid">
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                <span>05/12/2026</span>
              </div>
              <div class="st-info-sub">Thứ Bảy</div>
            </div>
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                <span>15:00 – 21:00</span>
              </div>
              <div class="st-info-sub">Thời gian tổ chức</div>
            </div>
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>Luxury Palace</span>
              </div>
              <div class="st-info-sub">171 Đ. Nguyễn Thái Sơn, Hạnh Thông, TP. Hồ Chí Minh</div>
            </div>
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                <span>${stats.totalTables} bàn · 10 khách/bàn</span>
              </div>
              <div class="st-info-sub">Tổng ${stats.totalSeats} chỗ ngồi</div>
            </div>
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/></svg>
                <span>${totalStalls} gian hàng</span>
              </div>
              <div class="st-info-sub">${freeStalls} gian còn trống</div>
            </div>
            <div class="st-info-card">
              <div class="st-info-top">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                <span>Chỗ đã xác nhận</span>
              </div>
              <div class="st-info-sub">Không thể tự thay đổi</div>
            </div>
          </div>
        </div>

        <div class="st-rsvp-alt">
          <span>Quý vị chưa thể tham dự hoặc có ghi chú riêng cho Ban tổ chức?</span>
          <div class="st-rsvp-alt-actions">
            <button type="button" class="st-ghost-btn" data-open-rsvp>Gửi phản hồi / Ghi chú cho BTC</button>
            <a href="/tao-thu/#seating" class="st-ghost-btn">Quản trị</a>
          </div>
        </div>
      </div>
    `;

    bindMainEvents();
  }

  function bindMainEvents() {
    const searchInput = root.querySelector('#st-guest-search');
    const searchClear = root.querySelector('#st-search-clear');
    const searchResults = root.querySelector('#st-search-results');

    function renderSearch(q) {
      const qn = norm(q);
      if (searchClear) searchClear.hidden = !q;
      if (qn.length < 2) {
        searchResults.hidden = true;
        searchResults.innerHTML = '';
        return;
      }
      const hits = [];
      for (const t of state.layout.tables) {
        for (const s of t.seats) {
          if (!s.registered) continue;
          const hay = norm(
            [s.name, s.company, s.jobTitle, s.actaCode, s.province].join(' '),
          );
          if (hay.includes(qn)) {
            hits.push({
              type: 'seat',
              id: s.id,
              title: s.name,
              meta: [s.jobTitle, s.company, s.actaCode, s.province]
                .filter(Boolean)
                .join(' · '),
              badge: `Bàn ${pad2(t.no)} · Ghế ${s.no}`,
            });
          }
        }
      }
      for (const st of state.layout.stalls) {
        if (!st.registered) continue;
        const hay = norm([st.code, st.company, st.contactName].join(' '));
        if (hay.includes(qn)) {
          hits.push({
            type: 'stall',
            id: st.id,
            title: st.company,
            meta: st.contactName ? 'Đại diện: ' + st.contactName : 'Gian hàng doanh nghiệp',
            badge: `Gian ${st.code}`,
          });
        }
      }

      if (!hits.length) {
        searchResults.innerHTML =
          '<div class="st-sr-empty">Không tìm thấy khách mời hoặc gian hàng phù hợp.</div>';
      } else {
        searchResults.innerHTML = hits
          .slice(0, 10)
          .map(
            (h) => `
          <button type="button" class="st-sr-item" data-hit-type="${h.type}" data-hit-id="${esc(h.id)}">
            <div class="st-sr-main">
              <div class="st-sr-name">${esc(h.title)}</div>
              ${h.meta ? `<div class="st-sr-meta">${esc(h.meta)}</div>` : ''}
            </div>
            <span class="st-sr-badge">${esc(h.badge)}</span>
          </button>
        `,
          )
          .join('');
      }
      searchResults.hidden = false;
    }

    searchInput?.addEventListener('input', (e) => renderSearch(e.target.value));
    searchClear?.addEventListener('click', () => {
      searchInput.value = '';
      renderSearch('');
      searchInput.focus();
    });
    searchResults?.addEventListener('click', (e) => {
      const btn = e.target.closest('.st-sr-item');
      if (!btn) return;
      searchResults.hidden = true;
      if (btn.dataset.hitType === 'seat') openSeatModal(btn.dataset.hitId);
      else openStallModal(btn.dataset.hitId);
    });
    document.addEventListener('click', (e) => {
      if (searchResults && !searchResults.hidden && !e.target.closest('.st-search-wrap')) {
        searchResults.hidden = true;
      }
    });

    root.querySelectorAll('[data-view-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewFilter = btn.dataset.viewFilter;
        renderMain();
      });
    });

    root.querySelectorAll('[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const delta = Number(btn.dataset.zoom);
        state.zoomIdx = Math.max(
          0,
          Math.min(ZOOM_STEPS.length - 1, state.zoomIdx + delta),
        );
        renderMain();
      });
    });

    root.querySelectorAll('[data-open-table]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openTableModal(Number(btn.dataset.openTable));
      });
    });
    root.querySelectorAll('[data-open-seat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openSeatModal(btn.dataset.openSeat);
      });
    });
    root.querySelectorAll('[data-open-stall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openStallModal(btn.dataset.openStall);
      });
    });
    root.querySelector('[data-open-rsvp]')?.addEventListener('click', openRsvpNoteModal);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Modal Infrastructure
  // ─────────────────────────────────────────────────────────────────────────

  function closeModal() {
    if (state.modalEl) {
      state.modalEl.remove();
      state.modalEl = null;
    }
  }

  function showSheet(html) {
    closeModal();
    const overlay = document.createElement('div');
    overlay.className = 'st-overlay';
    overlay.innerHTML = `<div class="st-sheet" role="dialog" aria-modal="true">${html}</div>`;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('[data-close-modal]')) {
        closeModal();
      }
    });
    document.body.appendChild(overlay);
    state.modalEl = overlay;
    return overlay;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.lightboxEl) closeLightbox();
      else if (state.cropperEl) {
        state.cropperEl.remove();
        state.cropperEl = null;
      } else if (state.modalEl) closeModal();
    } else if (state.lightboxEl) {
      if (e.key === 'ArrowLeft') stepLightbox(-1);
      if (e.key === 'ArrowRight') stepLightbox(1);
    }
  });

  // ─────────────────────────────────────────────────────────────────────────
  // Table Detail Modal
  // ─────────────────────────────────────────────────────────────────────────

  function openTableModal(tableNo, highlightSeatId = '') {
    const table = state.layout?.tables.find((t) => t.no === tableNo);
    if (!table) return;
    const taken = table.seats.filter((s) => s.registered);

    const seatsHtml = table.seats
      .map((seat, i) => {
        const angle = ((360 / table.seats.length) * i - 90) * (Math.PI / 180);
        const r = 39.5;
        const x = (50 + r * Math.cos(angle)).toFixed(2) + '%';
        const y = (50 + r * Math.sin(angle)).toFixed(2) + '%';
        const bx = (50 - Math.cos(angle) * 58).toFixed(1) + '%';
        const by = (50 - Math.sin(angle) * 58).toFixed(1) + '%';
        const active = highlightSeatId === seat.id;
        const cls = [
          'st-round-seat',
          seat.registered ? 'is-taken' : '',
          active ? 'is-active' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const url = seat.registered ? photoUrl(seat.photoKey) : '';
        const inner = seat.registered
          ? `<span class="st-seat-ava-wrap">${
              url
                ? `<img src="${esc(url)}" alt="${esc(seat.name)}" loading="lazy" onerror="this.remove()" />`
                : esc(initials(seat.name))
            }</span>`
          : '';
        return `
          <button type="button" class="${cls}" style="--x:${x};--y:${y}" data-seat-pick="${esc(seat.id)}" aria-label="Ghế ${seat.no}">
            ${inner}
            <span class="st-seat-no-badge" style="--bx:${bx};--by:${by}">${seat.no}</span>
          </button>
        `;
      })
      .join('');

    const listHtml = taken.length
      ? taken
          .map((s) => {
            const url = photoUrl(s.photoKey);
            const sub = [s.jobTitle, s.company, s.province].filter(Boolean).join(' · ');
            return `
              <button type="button" class="st-taken-item" data-seat-pick="${esc(s.id)}">
                <div class="st-taken-thumb">
                  ${
                    url
                      ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()" />`
                      : esc(initials(s.name))
                  }
                </div>
                <div class="st-taken-info">
                  <div class="st-taken-name">${esc(s.name)}</div>
                  ${sub ? `<div class="st-taken-sub">${esc(sub)}</div>` : ''}
                </div>
                <div class="st-taken-pills">
                  ${s.actaCode ? `<span class="st-pill st-pill-code">${esc(s.actaCode)}</span>` : ''}
                  <span class="st-pill">Ghế ${s.no}</span>
                </div>
              </button>
            `;
          })
          .join('')
      : '<p class="st-sr-empty" style="padding:12px 0">Chưa có khách đăng ký tại bàn này. Chạm vào bất kỳ số ghế nào phía trên để đăng ký.</p>';

    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Sơ đồ chỗ ngồi</div>
          <h3 class="st-sheet-title">Bàn ${pad2(table.no)}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <p class="st-table-sub">${taken.length}/${table.seats.length} chỗ đã đăng ký · chạm vào ảnh hoặc số ghế để xem hoặc đăng ký</p>
        <div class="st-round">
          <div class="st-round-rim" style="--rim:${rimGradient(table.seats, highlightSeatId)}">
            <div class="st-round-core">
              <div class="st-round-no">${pad2(table.no)}</div>
              <div class="st-round-lbl">BÀN</div>
            </div>
          </div>
          ${seatsHtml}
        </div>
        <div class="st-round-legend">
          <span class="st-legend-item"><span class="st-dot st-dot-empty"></span>Trống</span>
          <span class="st-legend-item"><span class="st-dot st-dot-taken"></span>Đã đăng ký</span>
          ${highlightSeatId ? '<span class="st-legend-item"><span class="st-dot" style="background:#7f1028"></span>Vị trí đang chọn</span>' : ''}
        </div>
        <div class="st-taken-head">
          <span>Khách đã đăng ký</span>
          <span>${taken.length}/${table.seats.length}</span>
        </div>
        <div class="st-taken-list">${listHtml}</div>
      </div>
    `);

    overlay.querySelectorAll('[data-seat-pick]').forEach((btn) => {
      btn.addEventListener('click', () => openSeatModal(btn.dataset.seatPick));
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Seat Detail (Occupied) & Seat Registration (Empty)
  // ─────────────────────────────────────────────────────────────────────────

  function openSeatModal(seatId) {
    const found = findSeat(seatId);
    if (!found) return;
    const { table, seat } = found;
    if (seat.registered) {
      openOccupiedSeatModal(table, seat);
    } else {
      openRegisterSeatModal(table, seat);
    }
  }

  function openOccupiedSeatModal(table, seat) {
    const url = photoUrl(seat.photoKey);
    const overlay = showSheet(`
      <div class="st-sheet-head">
        <button type="button" class="st-icon-btn" data-back-table="${table.no}" aria-label="Về sơ đồ Bàn ${pad2(table.no)}">←</button>
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Chi tiết chỗ ngồi</div>
          <h3 class="st-sheet-title">Bàn ${pad2(table.no)} · Ghế ${seat.no}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <div class="st-guest-card">
          <div class="st-guest-avatar">
            ${url ? `<div class="st-guest-avatar-bg" style="background-image:url('${esc(url)}')"></div>` : ''}
            ${
              url
                ? `<img src="${esc(url)}" alt="${esc(seat.name)}" onerror="this.style.display='none';this.nextElementSibling.hidden=false" /><span class="st-avatar-initials" hidden>${esc(initials(seat.name))}</span>`
                : `<span class="st-avatar-initials">${esc(initials(seat.name))}</span>`
            }
          </div>
          <h4 class="st-guest-name">${esc(seat.name)}</h4>
          ${seat.company ? `<p class="st-guest-line"><strong>${esc(seat.company)}</strong></p>` : ''}
          ${seat.jobTitle ? `<p class="st-guest-line">${esc(seat.jobTitle)}</p>` : ''}
          <div class="st-guest-pills">
            <span class="st-pill">Bàn ${pad2(table.no)} · Ghế ${seat.no}</span>
            <span class="st-pill st-pill-ok">✓ Đã đăng ký</span>
          </div>
          ${
            seat.actaCode
              ? `<div class="st-guest-pills"><span class="st-pill st-pill-code">Mã số ACTA: <strong>${esc(seat.actaCode)}</strong></span></div>`
              : ''
          }
          ${
            seat.province
              ? `<p class="st-guest-line">Đăng ký đến từ: <strong>${esc(seat.province)}</strong></p>`
              : ''
          }
          <p class="st-guest-privacy">Thông tin liên hệ của khách được bảo mật.</p>
          <div class="st-guest-lock">
            Chỗ ngồi đã được xác nhận. Cần thay đổi, vui lòng liên hệ Ban tổ chức.
          </div>
        </div>
      </div>
    `);

    overlay.querySelector('[data-back-table]')?.addEventListener('click', () => {
      openTableModal(table.no, seat.id);
    });
  }

  function openRegisterSeatModal(table, seat) {
    state.activePhotoKey = '';
    state.activePhotoPreviewUrl = '';
    const prefillName = state.guestContext.slug ? state.guestContext.name : '';
    const prefillCodeDigits = (state.guestContext.code || '').replace(/^VN-/i, '').replace(/\D/g, '');
    const provinceOpts = (state.layout.provinces || [])
      .map((p) => `<option value="${esc(p)}">${esc(p)}</option>`)
      .join('');

    const overlay = showSheet(`
      <div class="st-sheet-head">
        <button type="button" class="st-icon-btn" data-back-table="${table.no}" aria-label="Về sơ đồ Bàn ${pad2(table.no)}">←</button>
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Chi tiết chỗ ngồi</div>
          <h3 class="st-sheet-title">Bàn ${pad2(table.no)} · Ghế ${seat.no}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <form class="st-form" data-seat-form novalidate>
          <div><span class="st-pill">Bàn ${pad2(table.no)} · Ghế ${seat.no}</span></div>
          <p class="st-form-intro">Điền thông tin để xác nhận chỗ. Trường có dấu <strong style="color:#b3452f">*</strong> là bắt buộc.</p>

          <div class="st-field">
            <label class="st-label" for="sf-name">Họ và tên <span class="req">*</span></label>
            <input id="sf-name" name="name" type="text" class="st-input" maxlength="120" required placeholder="Nguyễn Văn A" value="${esc(prefillName)}" />
          </div>

          <div class="st-field">
            <label class="st-label" for="sf-job">Chức vụ / danh hiệu / danh xưng</label>
            <input id="sf-job" name="jobTitle" type="text" class="st-input" maxlength="80" placeholder="Giám đốc, Trưởng phòng…" />
            <p class="st-hint">Không bắt buộc.</p>
          </div>

          <div class="st-field">
            <label class="st-label" for="sf-code">Mã số ACTA của bạn</label>
            <div class="st-code-field">
              <span class="st-code-prefix">VN-</span>
              <input id="sf-code" name="actaCode" type="text" inputmode="numeric" maxlength="10" placeholder="XXXXX" value="${esc(prefillCodeDigits)}" />
            </div>
            <p class="st-hint">Chỉ nhập phần số — VN- đã có sẵn. Không bắt buộc.</p>
          </div>

          <div class="st-field">
            <label class="st-label" for="sf-province">Chỗ đăng ký đến từ</label>
            <select id="sf-province" name="province" class="st-select">
              <option value="">— Chọn tỉnh / thành —</option>
              ${provinceOpts}
            </select>
            <p class="st-hint">Chọn trong 34 tỉnh / thành hiện hành. Không bắt buộc.</p>
          </div>

          <div class="st-field">
            <label class="st-label" for="sf-company">Doanh nghiệp (nếu có)</label>
            <input id="sf-company" name="company" type="text" class="st-input" maxlength="160" placeholder="Công ty TNHH …" />
          </div>

          <div class="st-field">
            <label class="st-label" for="sf-desc">Giới thiệu</label>
            <textarea id="sf-desc" name="companyDesc" class="st-textarea" maxlength="500" rows="3" placeholder="Vài dòng giới thiệu về bạn hoặc doanh nghiệp…"></textarea>
            <p class="st-hint">Không bắt buộc · tối đa 500 ký tự.</p>
          </div>

          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label" for="sf-phone">Số điện thoại</label>
              <input id="sf-phone" name="phone" type="tel" class="st-input" maxlength="30" placeholder="09xx xxx xxx" />
            </div>
            <div class="st-field">
              <label class="st-label" for="sf-email">Email</label>
              <input id="sf-email" name="email" type="email" class="st-input" maxlength="160" placeholder="email@domain.com" />
            </div>
          </div>

          <div class="st-field">
            <label class="st-label">Tải ảnh đại diện <span class="req">*</span></label>
            <div class="st-upload-box">
              <label class="st-upload-btn">
                <span>Chọn ảnh đại diện (3:4)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden data-seat-photo-input />
              </label>
              <span class="st-hint" data-seat-photo-status>JPG/PNG/WebP · tối đa 10MB · tự căn tỉ lệ 3:4</span>
              <div class="st-upload-preview" data-seat-photo-preview hidden></div>
            </div>
          </div>

          <label class="st-check">
            <input type="checkbox" name="confirm" required />
            <span>Tôi xác nhận thông tin trên là chính xác và hiểu rằng chỗ đã đăng ký sẽ không thể tự thay đổi.</span>
          </label>

          <p class="st-err" data-seat-err hidden></p>
          <button type="submit" class="st-submit-btn" data-seat-submit>Xác nhận đăng ký chỗ</button>
        </form>
      </div>
    `);

    overlay.querySelector('[data-back-table]')?.addEventListener('click', () => {
      openTableModal(table.no);
    });

    const form = overlay.querySelector('[data-seat-form]');
    const codeInput = form.querySelector('#sf-code');
    const photoInput = form.querySelector('[data-seat-photo-input]');
    const photoStatus = form.querySelector('[data-seat-photo-status]');
    const photoPreview = form.querySelector('[data-seat-photo-preview]');
    const errEl = form.querySelector('[data-seat-err]');
    const submitBtn = form.querySelector('[data-seat-submit]');

    function showErr(msg) {
      errEl.textContent = msg;
      errEl.hidden = !msg;
    }

    codeInput.addEventListener('input', () => {
      codeInput.value = codeInput.value.replace(/\D/g, '');
    });

    photoInput.addEventListener('change', async () => {
      const file = photoInput.files && photoInput.files[0];
      photoInput.value = '';
      if (!file) return;
      showErr('');
      if (!ALLOWED_MIMES.has(file.type)) {
        showErr('Vui lòng chọn ảnh định dạng JPG, PNG, WebP hoặc GIF.');
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        showErr('Ảnh vượt quá 10MB. Vui lòng chọn ảnh nhỏ hơn.');
        return;
      }
      try {
        const blob = await openPortraitCropper(file);
        if (!blob) return;
        photoStatus.textContent = 'Đang tải ảnh lên…';
        submitBtn.disabled = true;
        const uploaded = await uploadImageBlob(blob, 'seats');
        state.activePhotoKey = uploaded.key;
        state.activePhotoPreviewUrl = uploaded.previewUrl;
        photoPreview.innerHTML = `<img src="${esc(uploaded.previewUrl)}" alt="Ảnh đại diện" />`;
        photoPreview.hidden = false;
        photoStatus.textContent = 'Đã tải ảnh đại diện thành công.';
      } catch (err) {
        showErr(err.message || 'Không tải được ảnh đại diện.');
        photoStatus.textContent = 'Chưa tải được ảnh.';
      } finally {
        submitBtn.disabled = false;
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showErr('');
      const name = form.name.value.trim();
      const jobTitle = form.jobTitle.value.trim();
      const digits = form.actaCode.value.replace(/\D/g, '');
      const actaCode = digits ? 'VN-' + digits : '';
      const province = form.province.value.trim();
      const company = form.company.value.trim();
      const companyDesc = form.companyDesc.value.trim();
      const phone = form.phone.value.trim();
      const email = form.email.value.trim();
      const confirmed = form.confirm.checked;

      if (name.length < 2) {
        showErr('Vui lòng nhập Họ và tên (tối thiểu 2 ký tự).');
        form.name.focus();
        return;
      }
      if (!state.activePhotoKey) {
        showErr('Vui lòng tải ảnh đại diện trước khi xác nhận chỗ ngồi.');
        return;
      }
      if (!confirmed) {
        showErr('Vui lòng tick xác nhận thông tin trước khi gửi.');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang xác nhận…';
      try {
        if (state.usingSeedFallback) {
          seat.registered = true;
          seat.name = name;
          seat.jobTitle = jobTitle;
          seat.actaCode = actaCode;
          seat.province = province;
          seat.company = company;
          seat.photoKey = state.activePhotoKey;
          renderMain();
        } else {
          await sbRpc('register_event_seat', {
            p_seat_id: seat.id,
            p_name: name,
            p_company: company,
            p_job_title: jobTitle,
            p_company_desc: companyDesc,
            p_phone: phone,
            p_email: email,
            p_acta_code: actaCode,
            p_province: province,
            p_photo_key: state.activePhotoKey,
            p_invitation_slug: state.guestContext.slug || null,
          });
          await loadLayout();
        }
        showSuccessModal(
          `Đăng ký Bàn ${pad2(table.no)} · Ghế ${seat.no} thành công!`,
          `Chào mừng ${name} đến với Đại hội ACTA 2026 · Đại tiệc 7 năm (05/12/2026 tại Luxury Palace). Vị trí của bạn đã được ghi nhận trên sơ đồ.`,
        );
      } catch (err) {
        showErr(err.message || 'Không thể đăng ký ghế lúc này. Vui lòng thử lại.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Xác nhận đăng ký chỗ';
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Stall Detail (Occupied) & Stall Registration (Empty) + Lightbox
  // ─────────────────────────────────────────────────────────────────────────

  function openStallModal(stallId) {
    const stall = findStall(stallId);
    if (!stall) return;
    if (stall.registered) openOccupiedStallModal(stall);
    else openRegisterStallModal(stall);
  }

  function openOccupiedStallModal(stall) {
    const sideLabel = stall.side === 'left' ? 'Cánh trái' : 'Cánh phải';
    const siteHref = normalizeWebsite(stall.website);
    const siteDisplay = stall.website.replace(/^https?:\/\//i, '');
    const imgs = stall.images || [];
    const galleryHtml = imgs.length
      ? `
        <div class="st-gallery-title">Ảnh sản phẩm (${imgs.length})</div>
        <div class="st-gallery-grid">
          ${imgs
            .map(
              (im, idx) => `
            <button type="button" class="st-gallery-btn" data-lb-idx="${idx}" aria-label="Xem ảnh sản phẩm ${idx + 1}">
              <img src="${esc(photoUrl(im.key))}" alt="" loading="lazy" />
            </button>
          `,
            )
            .join('')}
        </div>
      `
      : '';

    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Gian hàng doanh nghiệp</div>
          <h3 class="st-sheet-title">Gian ${esc(stall.code)} · ${sideLabel}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <div class="st-stall-card">
          <div class="st-stall-badge">
            <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/></svg>
          </div>
          <h4 class="st-guest-name">${esc(stall.company)}</h4>
          ${stall.contactName ? `<p class="st-guest-line">Người đại diện: <strong>${esc(stall.contactName)}</strong></p>` : ''}
          <div class="st-guest-pills">
            <span class="st-pill">Gian ${esc(stall.code)}</span>
            <span class="st-pill st-pill-ok">✓ Đã đăng ký</span>
          </div>
          ${stall.description ? `<div class="st-stall-desc">${esc(stall.description)}</div>` : ''}
          ${
            siteHref
              ? `<a href="${esc(siteHref)}" target="_blank" rel="noopener noreferrer" class="st-stall-site">🌐 ${esc(siteDisplay)}</a>`
              : ''
          }
          ${galleryHtml}
        </div>
      </div>
    `);

    overlay.querySelectorAll('[data-lb-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openLightbox(
          imgs.map((im) => photoUrl(im.key)),
          Number(btn.dataset.lbIdx),
        );
      });
    });
  }

  function openRegisterStallModal(stall) {
    state.activeStallImages = [];
    const sideLabel = stall.side === 'left' ? 'Cánh trái' : 'Cánh phải';
    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Gian hàng doanh nghiệp</div>
          <h3 class="st-sheet-title">Gian ${esc(stall.code)} · ${sideLabel}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <form class="st-form" data-stall-form novalidate>
          <div><span class="st-pill">Gian ${esc(stall.code)} · ${sideLabel}</span></div>
          <p class="st-form-intro">Đăng ký gian hàng trưng bày doanh nghiệp. Trường có dấu <strong style="color:#b3452f">*</strong> là bắt buộc.</p>

          <div class="st-field">
            <label class="st-label" for="stf-company">Tên doanh nghiệp <span class="req">*</span></label>
            <input id="stf-company" name="company" type="text" class="st-input" maxlength="160" required placeholder="Công ty TNHH …" />
          </div>

          <div class="st-field">
            <label class="st-label" for="stf-contact">Người đại diện</label>
            <input id="stf-contact" name="contactName" type="text" class="st-input" maxlength="120" placeholder="Họ và tên người đại diện" value="${esc(state.guestContext.slug ? state.guestContext.name : '')}" />
          </div>

          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label" for="stf-phone">Số điện thoại</label>
              <input id="stf-phone" name="phone" type="tel" class="st-input" maxlength="30" placeholder="09xx xxx xxx" />
            </div>
            <div class="st-field">
              <label class="st-label" for="stf-email">Email</label>
              <input id="stf-email" name="email" type="email" class="st-input" maxlength="160" placeholder="email@domain.com" />
            </div>
          </div>

          <div class="st-field">
            <label class="st-label" for="stf-web">Website</label>
            <input id="stf-web" name="website" type="text" inputmode="url" class="st-input" maxlength="200" placeholder="acta.vn" />
          </div>

          <div class="st-field">
            <label class="st-label" for="stf-desc">Giới thiệu sản phẩm / doanh nghiệp</label>
            <textarea id="stf-desc" name="description" class="st-textarea" maxlength="500" rows="3" placeholder="Mô tả sản phẩm, dịch vụ nổi bật…"></textarea>
          </div>

          <div class="st-field">
            <label class="st-label">Tải ảnh sản phẩm <span class="req">*</span></label>
            <div class="st-upload-box">
              <label class="st-upload-btn">
                <span>Chọn ảnh sản phẩm (1–8 ảnh)</span>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden data-stall-photo-input />
              </label>
              <span class="st-hint" data-stall-photo-status>Tối thiểu 1 ảnh, tối đa 8 ảnh · mỗi ảnh ≤ 10MB</span>
              <div class="st-stall-thumbs" data-stall-thumbs hidden></div>
            </div>
          </div>

          <label class="st-check">
            <input type="checkbox" name="confirm" required />
            <span>Tôi xác nhận thông tin trên là chính xác và hiểu rằng gian đã đăng ký sẽ không thể tự thay đổi.</span>
          </label>

          <p class="st-err" data-stall-err hidden></p>
          <button type="submit" class="st-submit-btn" data-stall-submit>Xác nhận đăng ký gian</button>
        </form>
      </div>
    `);

    const form = overlay.querySelector('[data-stall-form]');
    const photoInput = form.querySelector('[data-stall-photo-input]');
    const photoStatus = form.querySelector('[data-stall-photo-status]');
    const thumbsEl = form.querySelector('[data-stall-thumbs]');
    const errEl = form.querySelector('[data-stall-err]');
    const submitBtn = form.querySelector('[data-stall-submit]');

    function showErr(msg) {
      errEl.textContent = msg;
      errEl.hidden = !msg;
    }

    function renderThumbs() {
      if (!state.activeStallImages.length) {
        thumbsEl.hidden = true;
        thumbsEl.innerHTML = '';
        photoStatus.textContent = 'Tối thiểu 1 ảnh, tối đa 8 ảnh · mỗi ảnh ≤ 10MB';
        return;
      }
      thumbsEl.hidden = false;
      photoStatus.textContent = `Đã tải ${state.activeStallImages.length}/8 ảnh sản phẩm.`;
      thumbsEl.innerHTML = state.activeStallImages
        .map(
          (im, idx) => `
        <div class="st-stall-thumb">
          <img src="${esc(im.previewUrl)}" alt="" />
          <button type="button" class="st-thumb-del" data-del-img="${idx}" aria-label="Xoá ảnh">×</button>
        </div>
      `,
        )
        .join('');
      thumbsEl.querySelectorAll('[data-del-img]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.activeStallImages.splice(Number(btn.dataset.delImg), 1);
          renderThumbs();
        });
      });
    }

    photoInput.addEventListener('change', async () => {
      const files = Array.from(photoInput.files || []);
      photoInput.value = '';
      if (!files.length) return;
      showErr('');
      const remaining = 8 - state.activeStallImages.length;
      if (remaining <= 0) {
        showErr('Đã đạt tối đa 8 ảnh sản phẩm.');
        return;
      }
      const batch = files.slice(0, remaining);
      submitBtn.disabled = true;
      photoStatus.textContent = 'Đang nén và tải ảnh lên…';
      try {
        for (const f of batch) {
          if (!ALLOWED_MIMES.has(f.type)) {
            throw new Error('Chỉ hỗ trợ ảnh JPG, PNG, WebP hoặc GIF.');
          }
          if (f.size > MAX_FILE_BYTES) {
            throw new Error('Mỗi ảnh không được vượt quá 10MB.');
          }
          const blob = await compressStallImage(f, 1400);
          const uploaded = await uploadImageBlob(blob, 'stalls');
          state.activeStallImages.push(uploaded);
        }
        renderThumbs();
      } catch (err) {
        showErr(err.message || 'Tải ảnh thất bại.');
        renderThumbs();
      } finally {
        submitBtn.disabled = false;
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showErr('');
      const company = form.company.value.trim();
      const contactName = form.contactName.value.trim();
      const phone = form.phone.value.trim();
      const email = form.email.value.trim();
      const website = form.website.value.trim();
      const description = form.description.value.trim();
      if (company.length < 2) {
        showErr('Vui lòng nhập tên doanh nghiệp (tối thiểu 2 ký tự).');
        form.company.focus();
        return;
      }
      if (state.activeStallImages.length < 1) {
        showErr('Vui lòng tải ít nhất 1 ảnh sản phẩm.');
        return;
      }
      if (!form.confirm.checked) {
        showErr('Vui lòng tick xác nhận thông tin trước khi gửi.');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang xác nhận…';
      try {
        if (state.usingSeedFallback) {
          stall.registered = true;
          stall.company = company;
          stall.contactName = contactName;
          stall.website = website;
          stall.description = description;
          stall.images = state.activeStallImages.map((im) => ({
            id: randomId(),
            key: im.key,
          }));
          renderMain();
        } else {
          await sbRpc('register_event_stall', {
            p_stall_id: stall.id,
            p_company: company,
            p_contact_name: contactName,
            p_phone: phone,
            p_email: email,
            p_website: website,
            p_description: description,
            p_images: state.activeStallImages.map((im) => im.key),
          });
          await loadLayout();
        }
        showSuccessModal(
          `Đăng ký Gian ${stall.code} thành công!`,
          `Gian hàng của ${company} đã được ghi nhận tại khu trưng bày Đại hội ACTA 2026.`,
        );
      } catch (err) {
        showErr(err.message || 'Không thể đăng ký gian hàng lúc này.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Xác nhận đăng ký gian';
      }
    });
  }

  function showSuccessModal(title, message) {
    showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Xác nhận thành công</div>
          <h3 class="st-sheet-title">Hoàn tất đăng ký</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <div class="st-success">
          <div class="st-success-ico">✓</div>
          <h3>${esc(title)}</h3>
          <p>${esc(message)}</p>
          <button type="button" class="st-submit-btn" data-close-modal>Quay lại sơ đồ</button>
        </div>
      </div>
    `);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Optional RSVP / Decline Note Modal (for guests unable to attend)
  // ─────────────────────────────────────────────────────────────────────────

  function openRsvpNoteModal() {
    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Phản hồi thư mời</div>
          <h3 class="st-sheet-title">Gửi phản hồi cho BTC</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal aria-label="Đóng">×</button>
      </div>
      <div class="st-sheet-body">
        <form class="st-form" data-rsvp-modal-form novalidate>
          <div class="st-field">
            <label class="st-label" for="rm-name">Họ và tên khách mời</label>
            <input id="rm-name" name="name" type="text" class="st-input" value="${esc(state.guestContext.name)}" placeholder="Họ và tên" />
          </div>
          <div class="st-field">
            <label class="st-label">Trạng thái tham dự <span class="req">*</span></label>
            <label class="st-check"><input type="radio" name="attendance" value="attending" checked /><span>Tôi dự kiến tham dự</span></label>
            <label class="st-check"><input type="radio" name="attendance" value="declined" /><span>Tôi chưa thể tham dự</span></label>
          </div>
          <div class="st-field">
            <label class="st-label" for="rm-note">Ý kiến / Nhu cầu hỗ trợ dành cho BTC</label>
            <textarea id="rm-note" name="note" class="st-textarea" rows="3" placeholder="Ví dụ: cần hỗ trợ đón tiếp, đi cùng cộng sự…"></textarea>
          </div>
          <p class="st-err" data-rm-err hidden></p>
          <button type="submit" class="st-submit-btn" data-rm-submit>Gửi phản hồi</button>
        </form>
      </div>
    `);

    const form = overlay.querySelector('[data-rsvp-modal-form]');
    const errEl = form.querySelector('[data-rm-err]');
    const btn = form.querySelector('[data-rm-submit]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      const status = form.querySelector('input[name="attendance"]:checked')?.value;
      const note = form.note.value.trim() || null;
      if (!state.guestContext.slug) {
        showSuccessModal(
          'Bản xem thử',
          'Để gửi phản hồi trực tiếp gắn với thư mời riêng, vui lòng mở đường link thư mời cá nhân do Ban tổ chức gửi.',
        );
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Đang gửi…';
      try {
        await sbRpc('submit_invitation_rsvp', {
          p_slug: state.guestContext.slug,
          p_status: status,
          p_meal: null,
          p_dietary: null,
          p_note: note,
        });
        showSuccessModal(
          'Đã nhận phản hồi của Quý vị!',
          status === 'declined'
            ? 'Cảm ơn Quý vị đã phản hồi. Hẹn đồng hành cùng Quý vị ở những dịp sắp tới!'
            : 'Cảm ơn Quý vị đã xác nhận tham dự! Ban tổ chức rất hân hạnh đón tiếp.',
        );
      } catch (err) {
        errEl.textContent = 'Không gửi được phản hồi: ' + err.message;
        errEl.hidden = false;
        btn.disabled = false;
        btn.textContent = 'Gửi phản hồi';
      }
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Lightbox for Stall Gallery
  // ─────────────────────────────────────────────────────────────────────────

  function closeLightbox() {
    if (state.lightboxEl) {
      state.lightboxEl.remove();
      state.lightboxEl = null;
    }
  }

  function stepLightbox(delta) {
    if (!state.lbImages.length || !state.lightboxEl) return;
    state.lbIndex = (state.lbIndex + delta + state.lbImages.length) % state.lbImages.length;
    const img = state.lightboxEl.querySelector('img');
    const count = state.lightboxEl.querySelector('.st-lb-count');
    if (img) img.src = state.lbImages[state.lbIndex];
    if (count) count.textContent = `${state.lbIndex + 1} / ${state.lbImages.length}`;
  }

  function openLightbox(images, index) {
    closeLightbox();
    state.lbImages = images;
    state.lbIndex = index;
    const lb = document.createElement('div');
    lb.className = 'st-lightbox';
    lb.innerHTML = `
      <button type="button" class="st-lb-btn st-lb-close" data-lb-close aria-label="Đóng">×</button>
      ${images.length > 1 ? '<button type="button" class="st-lb-btn st-lb-prev" data-lb-prev aria-label="Ảnh trước">‹</button>' : ''}
      <img src="${esc(images[index])}" alt="" />
      ${images.length > 1 ? '<button type="button" class="st-lb-btn st-lb-next" data-lb-next aria-label="Ảnh sau">›</button>' : ''}
      <div class="st-lb-count">${index + 1} / ${images.length}</div>
    `;
    lb.addEventListener('click', (e) => {
      if (e.target === lb || e.target.closest('[data-lb-close]')) closeLightbox();
      else if (e.target.closest('[data-lb-prev]')) stepLightbox(-1);
      else if (e.target.closest('[data-lb-next]')) stepLightbox(1);
    });
    document.body.appendChild(lb);
    state.lightboxEl = lb;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Public Hook for gala-lite.js (guest recipient context)
  // ─────────────────────────────────────────────────────────────────────────

  window.ActaSeating = {
    setGuestContext(ctx) {
      state.guestContext = {
        name: ctx?.name || '',
        code: ctx?.code || '',
        slug: ctx?.slug || '',
      };
      if (state.layout) renderMain();
    },
    reload: loadLayout,
    photoUrl,
  };

  if (window.__ACTA_PENDING_GUEST__) {
    window.ActaSeating.setGuestContext(window.__ACTA_PENDING_GUEST__);
  }

  loadLayout();
})();
