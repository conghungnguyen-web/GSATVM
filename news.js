// =============================================================================
// GSATVM — Điểm thông tin hằng ngày (snapshot 1.2 / rules 1.1)
// Đọc window.GSATVM_SNAPSHOT do loader.js đã kiểm tra schema/ngữ nghĩa và thoát ký tự HTML.
// Hiển thị: thời điểm và độ tươi, lượt quét/nguồn lỗi, hướng tác động tới an toàn hệ thống,
// S và mức trọng yếu, độ tin cậy, kênh–cơ chế–chỉ báo–thời hạn, dữ kiện tách khỏi dự báo/nhận định
// và suy luận AI, hạn chế, URL nguồn. Nhãn "Xác minh qua báo chí – chưa có nguồn gốc" chỉ cho
// source_basis = press_corroborated. Không cộng điểm các sự kiện thành chỉ số hệ thống (DOC-02).
// =============================================================================
(function () {
  "use strict";
  const SNAP = window.GSATVM_SNAPSHOT || null;
  const MACRO = window.GSATVM_DATA || null;

  const CH = { funding: "Nguồn vốn & thanh khoản", interest: "Lãi suất", fx: "Tỷ giá", credit_quality: "Chất lượng tín dụng", capital: "Vốn", profitability: "Sinh lời", contagion: "Lây lan", policy: "Chính sách" };
  const DIR = { negative: "Bất lợi", positive: "Thuận lợi", mixed: "Hai chiều", neutral: "Trung tính", unknown: "Chưa xác định" };
  const DIR_CLS = { negative: "text-rose-700", positive: "text-emerald-700", mixed: "text-amber-700", neutral: "text-slate-600", unknown: "text-slate-500" };
  const HZ = { short: "Ngắn hạn (≤30 ngày)", medium: "Trung hạn (31–365 ngày)", long: "Dài hạn (>365 ngày)" };
  const CONF = { high: "Cao", medium: "Trung bình", low: "Thấp" };
  const NATURE = { fact: "Dữ kiện", forecast: "Dự báo", opinion: "Nhận định của nguồn" };
  const RUN = { ok: "Đầy đủ", partial: "Chưa đầy đủ", failed: "Thất bại" };
  const SRC = { ok: "Đọc được", no_new: "Đọc được, không có tin mới", blocked: "Bị chặn", error: "Lỗi", not_checked: "Chưa kiểm tra" };
  const LEVELS = ["Rất cao", "Cao", "Trung bình", "Thấp", "Không đáng kể"];
  const PRESS_LABEL = "Xác minh qua báo chí – chưa có nguồn gốc";
  const LV_CLS = {
    "Rất cao": "bg-rose-700 text-white border-rose-700",
    "Cao": "bg-rose-50 text-rose-800 border-rose-300",
    "Trung bình": "bg-amber-50 text-amber-800 border-amber-300",
    "Thấp": "bg-sky-50 text-sky-800 border-sky-200",
    "Không đáng kể": "bg-slate-50 text-slate-600 border-slate-200",
    "": "bg-white text-slate-500 border-dashed border-slate-300"
  };

  const $ = id => document.getElementById(id);
  const ts = s => { if (!s) return null; const d = new Date(s); return isNaN(d) ? null : d; };
  function fmtTs(s) { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || ""); return m ? `${m[4]}:${m[5]} ${m[3]}/${m[2]}/${m[1]}` : "—"; }
  function fmtDate(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : (s || "—"); }
  const link = (url, text) => url && url !== "#"
    ? `<a href="${url}" target="_blank" rel="noopener noreferrer nofollow" class="text-blue-800 hover:underline g3-break">${text}&nbsp;&#8599;</a>` : text;
  const events = () => (SNAP && Array.isArray(SNAP.events) ? SNAP.events : []);
  const chip = (t, cls) => `<span class="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded border ${cls || "bg-slate-50 text-slate-600 border-slate-200"}">${t}</span>`;
  const scopeChip = ev => chip(ev.scope === "VN" ? "Trong nước" : "Quốc tế", ev.scope === "VN" ? "bg-red-50 text-red-800 border-red-200" : "bg-indigo-50 text-indigo-800 border-indigo-200");
  const pressChip = ev => ev.source_basis === "press_corroborated" ? `<span class="g3-press inline-flex items-center text-[10px] px-1.5 py-0.5 rounded border font-semibold" data-label="press">${PRESS_LABEL}</span>` : "";
  const natureChip = ev => ev.nature && ev.nature !== "fact" ? chip(NATURE[ev.nature] || ev.nature, "bg-orange-50 text-orange-800 border-amber-200") : "";
  function levelBadge(ev, size) {
    const txt = `${ev.S} · ${ev.level}`;
    return `<span class="inline-flex items-center ${size === "sm" ? "text-[10px] px-1.5 py-0.5" : "text-[11px] px-2 py-0.5"} font-semibold rounded border tabular-nums ${LV_CLS[ev.level] || LV_CLS[""]}">${txt}</span>`;
  }
  const isNew = e => SNAP && SNAP.previous_snapshot_at && !SNAP.stale && !SNAP.from_cache && !SNAP.too_old && ts(e.approved_at) > ts(SNAP.previous_snapshot_at);

  function macroRef(code) {
    if (!MACRO) return null;
    const ind = MACRO.indicators && MACRO.indicators[code];
    const recs = (MACRO.records || []).filter(r => r.code === code && r.value !== null);
    if (!ind || !recs.length) return null;
    const r = recs[recs.length - 1];
    const s = (MACRO.sources || {})[r.src] || {};
    const url = s.url && MACRO.urls && MACRO.urls[s.url] ? MACRO.urls[s.url] : "#";
    const v = typeof r.value === "number" ? r.value.toLocaleString("vi-VN", { maximumFractionDigits: r.dp ?? 2 }) : r.value;
    return { code, name: ind.name, unit: ind.unit, period: r.period, value: v, org: s.short || "", date: s.date || "", url };
  }

  // ---- Khối độ tươi và tình trạng lượt quét (dùng ở Tổng quan và tab Điểm thông tin) ----
  function freshness(compact, extra) {
    if (!SNAP) return "";
    const h = SNAP.health;
    const bad = SNAP.source_status.filter(s => ["error", "blocked", "not_checked"].includes(s.status));
    const warn = SNAP.stale || SNAP.from_cache || SNAP.too_old;
    // Dòng chính cho người khai thác: thời điểm bản tin + tình trạng lượt quét gần nhất
    const slotTxt = SNAP.slot.replace(/^(\d{4})-(\d{2})-(\d{2})-(AM|PM)$/, (m, y, mo, d, hp) => `${hp === "AM" ? "sáng" : "chiều"} ${d}/${mo}`);
    const runTxt = `Lượt quét ${slotTxt}: <strong class="${SNAP.status === "ok" ? "text-emerald-700" : "text-amber-800"}">${RUN[SNAP.status].toLowerCase()}</strong> (đọc được <span class="tabular-nums">${h.ok}/${h.total_sources}</span> nguồn)`;
    const main = `Bản tin <strong class="tabular-nums">${fmtTs(SNAP.generated_at)}</strong> · ${runTxt}`;
    let note = "";
    if (warn) note = `<p class="mt-1.5 text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1" data-fresh="stale">${SNAP.from_cache ? "Đang dùng bản lưu trên trình duyệt. " : ""}${SNAP.stale ? "Lượt quét gần nhất chưa đầy đủ — " : ""}${SNAP.too_old ? "Bản tin đã quá 36 giờ — " : ""}${events().length ? "các điểm tin dưới đây là mục đã duyệt trước đó, <strong>không phải tin mới của lượt này</strong>." : "chưa có điểm tin đã duyệt để hiển thị."}</p>`;
    // Chi tiết kỹ thuật (dành cho người quản trị): thu gọn, chỉ ở tab Điểm thông tin
    let detail = "";
    if (!compact) {
      const counts = `${h.error ? `lỗi ${h.error}` : ""}${h.blocked ? `${h.error ? " · " : ""}bị chặn ${h.blocked}` : ""}${h.not_checked ? `${h.error || h.blocked ? " · " : ""}chưa kiểm tra ${h.not_checked}` : ""}`;
      detail = `<details class="mt-1.5 text-[11px] text-slate-500"><summary class="cursor-pointer text-blue-800 hover:underline">Chi tiết nguồn và bản tin</summary><div class="mt-1 space-y-1 leading-relaxed">`
        + `<p>Cập nhật đầy đủ gần nhất: <span class="tabular-nums">${SNAP.last_success_at ? fmtTs(SNAP.last_success_at) : "chưa có"}</span>${counts ? ` · ${counts}` : ""}</p>`
        + (bad.length ? `<p>Nguồn chưa đọc được: ${bad.map(s => `${s.name || s.source_id} (${SRC[s.status]})`).join("; ")}.</p>` : "")
        + (extra ? `<p>${extra}</p>` : "")
        + `</div></details>`;
    }
    return `<div class="text-[11px] text-slate-600 leading-relaxed" data-fresh="${warn ? "stale" : "fresh"}">${main}</div>${note}${detail}`;
  }

  // ---------------------------------------------------------------------------
  // Tổng quan: dải Điểm thông tin (không có điểm tổng hệ thống)
  // ---------------------------------------------------------------------------
  function renderStrip() {
    const box = $("newsStrip");
    if (!box) return;
    if (!SNAP) { box.innerHTML = `<p class="text-xs text-slate-500">Chưa tải được bản tin Điểm thông tin.</p>`; return; }
    const ev = events();
    const fresh = ev.filter(isNew);
    const stamp = $("newsStripStamp"); if (stamp) stamp.textContent = "Bản tin " + fmtTs(SNAP.generated_at);
    const top = [...ev].sort((a, b) => b.S - a.S || String(b.event_date).localeCompare(String(a.event_date))).slice(0, 3);
    const stat = (n, label, cls) => `<div class="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200"><div class="text-lg font-bold tabular-nums ${cls || "text-slate-900"}">${n}</div><div class="text-[10.5px] text-slate-500 leading-tight">${label}</div></div>`;
    box.innerHTML = `
      ${freshness(true)}
      <div class="mt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        ${stat(SNAP.previous_snapshot_at && !SNAP.stale && !SNAP.from_cache && !SNAP.too_old ? fresh.length : "—", SNAP.previous_snapshot_at ? `Mới duyệt từ bản tin trước (${fmtTs(SNAP.previous_snapshot_at)})` : "Mới duyệt (chưa có bản tin trước để so)")}
        ${stat(ev.length, "Điểm tin đã duyệt đang hiển thị")}
        ${stat(ev.filter(e => e.version > 1).length, "Đã cập nhật (phiên bản mới)")}
        ${stat(SNAP.withdrawn.length, "Đã thu hồi", SNAP.withdrawn.length ? "text-amber-700" : "")}
        ${stat(`${SNAP.health.ok}/${SNAP.health.total_sources}`, "Nguồn đọc được ở lượt gần nhất", SNAP.health.ok < SNAP.health.total_sources || !SNAP.health.total_sources ? "text-amber-700" : "")}
      </div>
      <div class="mt-3">
        ${top.length ? `<ul class="divide-y divide-slate-100 border border-slate-200 rounded-lg">${top.map(e => `
          <li class="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 px-3 py-2">
            <div class="flex flex-wrap items-center gap-1.5 shrink-0">${levelBadge(e, "sm")}${scopeChip(e)}${pressChip(e)}</div>
            <button type="button" data-news-open="${e.event_id}" class="text-left text-xs text-slate-800 hover:text-blue-800 hover:underline">${e.title}</button>
            <span class="sm:ml-auto text-[10.5px] text-slate-500 whitespace-nowrap">${fmtDate(e.event_date)}</span>
          </li>`).join("")}</ul>` : `<p class="text-xs text-slate-500 px-1">Bản tin hiện chưa có điểm tin nào được duyệt.</p>`}
        <button type="button" data-jump-tab="news" class="mt-2 text-[11px] text-blue-800 hover:underline">Xem tất cả điểm thông tin &rarr;</button>
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Tab Điểm thông tin & tác động
  // ---------------------------------------------------------------------------
  const F = { time: "all", scope: "all", level: "all", channel: "all" };
  let wired = false;
  function filtered() {
    const ref = ts(SNAP && SNAP.generated_at) || new Date();
    return events().filter(e => {
      if (F.time !== "all") { const t = ts(e.event_date + "T00:00:00+07:00"); if (!t || (ref - t) / 3600000 > Number(F.time)) return false; }
      if (F.scope !== "all" && e.scope !== F.scope) return false;
      if (F.level !== "all" && e.level !== F.level) return false;
      if (F.channel !== "all" && !e.channels.some(c => c.code === F.channel)) return false;
      return true;
    }).sort((a, b) => String(b.event_date).localeCompare(String(a.event_date)) || b.S - a.S);
  }

  function card(e) {
    const hz = e.horizon.map(h => HZ[h] || h).join("; ");
    const refs = (e.macro_refs || []).map(macroRef).filter(Boolean);
    const sc = e.scores;
    const press = e.source_basis === "press_corroborated";
    return `
    <article id="ev-${e.event_id}" class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm" data-event-id="${e.event_id}" data-basis="${e.source_basis}">
      <div class="flex flex-wrap items-center gap-1.5">
        ${levelBadge(e)}${scopeChip(e)}${natureChip(e)}${pressChip(e)}
        ${e.expert ? chip("Đã qua ý kiến chuyên gia", "bg-slate-50 text-slate-700 border-slate-200") : ""}
        ${e.version > 1 ? chip(`Đã cập nhật · v${e.version}`, "bg-amber-50 text-amber-800 border-amber-300") : ""}
        ${isNew(e) ? chip("Mới duyệt", "bg-emerald-50 text-emerald-800 border-emerald-200") : ""}
        <span class="ml-auto text-[10.5px] text-slate-500 whitespace-nowrap">Ngày sự kiện ${fmtDate(e.event_date)} · duyệt ${fmtTs(e.approved_at)}</span>
      </div>
      <h3 class="mt-2 text-sm font-bold text-slate-900 leading-snug">${e.title}</h3>
      <p class="mt-1 text-xs text-slate-700 leading-relaxed">${e.summary}</p>
      <dl class="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 text-[11px]">
        <div><dt class="inline text-slate-500">Hướng tác động tới an toàn hệ thống: </dt><dd class="inline font-semibold ${DIR_CLS[e.direction]}" data-field="direction">${DIR[e.direction]}</dd></div>
        <div><dt class="inline text-slate-500">Độ tin cậy: </dt><dd class="inline font-semibold text-slate-800" data-field="confidence">${CONF[e.confidence]}</dd></div>
        <div><dt class="inline text-slate-500">Thời hạn: </dt><dd class="inline text-slate-800">${hz || "—"}</dd></div>
      </dl>
      ${e.channels.length ? `<div class="mt-2 space-y-1">
        ${e.channels.map(c => `<div class="text-[11px] text-slate-700"><span class="inline-block min-w-[9.5rem] font-semibold">${CH[c.code] || c.code}</span> <span class="${DIR_CLS[c.direction]}">${DIR[c.direction]}</span>${c.mechanism ? " — " + c.mechanism : ""}${c.watch ? ` <span class="text-slate-500">· Theo dõi: ${c.watch}</span>` : ""}</div>`).join("")}
      </div>` : ""}
      ${e.ai_inference ? `<div class="mt-2 text-[11px] text-slate-700 bg-slate-50 border-l-2 border-slate-300" style="padding:6px 10px;border-radius:0 6px 6px 0"><span class="font-semibold text-slate-700">Nhận định của AI — tham khảo, không phải dữ kiện: </span><span class="italic">${e.ai_inference}</span></div>` : ""}
      ${e.limitations ? `<p class="mt-2 text-[11px] text-slate-600"><span class="font-semibold text-slate-700">Giới hạn: </span>${e.limitations}</p>` : ""}
      <details class="mt-3 group">
        <summary class="cursor-pointer text-[11px] text-blue-800 hover:underline select-none">Nguồn, dữ kiện, căn cứ chấm điểm</summary>
        <div class="mt-2 space-y-2.5 text-[11px] text-slate-600 leading-relaxed">
          <div><div class="font-semibold text-slate-700 mb-0.5">Nguồn</div><ol class="list-decimal pl-4 space-y-0.5">${e.sources.map(x => `<li>${link(x.url, x.name)}${x.published_date ? " · công bố " + fmtDate(x.published_date) : ""} · ${x.tier === "primary" ? "nguồn gốc" : "báo chí" + (x.cites ? " (dẫn: " + x.cites + ")" : "")}</li>`).join("")}</ol></div>
          <div><div class="font-semibold text-slate-700 mb-0.5">${NATURE[e.nature] || "Dữ kiện"} — theo nguồn</div>${e.facts.length ? `<ul class="list-disc pl-4 space-y-0.5">${e.facts.map(f => `<li>${f.statement}</li>`).join("")}</ul>` : `<p>${e.fact}</p>`}</div>
          ${press && e.press_check ? `<div class="g3-pressbox rounded border px-2 py-1.5"><div class="font-semibold mb-0.5">${PRESS_LABEL}</div><p>Dữ kiện khớp giữa các nguồn: ${e.press_check.matched_facts.join("; ")}</p><p>Lý do độc lập: ${e.press_check.independence_reason}</p></div>` : ""}
          <div><div class="font-semibold text-slate-700 mb-0.5">Chấm điểm: S = 5×R + 7×M + 4×B + 4×P = 5×${sc.R} + 7×${sc.M} + 4×${sc.B} + 4×${sc.P} = ${e.S}</div>
            <ul class="space-y-0.5"><li><b>R</b> (liên quan) ${sc.R}: ${sc.rationale.R}</li><li><b>M</b> (cường độ) ${sc.M}: ${sc.rationale.M}</li><li><b>B</b> (phạm vi) ${sc.B}: ${sc.rationale.B}</li><li><b>P</b> (hiện thực hóa) ${sc.P}: ${sc.rationale.P}</li></ul></div>
          ${refs.length ? `<div><div class="font-semibold text-slate-700 mb-0.5">Số liệu định kỳ liên quan</div><ul class="space-y-0.5">${refs.map(r => `<li>${r.name}: <b class="tabular-nums">${r.value}${r.unit === "%" ? "%" : " " + r.unit}</b> (${r.period}) · ${link(r.url, `${r.org} ${r.date}`)} · <button type="button" data-jump-table="${r.code}" class="text-blue-800 hover:underline">bảng dữ liệu</button></li>`).join("")}</ul></div>` : ""}
          <p class="text-[10.5px] text-slate-400">Mã ${e.event_id} · phiên bản v${e.version} · quy tắc ${e.rules_version} · bản gốc ${e.source_version.run_id} r${e.source_version.revision} · ${e.source_version.sha256.slice(0, 12)}</p>
        </div>
      </details>
    </article>`;
  }

  function wire() {
    if (wired) return; wired = true;
    const sel = $("newsFilterChannel");
    if (sel) sel.insertAdjacentHTML("beforeend", Object.entries(CH).map(([k, v]) => `<option value="${k}">${v}</option>`).join(""));
    const lv = $("newsFilterLevel");
    if (lv) lv.insertAdjacentHTML("beforeend", LEVELS.map(l => `<option value="${l}">${l}</option>`).join(""));
    [["newsFilterTime", "time"], ["newsFilterScope", "scope"], ["newsFilterLevel", "level"], ["newsFilterChannel", "channel"]].forEach(([id, k]) => {
      const el = $(id); if (el) el.addEventListener("change", () => { F[k] = el.value; renderNews(); });
    });
    const reset = $("newsFilterReset");
    if (reset) reset.addEventListener("click", () => {
      Object.assign(F, { time: "all", scope: "all", level: "all", channel: "all" });
      ["newsFilterTime", "newsFilterScope", "newsFilterLevel", "newsFilterChannel"].forEach(id => { const el = $(id); if (el) el.value = "all"; });
      renderNews();
    });
    document.addEventListener("click", ev => {
      const b = ev.target.closest("[data-news-open]");
      if (!b) return;
      const id = b.getAttribute("data-news-open");
      const tabBtn = document.querySelector('nav .tab-btn[data-tab="news"]');
      if (tabBtn) tabBtn.click();
      setTimeout(() => {
        const el = document.getElementById("ev-" + id);
        if (el) { const d = el.querySelector("details"); if (d) d.open = true; el.scrollIntoView({ behavior: "smooth", block: "start" }); }
      }, 60);
    });
  }

  function renderNews() {
    wire();
    const list = $("newsList"), meta = $("newsMeta");
    if (!list) return;
    if (!SNAP) { list.innerHTML = `<p class="text-sm text-slate-500">Chưa tải được bản tin đã duyệt.</p>`; if (meta) meta.innerHTML = ""; return; }
    const rows = filtered();
    if (meta) meta.innerHTML = freshness(false, `Mã bản tin ${SNAP.snapshot_id} · quy tắc ${SNAP.rules_version}`) + `<div class="mt-1 text-[11px] text-slate-500">Đang hiển thị <span class="tabular-nums">${rows.length}/${events().length}</span> điểm tin</div>`;
    list.innerHTML = rows.length ? rows.map(card).join("")
      : `<div class="bg-white border border-dashed border-slate-300 rounded-xl p-6 text-center text-sm text-slate-500">${events().length ? "Không có điểm tin khớp bộ lọc." : "Bản tin hiện chưa có điểm tin nào được duyệt. Số liệu định kỳ vẫn sử dụng bình thường."}</div>`;
  }

  // ---------------------------------------------------------------------------
  // Tab Dữ liệu & Nguồn: lịch sử điểm tin, thu hồi, trạng thái nguồn của lượt gần nhất
  // ---------------------------------------------------------------------------
  function renderHistory() {
    const box = $("newsHistory");
    if (!box) return;
    if (!SNAP) { box.innerHTML = `<p class="text-xs text-slate-500">Chưa tải được bản tin.</p>`; return; }
    const th = t => `<th class="py-2 px-3 text-left font-semibold text-slate-600 whitespace-nowrap">${t}</th>`;
    const td = (t, c) => `<td class="py-1.5 px-3 align-top ${c || ""}">${t}</td>`;
    const tbl = (head, body) => `<div class="overflow-x-auto table-scroll border border-slate-200 rounded-lg"><table class="min-w-full text-[11px]"><thead class="bg-slate-50 border-b border-slate-200"><tr>${head.map(th).join("")}</tr></thead><tbody class="divide-y divide-slate-100">${body || `<tr>${td("—", "text-slate-400")}</tr>`}</tbody></table></div>`;
    const evRows = events().map(e => `<tr>${td(e.event_id, "font-mono whitespace-nowrap")}${td("v" + e.version)}${td(e.version > 1 ? "Đã duyệt, đã cập nhật" : "Đã duyệt")}${td(fmtTs(e.approved_at), "whitespace-nowrap")}${td(e.title)}</tr>`).join("");
    const wdRows = SNAP.withdrawn.map(w => `<tr data-withdrawn="${w.event_id}">${td(w.event_id, "font-mono whitespace-nowrap")}${td(w.version)}${td("Đã thu hồi", "text-amber-800")}${td(fmtTs(w.withdrawn_at), "whitespace-nowrap")}${td(`Lý do: ${w.reason}`)}</tr>`).join("");
    const srcRows = SNAP.source_status.map(s => `<tr data-source-status="${s.status}">${td(s.name || s.source_id)}${td(SRC[s.status] + (s.note ? `<div class="text-slate-500">${s.note}</div>` : ""), ["error", "blocked", "not_checked"].includes(s.status) ? "text-amber-800" : "")}${td(fmtTs(s.checked_at), "whitespace-nowrap")}${td(link(s.url, "mở"))}</tr>`).join("");
    box.innerHTML = `
      <div class="space-y-4">
        ${freshness(true)}
        <div><h3 class="text-xs font-bold text-slate-800 mb-1.5">Điểm tin đã duyệt và đã thu hồi</h3>${tbl(["Mã", "Phiên bản", "Trạng thái", "Thời điểm", "Tiêu đề / lý do"], evRows + wdRows)}</div>
        <div><h3 class="text-xs font-bold text-slate-800 mb-1.5">Trạng thái nguồn ở lượt quét ${SNAP.slot}</h3>${tbl(["Nguồn", "Kết quả", "Kiểm tra lúc", "URL"], srcRows)}</div>
      </div>`;
  }

  window.GSATVM_NEWS = { renderStrip, renderNews, renderHistory };
})();
