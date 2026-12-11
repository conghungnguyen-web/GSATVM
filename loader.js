// =============================================================================
// GSATVM — nạp dữ liệu cho website (snapshot 1.2 / rules 1.1).
// Hai nguồn độc lập; lỗi nguồn này không chặn nguồn kia:
//   data/snapshot.json  Điểm thông tin đã duyệt (bộ điều phối xuất, schema 1.2)
//   data/macro.json     Số liệu định kỳ đã xác minh (giữ nguyên như bản trước)
// Snapshot: kiểm tra đúng schema 1.2 bằng chính bộ kiểm tra của bộ điều phối (contract_snapshot.js),
// rồi kiểm tra ngữ nghĩa (công thức S, mức, nguồn báo chí độc lập, sức khỏe nguồn, trạng thái).
// Sai schema/phiên bản → không hiển thị bản đó, dùng bản hợp lệ đã lưu trên trình duyệt (có cảnh báo).
// Mọi chuỗi từ snapshot được thoát & < > " ' ` trước khi vào HTML; URL chỉ nhận http/https.
// Không có chế độ dữ liệu giả lập trên trang công khai; không chứa khóa hay token.
// =============================================================================
(function () {
  "use strict";
  var SNAP_URL = "data/snapshot.json";
  var MACRO_URL = "data/macro.json";
  var SNAP_CACHE = "gsatvm_snapshot_v12", MACRO_CACHE = "gsatvm_macro_v1";
  var STALE_HOURS = 36, TIMEOUT_MS = 10000;
  var C = window.GSATVM_CONTRACT || null;

  function banner(html, tone) {
    var cls = { warn: "bg-amber-50 border-amber-300 text-amber-900", error: "bg-rose-50 border-rose-300 text-rose-900", info: "bg-slate-50 border-slate-200 text-slate-700" }[tone || "info"];
    var box = document.getElementById("snapshotBanner");
    if (!box) return;
    var d = document.createElement("div");
    d.className = "border rounded-lg px-3 py-2 text-xs sm:text-sm " + cls;
    d.setAttribute("role", tone === "error" ? "alert" : "status");
    d.innerHTML = html;
    box.appendChild(d);
  }

  // ---- Thoát ký tự và kiểm tra URL ----
  // esc: giữ nguyên hành vi bản trước cho số liệu định kỳ (app.js dùng chuỗi đã thoát < > ").
  function esc(s) { return String(s).replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  // escAll: cho dữ liệu snapshot do AI tổng hợp — thoát đủ & < > " ' `.
  function escAll(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/`/g, "&#96;"); }
  function isHttp(u) { return typeof u === "string" && /^https?:\/\/[^\s"'<>`\\]+$/i.test(u) && !/^https?:\/\/[^/]*@/i.test(u); }
  function sanitize(o, key, urlKeys, escFn) {
    escFn = escFn || esc;
    if (Array.isArray(o)) return o.map(function (v) { return sanitize(v, key, urlKeys, escFn); });
    if (o && typeof o === "object") {
      var out = {};
      Object.keys(o).forEach(function (k) { out[k] = sanitize(o[k], k, urlKeys, escFn); });
      return out;
    }
    if (typeof o === "string") {
      if (key === "url" || key === "limitUrl") {
        if (urlKeys && Object.prototype.hasOwnProperty.call(urlKeys, o)) return o; // khóa tra bảng urls của macro
        return isHttp(o) ? escFn(o) : "#";
      }
      return escFn(o);
    }
    return o;
  }
  function sanitizeMacro(m) {
    var urls = {};
    Object.keys(m.urls || {}).forEach(function (k) { urls[esc(k)] = isHttp(m.urls[k]) ? esc(m.urls[k]) : "#"; });
    var out = sanitize(Object.assign({}, m, { urls: {} }), "", urls);
    out.urls = urls;
    return out;
  }

  // ---- Kiểm tra ----
  var LEVELS = (C && C.rules.levels) || [];
  var W = (C && C.rules.weights) || { R: 5, M: 7, B: 4, P: 4 };
  function levelOf(S) { for (var i = 0; i < LEVELS.length; i++) if (S >= LEVELS[i].min && S <= LEVELS[i].max) return LEVELS[i].level; return null; }

  function checkMacro(m) {
    if (!m || typeof m !== "object" || !m.indicators || !Array.isArray(m.records) || !m.records.length || !m.sources || !m.urls || !m.meta)
      return { errs: ["Tệp số liệu định kỳ thiếu cấu trúc (indicators, records, sources, urls, meta)."] };
    var recs = m.records.filter(function (r) { return r && (r.verification === undefined || r.verification === "verified"); });
    return { errs: [], data: Object.assign({}, m, { records: recs }), dropped: m.records.length - recs.length };
  }

  function hostOf(u) { return String(u || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase(); }

  // Ngữ nghĩa từng điểm tin (sau khi cả snapshot đã đúng schema 1.2)
  function checkEvent(e) {
    var p = [], sc = e.scores;
    var S = W.R * sc.R + W.M * sc.M + W.B * sc.B + W.P * sc.P;
    if (S !== e.final_score) p.push("điểm tổng sai công thức 5R+7M+4B+4P");
    if (levelOf(e.final_score) !== e.materiality_band) p.push("mức không khớp điểm");
    if (sc.R === 0 || sc.M === 0) p.push("R hoặc M bằng 0 phải loại");
    if (e.final_score >= 80 && e.expert_required !== true) p.push("S ≥ 80 thiếu chuyển chuyên gia");
    if (!e.sources.some(function (s) { return isHttp(s.url); })) p.push("không có nguồn URL hợp lệ");
    var ids = {};
    e.sources.forEach(function (s) { if (ids[s.source_id]) p.push("source_id trùng"); ids[s.source_id] = s; });
    if (e.source_basis === "press_corroborated") {
      var srcs = e.press_check.source_ids.map(function (id) { return ids[id]; });
      if (srcs.some(function (s) { return !s || s.tier !== "secondary"; })) p.push("press_check trỏ sai nguồn");
      else {
        var og = {}, hs = {};
        srcs.forEach(function (s) { og[String(s.origin_group).toUpperCase()] = 1; hs[hostOf(s.url)] = 1; });
        if (Object.keys(og).length < 2 || Object.keys(hs).length < 2) p.push("nguồn báo chí không độc lập");
      }
    }
    return p;
  }

  function checkSnapshot(s) {
    if (!C) return { errs: ["Thiếu bộ kiểm tra hợp đồng (contract_snapshot.js)."] };
    if (!s || typeof s !== "object") return { errs: ["Tệp không phải đối tượng JSON."] };
    if (s.schema_version !== "1.2" || s.rules_version !== "1.1") return { errs: ["Phiên bản " + esc(s.schema_version) + "/" + esc(s.rules_version) + " không được chấp nhận (cần snapshot 1.2, quy tắc 1.1)."] };
    var se = C.validateSnapshotSchema(s);
    if (se.length) return { errs: ["Sai schema 1.2 (" + se.length + " lỗi, ví dụ: " + esc(se.slice(0, 3).join("; ")) + ")."] };
    var errs = [], h = s.source_health_summary;
    if (s.is_demo !== false) errs.push("Bản tin đánh dấu dữ liệu giả lập.");
    if (h.ok + h.error + h.blocked + h.not_checked !== h.total_sources || h.total_sources !== s.source_status.length) errs.push("Tổng hợp trạng thái nguồn không khớp danh sách nguồn.");
    if (s.status === "ok" && (h.error || h.blocked || h.not_checked || !h.total_sources)) errs.push("Trạng thái ok nhưng có nguồn lỗi/thiếu.");
    if (s.stale !== (s.status !== "ok")) errs.push("Cờ stale không khớp trạng thái lượt quét.");
    if (s.approved_count !== s.events.length) errs.push("approved_count khác số điểm tin.");
    var gen = Date.parse(s.generated_at), late = function (v) { return v && Date.parse(v) > gen; };
    if (late(s.last_success_at) || late(s.previous_snapshot_at) || (s.previous_snapshot_at && Date.parse(s.previous_snapshot_at) >= gen)) errs.push("Mốc thời gian trạng thái sau thời điểm tạo bản tin.");
    if (s.events.some(function (e) { return late(e.approved_at); }) || s.withdrawn.some(function (w) { return late(w.withdrawn_at); })) errs.push("Thời điểm duyệt/thu hồi sau thời điểm tạo bản tin.");
    if (errs.length) return { errs: errs };
    var dropped = [], wd = {};
    s.withdrawn.forEach(function (w) { wd[w.event_id] = 1; });
    var events = s.events.filter(function (e) {
      var p = checkEvent(e);
      if (wd[e.event_id]) p.push("đã thu hồi");
      if (p.length) dropped.push(e.event_id + ": " + p.join(", "));
      return !p.length;
    });
    return { errs: [], data: Object.assign({}, s, { events: events }), dropped: dropped };
  }

  // ---- Chuẩn hóa snapshot 1.2 sang dạng hiển thị (sau khi đã thoát ký tự) ----
  function normalize(s) {
    var events = s.events.map(function (e) {
      var ver = parseInt(String(e.version).slice(1), 10) || 1;
      return {
        event_id: e.event_id, version: ver, approved_at: e.approved_at, title: e.title,
        summary: e.public_summary || e.fact, fact: e.fact, scope: e.region === "VN" ? "VN" : "INTL",
        event_date: e.event_date, nature: e.nature || "fact", facts: e.facts || [], ai_inference: e.ai_inference || "",
        sources: e.sources.map(function (x) { return { url: x.url, name: x.name, published_date: x.published_date, tier: x.tier, cites: x.cites || "", origin_group: x.origin_group || "", locator: x.locator, evidence: x.evidence }; }),
        source_basis: e.source_basis, press_check: e.press_check || null,
        S: e.final_score, level: e.materiality_band, expert: e.expert_required === true,
        direction: e.direction, confidence: e.confidence,
        channels: e.channels.map(function (c) { return { code: c.code, direction: c.direction, mechanism: c.mechanism || "", watch: c.watch || "" }; }),
        horizon: e.horizon, scores: e.scores, macro_refs: e.macro_refs, limitations: e.limitations,
        rules_version: e.rules_version, source_version: e.source_version
      };
    });
    return {
      snapshot_id: s.snapshot_id, slot: s.slot, generated_at: s.generated_at, last_success_at: s.last_success_at,
      previous_snapshot_at: s.previous_snapshot_at, status: s.status, stale: s.stale, rules_version: s.rules_version,
      approved_count: s.approved_count, health: s.source_health_summary, source_status: s.source_status,
      events: events, withdrawn: s.withdrawn
    };
  }

  // ---- Tải có bộ nhớ đệm ----
  function cacheGet(k) { try { var t = localStorage.getItem(k); return t ? JSON.parse(t) : null; } catch (e) { return null; } }
  function cachePut(k, raw) { try { localStorage.setItem(k, JSON.stringify({ saved_at: new Date().toISOString(), raw: raw })); } catch (e) { /* bỏ qua */ } }
  function fetchText(url) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : null;
    return fetch(url + "?t=" + Date.now(), { cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  function parseWith(check, raw) {
    var j;
    try { j = JSON.parse(raw); } catch (e) { return { errs: ["Tệp không đúng định dạng JSON."] }; }
    return check(j);
  }
  function load(url, key, check) {
    function fromCache(reason) {
      var c = cacheGet(key);
      if (c && c.raw) { var r = parseWith(check, c.raw); if (!r.errs.length) return { res: r, fromCache: true, savedAt: c.saved_at, reason: reason }; }
      return { fail: reason + (c ? " Bản lưu trên trình duyệt cũng không hợp lệ." : "") };
    }
    return fetchText(url).then(function (raw) {
      var r = parseWith(check, raw);
      if (r.errs.length) return fromCache("Tệp không hợp lệ: " + r.errs.join(" "));
      cachePut(key, raw);
      return { res: r, fromCache: false };
    }, function (e) {
      return fromCache(e && e.name === "AbortError" ? "Quá thời gian chờ." : "Lỗi mạng hoặc thiếu tệp" + (e && e.message ? ": " + esc(e.message) : "") + ".");
    });
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error(src)); };
      document.body.appendChild(s);
    });
  }
  function fmt(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || ""); return m ? m[4] + ":" + m[5] + " " + m[3] + "/" + m[2] + "/" + m[1] : "—"; }

  function fallbackNav() {
    var ids = ["overview", "news", "details", "banking", "intl", "table"];
    function show(t) {
      ids.forEach(function (id) { var el = document.getElementById("view-" + id); if (el) el.classList.toggle("hidden", id !== t); });
      document.querySelectorAll("nav .tab-btn").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-tab") === t); });
      var N = window.GSATVM_NEWS;
      if (N) { if (t === "news") N.renderNews(); if (t === "overview") N.renderStrip(); if (t === "table") N.renderHistory(); }
    }
    document.querySelectorAll("nav .tab-btn").forEach(function (btn) { btn.addEventListener("click", function () { show(btn.getAttribute("data-tab")); }); });
    document.addEventListener("click", function (e) { var t = e.target.closest("[data-jump-tab]"); if (t) show(t.getAttribute("data-jump-tab")); });
    show("overview");
  }

  function go() {
    Promise.all([load(SNAP_URL, SNAP_CACHE, checkSnapshot), load(MACRO_URL, MACRO_CACHE, checkMacro)]).then(function (r) {
      var sn = r[0], mc = r[1];
      if (sn.res) {
        var s = normalize(sanitize(sn.res.data, "", null, escAll));
        s.from_cache = !!sn.fromCache; s.cache_saved_at = sn.savedAt || null;
        s.age_hours = (Date.now() - new Date(sn.res.data.generated_at)) / 3600000;
        s.too_old = s.age_hours > STALE_HOURS;
        window.GSATVM_SNAPSHOT = s;
        if (sn.fromCache) banner("Không tải được bản tin Điểm thông tin mới (" + escAll(sn.reason) + "). Đang hiển thị bản hợp lệ đã lưu trên trình duyệt lúc " + fmt(sn.savedAt) + "; bản tin tạo lúc " + fmt(s.generated_at) + " — <strong>không phải tin mới</strong>.", "warn");
        else if (s.too_old) banner("Bản tin Điểm thông tin tạo lúc " + fmt(s.generated_at) + ", đã quá " + STALE_HOURS + " giờ chưa cập nhật.", "warn");
        if (sn.res.dropped.length) banner("Đã ẩn " + sn.res.dropped.length + " điểm tin không đạt kiểm tra: " + escAll(sn.res.dropped.join("; ")) + ".", "warn");
      } else {
        window.GSATVM_SNAPSHOT = null;
        banner("<strong>Chưa hiển thị được Điểm thông tin.</strong> " + sn.fail + " Số liệu định kỳ vẫn dùng bình thường.", "error");
      }
      if (mc.res) {
        window.GSATVM_DATA = sanitizeMacro(mc.res.data);
        if (mc.fromCache) banner("Không tải được số liệu định kỳ mới (" + esc(mc.reason) + "). Đang dùng bản đã lưu lúc " + fmt(mc.savedAt) + ".", "warn");
      }
      window.GSATVM_LOAD = { snapshot: sn.res ? (sn.fromCache ? "cache" : "ok") : "fail", macro: mc.res ? (mc.fromCache ? "cache" : "ok") : "fail" };
      var chain = loadScript("news.js");
      if (mc.res) return chain.then(function () { return loadScript("app.js"); });
      banner("<strong>Không hiển thị được số liệu định kỳ.</strong> " + mc.fail + " <button type=\"button\" class=\"underline ml-1\" onclick=\"location.reload()\">Tải lại</button>", "error");
      return chain.then(fallbackNav);
    }).catch(function (e) { banner("Không tải được mã trang (" + esc(e.message) + ").", "error"); fallbackNav(); });
  }

  if (window.GSATVM_LOADER_LIB_ONLY) { window.GSATVM_LIB = { esc: esc, escAll: escAll, isHttp: isHttp, sanitize: sanitize, sanitizeMacro: sanitizeMacro, checkSnapshot: checkSnapshot }; return; }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
