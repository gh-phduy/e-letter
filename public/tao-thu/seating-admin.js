(() => {
  'use strict';

  const DAIHOI_PHOTO_BASE = 'https://daihoi.apps.actapilot.com/api/photo?key=';
  const ZOOM_STEPS = [1, 1.3, 1.65, 2.1];
  const cfg = window.ACTA_CONFIG || {};
  const sbUrl = (cfg.SUPABASE_URL || '').replace(/\/+$/, '');
  const sbKey = (cfg.SUPABASE_ANON_KEY || '').trim();

  const root = document.getElementById('seating-admin-root');
  if (!root) return;

  const state = {
    session: null,
    data: null,
    usingSeedFallback: false,
    zoomIdx: 0,
    moveFromSeatId: null,
    guestQuery: '',
    stallQuery: '',
    modalEl: null,
  };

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
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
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

  function fmtTime(iso) {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return `${pad2(d.getHours())}:${pad2(d.getMinutes())} · ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
    } catch {
      return iso;
    }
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

  function rimGradient(seats) {
    const n = seats.length || 10;
    const step = 360 / n;
    return seats
      .map((s, i) => {
        const a = (i * step).toFixed(1);
        const b = ((i + 1) * step).toFixed(1);
        return `${s.registered ? '#e9c477' : 'rgba(233, 196, 119, 0.18)'} ${a}deg ${b}deg`;
      })
      .join(', ');
  }

  function findSeat(seatId) {
    if (!state.data) return null;
    for (const t of state.data.tables) {
      for (const s of t.seats) {
        if (s.id === seatId) return { table: t, seat: s };
      }
    }
    return null;
  }

  function findStall(stallId) {
    return state.data?.stalls.find((s) => s.id === stallId) || null;
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2600);
  }

  async function sbRpc(fn, body) {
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
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    if (!res.ok) {
      throw new Error((json && json.message) || 'HTTP ' + res.status);
    }
    return json;
  }

  async function loadData(silent = false) {
    if (!state.session) return;
    try {
      const res = await sbRpc('staff_get_seating_admin', {
        p_role: state.session.role,
        p_password: state.session.password,
      });
      if (res && Array.isArray(res.tables)) {
        state.data = res;
        state.usingSeedFallback = false;
        render();
        return;
      }
    } catch (err) {
      if (!silent) console.warn('staff_get_seating_admin fallback:', err.message);
    }

    try {
      const res = await fetch('/thu-demo/seating-seed.json', { cache: 'no-cache' });
      const seed = await res.json();
      seed.stats = computeStats(seed.tables);
      state.data = seed;
      state.usingSeedFallback = true;
      render();
    } catch (err) {
      root.innerHTML = `<div class="panel"><p style="color:#ffb8b8">Không tải được dữ liệu bàn & gian hàng: ${esc(err.message)}</p></div>`;
    }
  }

  function exportCsv(filename, header, rows) {
    const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const csv = [header.map(q).join(','), ...rows.map((r) => r.map(q).join(','))].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Đã xuất ' + filename);
  }

  function exportGuestsCsv() {
    if (!state.data) return;
    const rows = [];
    for (const t of state.data.tables) {
      for (const s of t.seats) {
        if (!s.registered) continue;
        rows.push([
          s.id,
          'Bàn ' + pad2(t.no),
          s.no,
          s.name,
          s.actaCode,
          s.jobTitle,
          s.company,
          s.province,
          s.phone || '',
          s.email || '',
          s.companyDesc || '',
          s.registeredAt || '',
        ]);
      }
    }
    exportCsv(
      'acta-2026-danh-sach-cho-ngoi.csv',
      ['Mã ghế', 'Bàn', 'Ghế', 'Họ và tên', 'Mã ACTA', 'Chức vụ', 'Doanh nghiệp', 'Tỉnh/Thành', 'SĐT', 'Email', 'Giới thiệu', 'Thời gian ĐK'],
      rows,
    );
  }

  function exportStallsCsv() {
    if (!state.data) return;
    const rows = state.data.stalls
      .filter((st) => st.registered)
      .map((st) => [
        st.code,
        st.side === 'left' ? 'Cánh trái' : 'Cánh phải',
        st.company,
        st.contactName,
        st.phone || '',
        st.email || '',
        st.website || '',
        st.description || '',
        (st.images || []).length,
        st.registeredAt || '',
      ]);
    exportCsv(
      'acta-2026-danh-sach-gian-hang.csv',
      ['Mã gian', 'Khu vực', 'Doanh nghiệp', 'Người đại diện', 'SĐT', 'Email', 'Website', 'Giới thiệu', 'Số ảnh', 'Thời gian ĐK'],
      rows,
    );
  }

  function render() {
    if (!state.data) return;
    const isAdmin = state.session?.role === 'admin';
    const stats = computeStats(state.data.tables);
    const totalStalls = state.data.stalls.length;
    const regStalls = state.data.stalls.filter((s) => s.registered).length;
    const leftStalls = state.data.stalls.filter((s) => s.side === 'left');
    const rightStalls = state.data.stalls.filter((s) => s.side === 'right');
    const zoom = ZOOM_STEPS[state.zoomIdx] || 1;

    const allTakenSeats = [];
    for (const t of state.data.tables) {
      for (const s of t.seats) {
        if (s.registered) allTakenSeats.push({ tableNo: t.no, ...s });
      }
    }
    const gq = norm(state.guestQuery);
    const filteredGuests = gq
      ? allTakenSeats.filter((s) =>
          norm([s.id, s.name, s.actaCode, s.company, s.jobTitle, s.province, s.phone, s.email].join(' ')).includes(gq),
        )
      : allTakenSeats;

    const sq = norm(state.stallQuery);
    const takenStalls = state.data.stalls.filter((st) => st.registered);
    const filteredStalls = sq
      ? takenStalls.filter((st) =>
          norm([st.code, st.company, st.contactName, st.phone, st.email, st.website].join(' ')).includes(sq),
        )
      : takenStalls;

    const moveBanner = state.moveFromSeatId
      ? (() => {
          const src = findSeat(state.moveFromSeatId);
          return `<div class="sa-move-banner">
            <span>Đang chuyển khách <strong>${esc(src?.seat.name || state.moveFromSeatId)}</strong> từ <strong>${esc(state.moveFromSeatId)}</strong> — chạm vào một <strong>ghế trống</strong> trên sơ đồ để chuyển sang.</span>
            <button type="button" class="btn-sm" data-cancel-move>Huỷ đổi chỗ</button>
          </div>`;
        })()
      : '';

    const seedBanner = state.usingSeedFallback
      ? `<div class="banner show">Đang hiển thị dữ liệu seed cục bộ (${stats.taken} khách, ${regStalls} gian hàng). Hãy chạy file <code>sql/setup_seating_supabase.sql</code> trong Supabase SQL Editor để kích hoạt thao tác sửa/đổi/xoá chỗ trực tiếp trên database.</div>`
      : '';

    const tablesHtml = state.data.tables
      .map((table) => {
        const isFull = table.seats.length > 0 && table.seats.every((s) => s.registered);
        const seatsHtml = table.seats
          .map((seat, i) => {
            const angle = ((360 / table.seats.length) * i - 90) * (Math.PI / 180);
            const r = 36.5;
            const x = (50 + r * Math.cos(angle)).toFixed(2) + '%';
            const y = (50 + r * Math.sin(angle)).toFixed(2) + '%';
            const isMoveSrc = state.moveFromSeatId === seat.id;
            const cls = [
              'st-mini-seat',
              seat.registered ? 'is-taken' : '',
              isMoveSrc ? 'is-move-source' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return `<button type="button" class="${cls}" style="--x:${x};--y:${y}" data-sa-seat="${esc(seat.id)}" title="${esc(seat.registered ? `${seat.id}: ${seat.name}` : `${seat.id} (Trống)`)}">${seat.no}</button>`;
          })
          .join('');
        return `
          <div class="st-mini${isFull ? ' is-full' : ''}">
            <button type="button" class="st-mini-center" style="--rim:${rimGradient(table.seats)}" data-sa-table="${table.no}">
              <span class="st-mini-core">${pad2(table.no)}</span>
            </button>
            ${seatsHtml}
          </div>
        `;
      })
      .join('');

    const stallCol = (list) =>
      list
        .map(
          (st) =>
            `<button type="button" class="st-stall-btn${st.registered ? ' is-taken' : ''}" data-sa-stall="${esc(st.id)}" title="${esc(st.registered ? `${st.code}: ${st.company}` : `${st.code} (Trống)`)}">${esc(st.code)}</button>`,
        )
        .join('');

    root.innerHTML = `
      ${seedBanner}
      <section class="stats-grid" aria-label="Thống kê chỗ ngồi">
        <div class="stat-card">
          <div class="stat-label">Khách đã đăng ký</div>
          <div class="stat-value">${stats.taken} / ${stats.totalSeats}</div>
          <div class="stat-sub">${stats.percent}% công suất hội trường</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Chỗ còn trống</div>
          <div class="stat-value ok">${stats.free}</div>
          <div class="stat-sub">Sẵn sàng đăng ký mới</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Bàn đã đầy</div>
          <div class="stat-value blue">${stats.fullTables} / ${stats.totalTables}</div>
          <div class="stat-sub">10 khách / bàn</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Gian hàng đã đăng ký</div>
          <div class="stat-value">${regStalls} / ${totalStalls}</div>
          <div class="stat-sub">${totalStalls - regStalls} gian còn trống</div>
        </div>
      </section>

      <section class="panel">
        <div class="list-header" style="margin-bottom:14px">
          <h2 class="panel-title" style="margin:0">Sơ đồ Bàn &amp; Gian hàng (Quản trị)</h2>
          <div class="toolbar">
            ${isAdmin ? '<button type="button" class="btn-primary btn-sm" data-sa-add-table>+ Thêm bàn (10 ghế)</button>' : ''}
            <button type="button" class="btn-sm" data-sa-csv-guests>CSV khách (${allTakenSeats.length})</button>
            <button type="button" class="btn-sm" data-sa-csv-stalls>CSV gian (${takenStalls.length})</button>
            <button type="button" class="btn-sm" data-sa-refresh>Tải lại</button>
            <a href="/thu-demo/#seating-section" target="_blank" rel="noopener" class="btn btn-sm">Xem trang khách</a>
          </div>
        </div>
        ${moveBanner}
        <div class="seating-section" style="padding:0;background:transparent;border:0">
          <div class="st-panel" style="margin-bottom:0;box-shadow:none">
            <div class="st-plan-bar">
              <div class="st-legend" style="margin:0">
                <span class="st-legend-item"><span class="st-dot st-dot-empty"></span>Ghế trống</span>
                <span class="st-legend-item"><span class="st-dot st-dot-taken"></span>Đã đăng ký</span>
                <span class="st-legend-item"><span class="st-dot st-dot-stall-taken"></span>Gian đã ĐK</span>
              </div>
              <div class="st-zoombar">
                <button type="button" class="st-zoom-btn" data-sa-zoom="-1" ${state.zoomIdx === 0 ? 'disabled' : ''}>−</button>
                <span class="st-zoom-pct">${Math.round(zoom * 100)}%</span>
                <button type="button" class="st-zoom-btn" data-sa-zoom="1" ${state.zoomIdx === ZOOM_STEPS.length - 1 ? 'disabled' : ''}>+</button>
              </div>
            </div>
            <div class="st-plan-scroll">
              <div class="st-venue" style="--plan-zoom:${zoom}">
                <div class="st-side-col">${stallCol(leftStalls)}</div>
                <div class="st-venue-center">
                  <div class="st-led-strip">
                    <div class="st-led-box"><div class="st-led-title">LED CÁNH</div><div class="st-led-dim">4m × 3m</div></div>
                    <div class="st-led-box is-main"><div class="st-led-title">LED CHÍNH</div><div class="st-led-dim">10m × 3m</div></div>
                    <div class="st-led-box"><div class="st-led-title">LED CÁNH</div><div class="st-led-dim">4m × 3m</div></div>
                  </div>
                  <div class="st-stage">
                    <div class="st-stage-vi">SÂN KHẤU</div>
                    <div class="st-stage-en">STAGE</div>
                  </div>
                  <div class="st-tables-grid">${tablesHtml}</div>
                </div>
                <div class="st-side-col">${stallCol(rightStalls)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <div class="list-header">
          <h2 class="panel-title" style="margin:0">Danh sách khách đã đăng ký (${filteredGuests.length})</h2>
          <div class="toolbar">
            <input id="sa-guest-search" type="text" placeholder="Tìm tên, bàn, mã VN-, tỉnh, SĐT…" value="${esc(state.guestQuery)}" />
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Vị trí</th>
                <th>Khách mời</th>
                <th>Mã ACTA</th>
                <th>Doanh nghiệp / Chức vụ</th>
                <th>Tỉnh / Thành</th>
                <th>Liên hệ (Nội bộ)</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredGuests.length
                  ? filteredGuests
                      .map(
                        (s) => `
                  <tr>
                    <td><span class="code-pill">Bàn ${pad2(s.tableNo)} · Ghế ${s.no}</span></td>
                    <td><strong>${esc(s.name)}</strong></td>
                    <td>${s.actaCode ? `<span class="creator-pill">${esc(s.actaCode)}</span>` : '—'}</td>
                    <td>${esc([s.jobTitle, s.company].filter(Boolean).join(' · ') || '—')}</td>
                    <td>${esc(s.province || '—')}</td>
                    <td>${esc([s.phone, s.email].filter(Boolean).join(' · ') || '—')}</td>
                    <td><button type="button" class="btn-sm" data-sa-seat="${esc(s.id)}">Chi tiết</button></td>
                  </tr>
                `,
                      )
                      .join('')
                  : '<tr><td colspan="7" class="empty">Không có khách nào phù hợp.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <div class="list-header">
          <h2 class="panel-title" style="margin:0">Gian hàng doanh nghiệp (${filteredStalls.length}/${totalStalls})</h2>
          <div class="toolbar">
            <input id="sa-stall-search" type="text" placeholder="Tìm mã gian, doanh nghiệp, đại diện…" value="${esc(state.stallQuery)}" />
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Gian</th>
                <th>Doanh nghiệp</th>
                <th>Đại diện</th>
                <th>Liên hệ / Website</th>
                <th>Ảnh</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${
                filteredStalls.length
                  ? filteredStalls
                      .map(
                        (st) => `
                  <tr>
                    <td><span class="code-pill">${esc(st.code)}</span></td>
                    <td><strong>${esc(st.company)}</strong></td>
                    <td>${esc(st.contactName || '—')}</td>
                    <td>${esc([st.phone, st.email, st.website].filter(Boolean).join(' · ') || '—')}</td>
                    <td>${(st.images || []).length} ảnh</td>
                    <td><button type="button" class="btn-sm" data-sa-stall="${esc(st.id)}">Chi tiết</button></td>
                  </tr>
                `,
                      )
                      .join('')
                  : '<tr><td colspan="6" class="empty">Chưa có gian hàng nào phù hợp.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
    `;

    bindEvents();
  }

  function bindEvents() {
    root.querySelector('[data-sa-add-table]')?.addEventListener('click', async () => {
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql trước khi thêm bàn.');
        return;
      }
      if (!confirm('Thêm 1 bàn mới (10 ghế trống)?')) return;
      try {
        const nextNo = await sbRpc('admin_add_table', { p_password: state.session.password });
        toast('Đã thêm Bàn ' + pad2(nextNo));
        await loadData(true);
      } catch (err) {
        toast('Lỗi: ' + err.message);
      }
    });

    root.querySelector('[data-sa-csv-guests]')?.addEventListener('click', exportGuestsCsv);
    root.querySelector('[data-sa-csv-stalls]')?.addEventListener('click', exportStallsCsv);
    root.querySelector('[data-sa-refresh]')?.addEventListener('click', () => loadData(false));
    root.querySelector('[data-cancel-move]')?.addEventListener('click', () => {
      state.moveFromSeatId = null;
      render();
    });

    root.querySelectorAll('[data-sa-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.zoomIdx = Math.max(0, Math.min(ZOOM_STEPS.length - 1, state.zoomIdx + Number(btn.dataset.saZoom)));
        render();
      });
    });

    root.querySelectorAll('[data-sa-seat]').forEach((btn) => {
      btn.addEventListener('click', () => handleSeatClick(btn.dataset.saSeat));
    });
    root.querySelectorAll('[data-sa-table]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const no = Number(btn.dataset.saTable);
        const tbl = state.data.tables.find((t) => t.no === no);
        if (!tbl) return;
        const firstTaken = tbl.seats.find((s) => s.registered) || tbl.seats[0];
        if (firstTaken) openAdminSeatModal(firstTaken.id);
      });
    });
    root.querySelectorAll('[data-sa-stall]').forEach((btn) => {
      btn.addEventListener('click', () => openAdminStallModal(btn.dataset.saStall));
    });

    const gInput = root.querySelector('#sa-guest-search');
    gInput?.addEventListener('input', (e) => {
      state.guestQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const next = root.querySelector('#sa-guest-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
    const sInput = root.querySelector('#sa-stall-search');
    sInput?.addEventListener('input', (e) => {
      state.stallQuery = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const next = root.querySelector('#sa-stall-search');
      if (next) {
        next.focus();
        next.setSelectionRange(pos, pos);
      }
    });
  }

  async function handleSeatClick(seatId) {
    if (state.moveFromSeatId) {
      if (seatId === state.moveFromSeatId) {
        state.moveFromSeatId = null;
        render();
        return;
      }
      const target = findSeat(seatId);
      if (target?.seat.registered) {
        toast('Ghế ' + seatId + ' đã có khách. Hãy chọn ghế trống.');
        return;
      }
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql để lưu đổi chỗ.');
        return;
      }
      if (!confirm(`Chuyển khách từ ${state.moveFromSeatId} sang ${seatId}?`)) return;
      try {
        await sbRpc('admin_move_seat', {
          p_password: state.session.password,
          p_from_seat_id: state.moveFromSeatId,
          p_to_seat_id: seatId,
        });
        toast(`Đã chuyển sang ${seatId}`);
        state.moveFromSeatId = null;
        await loadData(true);
      } catch (err) {
        toast('Lỗi đổi chỗ: ' + err.message);
      }
      return;
    }
    openAdminSeatModal(seatId);
  }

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
      if (e.target === overlay || e.target.closest('[data-close-modal]')) closeModal();
    });
    document.body.appendChild(overlay);
    state.modalEl = overlay;
    return overlay;
  }

  function openAdminSeatModal(seatId) {
    const found = findSeat(seatId);
    if (!found) return;
    const { table, seat } = found;
    const isAdmin = state.session?.role === 'admin';
    const url = photoUrl(seat.photoKey);
    const provinces = (state.data.provinces || [])
      .map((p) => `<option value="${esc(p)}" ${seat.province === p ? 'selected' : ''}>${esc(p)}</option>`)
      .join('');

    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Quản trị chỗ ngồi</div>
          <h3 class="st-sheet-title">Bàn ${pad2(table.no)} · Ghế ${seat.no}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal>×</button>
      </div>
      <div class="st-sheet-body">
        ${
          seat.registered
            ? `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">
                <div class="st-taken-thumb" style="width:60px;height:60px">
                  ${url ? `<img src="${esc(url)}" alt="" onerror="this.remove()" />` : esc(initials(seat.name))}
                </div>
                <div>
                  <div style="font-weight:700;font-size:16px">${esc(seat.name)}</div>
                  <div style="font-size:12px;color:#5d5340">Đăng ký: ${esc(fmtTime(seat.registeredAt))}</div>
                </div>
              </div>`
            : `<p class="st-form-intro" style="margin-bottom:12px">Ghế đang trống.${isAdmin ? ' Admin có thể điền trực tiếp bên dưới.' : ''}</p>`
        }
        ${
          isAdmin && seat.registered
            ? `<div style="display:flex;gap:8px;margin-bottom:14px">
                <button type="button" class="st-btn-secondary" data-adm-move>Đổi chỗ</button>
                <button type="button" class="st-btn-secondary" style="color:#b3452f;border-color:#e8bcbc" data-adm-clear>Xoá đăng ký</button>
              </div>`
            : ''
        }
        <form class="st-form" data-adm-seat-form>
          <div class="st-field">
            <label class="st-label">Họ và tên *</label>
            <input name="name" class="st-input" value="${esc(seat.name)}" ${isAdmin ? '' : 'disabled'} required />
          </div>
          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label">Mã ACTA</label>
              <input name="actaCode" class="st-input" value="${esc(seat.actaCode)}" placeholder="VN-XXXXX" ${isAdmin ? '' : 'disabled'} />
            </div>
            <div class="st-field">
              <label class="st-label">Tỉnh / Thành</label>
              <select name="province" class="st-select" ${isAdmin ? '' : 'disabled'}>
                <option value="">— Chọn —</option>
                ${provinces}
              </select>
            </div>
          </div>
          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label">Chức vụ</label>
              <input name="jobTitle" class="st-input" value="${esc(seat.jobTitle)}" ${isAdmin ? '' : 'disabled'} />
            </div>
            <div class="st-field">
              <label class="st-label">Doanh nghiệp</label>
              <input name="company" class="st-input" value="${esc(seat.company)}" ${isAdmin ? '' : 'disabled'} />
            </div>
          </div>
          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label">Số điện thoại (nội bộ)</label>
              <input name="phone" class="st-input" value="${esc(seat.phone || '')}" ${isAdmin ? '' : 'disabled'} />
            </div>
            <div class="st-field">
              <label class="st-label">Email (nội bộ)</label>
              <input name="email" class="st-input" value="${esc(seat.email || '')}" ${isAdmin ? '' : 'disabled'} />
            </div>
          </div>
          <div class="st-field">
            <label class="st-label">Giới thiệu</label>
            <textarea name="companyDesc" class="st-textarea" rows="2" ${isAdmin ? '' : 'disabled'}>${esc(seat.companyDesc || '')}</textarea>
          </div>
          ${isAdmin ? '<button type="submit" class="st-submit-btn">Lưu thông tin ghế</button>' : ''}
        </form>
      </div>
    `);

    overlay.querySelector('[data-adm-move]')?.addEventListener('click', () => {
      state.moveFromSeatId = seat.id;
      closeModal();
      render();
      toast('Hãy chọn 1 ghế trống trên sơ đồ để chuyển khách sang.');
    });

    overlay.querySelector('[data-adm-clear]')?.addEventListener('click', async () => {
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql trước.');
        return;
      }
      if (!confirm(`Xoá đăng ký của "${seat.name}" khỏi ${seat.id}?`)) return;
      try {
        await sbRpc('admin_clear_seat', {
          p_password: state.session.password,
          p_seat_id: seat.id,
        });
        toast('Đã xoá đăng ký ghế ' + seat.id);
        closeModal();
        await loadData(true);
      } catch (err) {
        toast('Lỗi: ' + err.message);
      }
    });

    overlay.querySelector('[data-adm-seat-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isAdmin) return;
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql trước.');
        return;
      }
      const f = e.target;
      try {
        await sbRpc('admin_update_seat', {
          p_password: state.session.password,
          p_seat_id: seat.id,
          p_name: f.name.value.trim(),
          p_company: f.company.value.trim(),
          p_job_title: f.jobTitle.value.trim(),
          p_company_desc: f.companyDesc.value.trim(),
          p_phone: f.phone.value.trim(),
          p_email: f.email.value.trim(),
          p_acta_code: f.actaCode.value.trim(),
          p_province: f.province.value.trim(),
          p_photo_key: null,
        });
        toast('Đã lưu thông tin ' + seat.id);
        closeModal();
        await loadData(true);
      } catch (err) {
        toast('Lỗi lưu: ' + err.message);
      }
    });
  }

  function openAdminStallModal(stallId) {
    const stall = findStall(stallId);
    if (!stall) return;
    const isAdmin = state.session?.role === 'admin';
    const imgs = stall.images || [];

    const overlay = showSheet(`
      <div class="st-sheet-head">
        <div class="st-sheet-head-text">
          <div class="st-sheet-eyebrow">Quản trị gian hàng</div>
          <h3 class="st-sheet-title">Gian ${esc(stall.code)} · ${stall.side === 'left' ? 'Cánh trái' : 'Cánh phải'}</h3>
        </div>
        <button type="button" class="st-icon-btn" data-close-modal>×</button>
      </div>
      <div class="st-sheet-body">
        ${
          isAdmin && stall.registered
            ? `<div style="margin-bottom:12px">
                <button type="button" class="st-btn-secondary" style="color:#b3452f;border-color:#e8bcbc;width:100%" data-adm-stall-clear>Xoá đăng ký gian hàng</button>
              </div>`
            : ''
        }
        <form class="st-form" data-adm-stall-form>
          <div class="st-field">
            <label class="st-label">Tên doanh nghiệp *</label>
            <input name="company" class="st-input" value="${esc(stall.company)}" ${isAdmin ? '' : 'disabled'} required />
          </div>
          <div class="st-field">
            <label class="st-label">Người đại diện</label>
            <input name="contactName" class="st-input" value="${esc(stall.contactName)}" ${isAdmin ? '' : 'disabled'} />
          </div>
          <div class="st-field-row">
            <div class="st-field">
              <label class="st-label">Số điện thoại</label>
              <input name="phone" class="st-input" value="${esc(stall.phone || '')}" ${isAdmin ? '' : 'disabled'} />
            </div>
            <div class="st-field">
              <label class="st-label">Email</label>
              <input name="email" class="st-input" value="${esc(stall.email || '')}" ${isAdmin ? '' : 'disabled'} />
            </div>
          </div>
          <div class="st-field">
            <label class="st-label">Website</label>
            <input name="website" class="st-input" value="${esc(stall.website)}" ${isAdmin ? '' : 'disabled'} />
          </div>
          <div class="st-field">
            <label class="st-label">Giới thiệu</label>
            <textarea name="description" class="st-textarea" rows="3" ${isAdmin ? '' : 'disabled'}>${esc(stall.description)}</textarea>
          </div>
          ${
            imgs.length
              ? `<div>
                  <div class="st-label" style="margin-bottom:6px">Ảnh sản phẩm (${imgs.length})</div>
                  <div class="st-stall-thumbs">
                    ${imgs
                      .map(
                        (im) => `
                      <div class="st-stall-thumb">
                        <img src="${esc(photoUrl(im.key))}" alt="" />
                        ${isAdmin ? `<button type="button" class="st-thumb-del" data-adm-del-img="${esc(im.id)}" title="Xoá ảnh này">×</button>` : ''}
                      </div>
                    `,
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
          ${isAdmin ? '<button type="submit" class="st-submit-btn">Lưu thông tin gian hàng</button>' : ''}
        </form>
      </div>
    `);

    overlay.querySelector('[data-adm-stall-clear]')?.addEventListener('click', async () => {
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql trước.');
        return;
      }
      if (!confirm(`Xoá đăng ký gian ${stall.code}?`)) return;
      try {
        await sbRpc('admin_clear_stall', {
          p_password: state.session.password,
          p_stall_id: stall.id,
        });
        toast('Đã xoá gian ' + stall.code);
        closeModal();
        await loadData(true);
      } catch (err) {
        toast('Lỗi: ' + err.message);
      }
    });

    overlay.querySelectorAll('[data-adm-del-img]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (state.usingSeedFallback) {
          toast('Cần chạy sql/setup_seating_supabase.sql trước.');
          return;
        }
        if (!confirm('Xoá ảnh sản phẩm này?')) return;
        try {
          await sbRpc('admin_remove_stall_image', {
            p_password: state.session.password,
            p_image_id: btn.dataset.admDelImg,
          });
          toast('Đã xoá ảnh');
          await loadData(true);
          openAdminStallModal(stall.id);
        } catch (err) {
          toast('Lỗi: ' + err.message);
        }
      });
    });

    overlay.querySelector('[data-adm-stall-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isAdmin) return;
      if (state.usingSeedFallback) {
        toast('Cần chạy sql/setup_seating_supabase.sql trước.');
        return;
      }
      const f = e.target;
      try {
        await sbRpc('admin_update_stall', {
          p_password: state.session.password,
          p_stall_id: stall.id,
          p_company: f.company.value.trim(),
          p_contact_name: f.contactName.value.trim(),
          p_phone: f.phone.value.trim(),
          p_email: f.email.value.trim(),
          p_website: f.website.value.trim(),
          p_description: f.description.value.trim(),
          p_add_images: [],
        });
        toast('Đã lưu gian ' + stall.code);
        closeModal();
        await loadData(true);
      } catch (err) {
        toast('Lỗi lưu: ' + err.message);
      }
    });
  }

  window.ActaSeatingAdmin = {
    setSession(sess) {
      state.session = sess;
      if (sess) loadData(true);
    },
    reload: loadData,
  };
})();
