// GSATVM — Phần I (thông tin định kỳ) và điều hướng. Nạp sau loader trong index.html.
(function () {
    // =========================================================================
    // 1. DỮ LIỆU: đọc từ data/macro.json — nguồn duy nhất cho mọi con số định kỳ trên trang.
    //    Tệp index.html chỉ chứa cách trình bày; không gõ tay con số ở đây.
    // =========================================================================
    // Dữ liệu do loader.js nạp từ data/macro.json (đã kiểm tra cấu trúc và thoát ký tự HTML).
    const D = window.GSATVM_DATA || null;
    const META = D ? D.meta : { collected: "—", checked: "—", timezone: "" };
    const T = D ? D.targets : { cpiAvg: 4.5, credit: 15, gdp: 10 };
    const COLLECTION_TIME = `${META.collected} ${META.timezone}`.trim();
    const URLS = D ? D.urls : {};
    const resolveUrl = v => (typeof v === "string" && Object.prototype.hasOwnProperty.call(URLS, v)) ? URLS[v] : v;
    function resolveDeep(o) {
      if (Array.isArray(o)) return o.map(resolveDeep);
      if (o && typeof o === "object") {
        const out = {};
        for (const [k, v] of Object.entries(o)) out[k] = (k === "url" || k === "limitUrl") ? resolveUrl(v) : resolveDeep(v);
        return out;
      }
      return o;
    }
    const SRC = D ? resolveDeep(D.sources) : {};
    const INDICATORS = D ? D.indicators : {};
    const RECORDS = D ? D.records.map(r => {
      const s = SRC[r.src] || {};
      return { ...r, org: s.short || "", pubDate: s.date || "", url: s.url || "", srcType: s.type || "", collectedAt: COLLECTION_TIME };
    }) : [];
    const REVISIONS = D ? resolveDeep(D.revisions) : [];
    const SOURCES = D ? resolveDeep(D.sourceList).map(s => ({ ...s, lastChecked: COLLECTION_TIME })) : [];
    const BANK_REGS = D ? resolveDeep(D.bankRegs) : [];
    const BASEL_ROADMAP = D ? resolveDeep(D.baselRoadmap) : { dates: [], rows: [] };
    const BANK_LINKS = D ? resolveDeep(D.bankLinks) : [];
    const BANK_RATIO_CFG = D ? resolveDeep(D.bankRatios) : [];
    const INTL_FORECASTS = D ? resolveDeep(D.intlForecasts) : [];
    const INTL_TOPICS = D ? D.intlTopics : [];
    const INTL_MATRIX = D ? resolveDeep(D.intlMatrix) : {};
    const INTL_RATINGS = D ? resolveDeep(D.intlRatings) : [];
    const INTL_ORGS = D ? resolveDeep(D.intlOrgs) : [];

    // Chuỗi dữ liệu đã được thoát ký tự HTML khi nạp; khi đưa vào textContent, CSV, clipboard hay nhãn biểu đồ thì giải lại.
    function unesc(s) { return String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"); }
    // Chống chèn công thức khi mở CSV bằng Excel (=, +, -, @, tab, CR ở đầu ô văn bản)
    function csvSafe(v) { const t = unesc(v ?? ""); return /^[=+\-@\t\r]/.test(t) ? "'" + t : t; }

    // ---- Truy xuất bản ghi: mọi con số hiển thị đi qua các hàm dưới đây ----
    const MISSING = new Set();
    const _byKey = new Map(RECORDS.map(r => [r.code + "|" + r.period, r]));
    // R: bản ghi đúng mã và kỳ; L: bản ghi mới nhất (k = 1 là kỳ liền trước...)
    function R(code, period) {
      const r = _byKey.get(code + "|" + period);
      if (!r) MISSING.add(code + "|" + period);
      return r || null;
    }
    function L(code, k = 0) {
      const s = getSeries(code, "all").filter(r => r.value !== null);
      const r = s[s.length - 1 - k];
      if (!r) MISSING.add(code + "|mới nhất-" + k);
      return r || null;
    }
    // fv: giá trị đúng độ chính xác của nguồn. Tùy chọn: sign (+/−), abs, scale (chia), dp, plain (văn bản thuần)
    function fv(r, o = {}) {
      if (!r || r.value === null || r.value === undefined) return o.plain ? "[thiếu số liệu]" : '<span class="text-rose-700 font-semibold" title="Thiếu bản ghi trong data.js">⚠</span>';
      const v = r.value / (o.scale || 1);
      const dp = o.dp !== undefined ? o.dp : (r.dp !== undefined ? r.dp : 2);
      const minus = o.plain ? "-" : "−";
      const sg = o.abs ? "" : (v < 0 ? minus : (o.sign && v > 0 ? "+" : ""));
      return sg + Math.abs(v).toLocaleString("vi-VN", { minimumFractionDigits: dp, maximumFractionDigits: dp });
    }
    // dv: chênh lệch hai bản ghi (điểm %), luôn có dấu
    function dv(a, b, o = {}) {
      if (!a || !b) return o.plain ? "[thiếu]" : "⚠";
      return fv({ value: a.value - b.value, dp: Math.max(a.dp || 0, b.dp || 0) }, { ...o, sign: true });
    }
    function fnum(v, dp, o = {}) { return fv({ value: v, dp }, o); }
    // pl: tên kỳ. long: "quý III/2026", "tháng 11/2026", "11 tháng 2026"; short: "Q3/2026", "T11/2026", "30/11"
    function pl(p, style = "long") {
      let m;
      if ((m = p.match(/^Q([1-4])\/(\d{4})$/))) return style === "long" ? `quý ${["I", "II", "III", "IV"][m[1] - 1]}/${m[2]}` : p;
      if ((m = p.match(/^(\d{1,2})T\/(\d{4})$/))) return style === "long" ? `${m[1]} tháng ${m[2]}` : p;
      if ((m = p.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return style === "long" ? p : `${m[1]}/${m[2]}`;
      if ((m = p.match(/^(\d{1,2})\/(\d{4})$/))) return style === "long" ? `tháng ${+m[1]}/${m[2]}` : `T${+m[1]}/${m[2]}`;
      if ((m = p.match(/^Năm (\d{4})$/))) return style === "long" ? `năm ${m[1]}` : m[1];
      return p;
    }
    const pp = (r, style) => r ? pl(r.period, style) : "⚠";
    const cap = t => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
    const sameYearPrev = r => r ? r.period.replace(/(\d{4})$/, y => String(+y - 1)) : "";
    // Nguồn của một bản ghi: nhãn trích dẫn (cite) và thông tin cho thẻ
    function cr(r, role) { return r ? cite(r.src, role) : ""; }
    function srcInfo(r) { const s = r ? (SRC[r.src] || {}) : {}; return { org: s.short || "⚠", date: s.date || "", url: s.url || "#" }; }
    function srcPlain(r) { const s = srcInfo(r); return `(Nguồn: ${s.org}, ${s.date})`; }
    // qEnd: bản ghi cuối quý gần nhất trước bản ghi "before" (dùng làm mốc so sánh)
    function qEnd(code, before) {
      const s = getSeries(code, "all").filter(r => r.value !== null && /^(3[01])\/(03|06|09|12)\/\d{4}$/.test(r.period) && (!before || periodEnd(r.period) < periodEnd(before.period)));
      return s.length ? s[s.length - 1] : null;
    }
    const tbWord = r => r && r.value < 0 ? "nhập siêu" : "xuất siêu";
    const toWord = (a, b) => a && b && a.value < b.value ? "xuống" : "lên";
    const upDown = (a, b) => a && b && a.value < b.value ? "giảm" : "tăng";
    const fc = org => INTL_FORECASTS.find(f => f.org === org) || null;
    const rating = ag => INTL_RATINGS.find(x => x.agency.startsWith(ag)) || null;
    const fcv = (f, k) => f && f[k] !== null && f[k] !== undefined ? (f.approx ? "~" : "") + fnum(f[k], 1) : "—";

    // ---- Thẻ chỉ tiêu tab Kinh tế vĩ mô: dựng từ bản ghi mới nhất ----
    function buildKpiCards() {
      const g = L("GDP_YOY_Q"), gp = L("GDP_YOY_Q", 1), gc = L("GDP_YOY_CUM");
      const c = L("CPI_YOY_M"), cp = L("CPI_YOY_M", 1), cm = c && R("CPI_MOM_M", c.period), ca = L("CPI_YTD_AVG");
      const k = L("CORE_INF_YTD"), kp = L("CORE_INF_YTD", 1), ky = L("CORE_INF_YOY_M"), km = ky && R("CORE_INF_MOM_M", ky.period);
      const i = L("IIP_YOY_M"), ip = L("IIP_YOY_M", 1), ic = L("IIP_YOY_CUM");
      const rm = L("RETAIL_YOY_M"), rc = L("RETAIL_YOY_CUM"), rv = rc && R("RETAIL_VAL_CUM", rc.period), rr = rc && R("RETAIL_REAL_CUM", rc.period);
      const t = L("TRADE_BAL_M"), tp = L("TRADE_BAL_M", 1), tc = L("TRADE_BAL_CUM");
      const fr = L("FDI_REG_CUM"), fd = fr && R("FDI_DISB_CUM", fr.period), fry = fr && R("FDI_REG_YOY", fr.period), fdy = fd && R("FDI_DISB_YOY", fd.period);
      const x = L("FX_CENTRAL"), xn = (x && x.note ? x.note : "").split(";").map(s => s.trim());
      return [
        { title: "Tăng trưởng GDP (Quý)", group: "growth", rec: g, accent: "border-t-blue-900",
          value: `${fv(g, { sign: 1 })}%`, period: cap(pp(g)),
          prev: `${pp(gp, "short")}: ${fv(gp, { sign: 1 })}% (${dv(g, gp)} đpt)`, sub: `Lũy kế ${pp(gc, "short")}: ${fv(gc, { sign: 1 })}% YoY` },
        { title: "Chỉ số giá tiêu dùng (CPI)", group: "inflation", rec: c, accent: "border-t-emerald-700",
          value: `${fv(c, { sign: 1 })}%`, period: `${cap(pp(c))} (YoY)`,
          prev: `${pp(cp, "short")}: ${fv(cp, { sign: 1 })}% (${dv(c, cp)} đpt)`, sub: `MoM: ${fv(cm, { sign: 1 })}% • Bình quân ${pp(ca, "short")}: ${fv(ca, { sign: 1 })}%` },
        { title: "Lạm phát cơ bản", group: "inflation", rec: k, accent: "border-t-teal-700",
          value: `${fv(k, { sign: 1 })}%`, period: `Bình quân ${pp(k, "short")}`,
          prev: `${pp(kp, "short")}: ${fv(kp, { sign: 1 })}% (${dv(k, kp)} đpt)`, sub: `Riêng ${pp(ky, "short")}: ${fv(ky, { sign: 1 })}% YoY (${fv(km, { sign: 1 })}% MoM)` },
        { title: "Sản xuất công nghiệp (IIP)", group: "growth", rec: i, accent: "border-t-indigo-800",
          value: `${fv(i, { sign: 1 })}%`, period: `${cap(pp(i))} (YoY)`,
          prev: `${pp(ip, "short")}: ${fv(ip, { sign: 1 })}% (${dv(i, ip)} đpt)`, sub: `Lũy kế ${pp(ic, "short")}: ${fv(ic, { sign: 1 })}%${ic && ic.note ? ` (${ic.note.charAt(0).toLowerCase() + ic.note.slice(1)})` : ""}` },
        { title: "Tổng mức bán lẻ & DV", group: "growth", rec: rm, accent: "border-t-sky-700",
          value: `${fv(rm, { sign: 1 })}%`, period: `${cap(pp(rm))} (YoY danh nghĩa)`,
          prev: `Lũy kế ${pp(rc, "short")}: ${fv(rc, { sign: 1 })}% (${fv(rv)} nghìn tỷ đồng)`, sub: `Loại trừ giá ${pp(rr, "short")}: ${fv(rr, { sign: 1 })}%` },
        { title: "Cán cân thương mại", group: "trade", rec: t, accent: "border-t-amber-600",
          value: `${fv(t, { sign: 1 })} tỷ USD`, period: `${cap(pp(t))} (${cap(tbWord(t))})`,
          prev: `${pp(tp, "short")}: ${fv(tp, { sign: 1 })} tỷ USD`, sub: `Lũy kế ${pp(tc, "short")}: ${fv(tc, { sign: 1 })} tỷ USD (${tbWord(tc)})` },
        { title: `Vốn FDI (${pp(fr)})`, group: "trade", rec: fr, accent: "border-t-cyan-700",
          value: `${fv(fr)} / ${fv(fd)}`, period: "Đăng ký / Thực hiện (tỷ USD)",
          prev: `Đăng ký ${fv(fry, { sign: 1 })}% • Thực hiện ${fv(fdy, { sign: 1 })}% YoY`, sub: "Tách riêng hai chuỗi (không cộng gộp)" },
        { title: "Tỷ giá trung tâm VND/USD", group: "trade", rec: x, accent: "border-t-slate-700",
          value: fv(x), period: `Ngày ${pp(x)}`, prev: xn[0] || "", sub: cap(xn.slice(1).join("; ")) }
      ].map(card => ({ ...card, status: card.rec ? card.rec.status : "Chưa xác minh", ...(() => { const s = srcInfo(card.rec); return { org: s.org, url: s.url, date: s.date }; })() }));
    }

    // ---- Thẻ chỉ tiêu tab Ngân hàng ----
    function buildBankKpis() {
      const c = L("CREDIT_YTD"), c1 = L("CREDIT_YTD", 1), c2 = qEnd("CREDIT_YTD", c1);
      const d = L("DEPOSIT_YTD"), dOut = d && R("DEPOSIT_OUTST", d.period), cSame = d && R("CREDIT_YTD", d.period);
      const ta = L("TA_SYS"), taY = ta && R("TA_SYS_YTD", ta.period), cc = ta && R("CHARTER_CAP", ta.period), ccY = ta && R("CHARTER_CAP_YTD", ta.period);
      const n = L("NPL_EX5"), nAll = L("NPL_ONBS"), nG = n && R("NPL_GROSS", n.period);
      const ldr = L("LDR_SYS"), sm = ldr && R("SMLR_SYS", ldr.period);
      const dr = L("DEP_RATE_NEW"), drc = dr && R("DEP_RATE_NEW_CHG", dr.period);
      const on = L("IB_ON"), ow = on && R("OMO_NET_WEEK", on.period), od = on && R("OMO_NET_DAY", on.period);
      const re = L("RE_SHARE"), reN = re && R("RE_NPL", re.period), reO = re && R("RE_OWNUSE", re.period);
      const smCfg = BANK_RATIO_CFG.find(x => x.code === "SMLR_SYS");
      return [
        { title: "Tăng trưởng tín dụng", rec: c, accent: "border-t-blue-900", value: `${fv(c, { sign: 1 })}%`, period: `Đến ${pp(c)}, so với cuối năm trước`,
          sub: `${pp(c2, "short")}: ${fv(c2, { sign: 1 })}%${c2 && R("CREDIT_OUTST", c2.period) ? ` (${fv(R("CREDIT_OUTST", c2.period))} triệu tỷ)` : ""} • ${pp(c1, "short")}: ${fv(c1, { sign: 1 })}%` },
        { title: "Tăng trưởng huy động vốn", rec: d, accent: "border-t-sky-700", value: `${fv(d, { sign: 1 })}%`, period: `Đến ${pp(d)}, so với cuối năm trước`,
          sub: `${cap(`${dOut && dOut.qual ? dOut.qual + " " : ""}${fv(dOut)}`)} triệu tỷ đồng; tín dụng cùng ngày ${fv(cSame, { sign: 1 })}%` },
        { title: "Tổng tài sản hệ thống TCTD", rec: ta, accent: "border-t-indigo-800", value: `${fv(ta, { scale: 1000, dp: 2 })} triệu tỷ`, period: `Tại ${pp(ta)}`,
          sub: `${fv(taY, { sign: 1 })}% so cuối năm trước • Vốn điều lệ ${fv(cc, { scale: 1000, dp: 2 })} triệu tỷ (${fv(ccY, { sign: 1 })}%)` },
        { title: "Nợ xấu nội bảng", rec: n, accent: "border-t-rose-700", value: `${fv(n)}%`, period: `${pp(n)}, loại trừ 5 NH đặc biệt`,
          sub: `Toàn hệ thống ${fv(nAll)}% (${pp(nAll, "short")}) • Nợ xấu gộp ${fv(nG)}% (${pp(nG, "short")})` },
        { title: "LDR toàn hệ thống", rec: ldr, accent: "border-t-teal-700", value: `${fv(ldr)}%`, period: `Tại ${pp(ldr)}`,
          sub: `Vốn ngắn hạn cho vay trung, dài hạn: ${fv(sm)}% (trần ${smCfg ? smCfg.limit : "⚠"}%)` },
        { title: "Lãi suất tiền gửi bình quân (mới)", rec: dr, accent: "border-t-amber-600", value: `${fv(dr)}%`, period: `Giao dịch phát sinh mới, ${pp(dr)}`,
          sub: `${fv(drc, { sign: 1 })} điểm % so cuối năm trước` },
        { title: "Liên ngân hàng & OMO", rec: on, accent: "border-t-slate-700", value: `${fv(on)}%`, period: `Lãi suất qua đêm, ${pp(on)}`,
          sub: `${ow && ow.value < 0 ? "Hút" : "Bơm"} ròng OMO ${fv(ow, { abs: 1 })} tỷ đồng (${ow && ow.note ? ow.note.replace(/^(Bơm|Hút) ròng /, "") : ""}); phiên ${pp(od, "short")}: ${fv(od, { abs: 1 })} tỷ đồng` },
        { title: "Tín dụng bất động sản", rec: re, accent: "border-t-cyan-700", value: `${fv(re)}%`, period: `Tỷ trọng trong tổng dư nợ, ${pp(re)}`,
          sub: `Nợ xấu tín dụng BĐS ${fv(reN)}%; nhu cầu tự sử dụng chiếm ${fv(reO)}%` }
      ].map(card => ({ ...card, status: card.rec ? card.rec.status : "Chưa xác minh", src: srcInfo(card.rec).org, url: srcInfo(card.rec).url }));
    }

    // ---- Lãi suất điều hành & thị trường ----
    const BANK_RATES_TEXT = {
      basisDoc: "Quyết định 1123/QĐ-NHNN ngày 16/06/2023, hiệu lực 19/06/2023",
      confirm: { text: "NHNN tiếp tục giữ nguyên các mức lãi suất điều hành (họp báo quý III/2026, 07/10/2026)", src: "sbvQ3rates" }
    };
    function buildBankRates() {
      const policy = [["Lãi suất tái cấp vốn", L("POLICY_REFI")], ["Lãi suất tái chiết khấu", L("POLICY_REDISC")], ["Cho vay qua đêm trong TTĐT liên NH và bù đắp thiếu hụt vốn trong TTBT", L("POLICY_ON")]];
      const omo = L("OMO_RATE"), on = L("IB_ON"), w1 = on && R("IB_1W", on.period), m1 = on && R("IB_1M", on.period), dr = L("DEP_RATE_NEW"), drc = dr && R("DEP_RATE_NEW_CHG", dr.period);
      return {
        policy, basisRec: policy[0][1],
        market: [
          { name: "OMO kênh cầm cố", rec: omo, note: omo && omo.note ? omo.note : "" },
          { name: "Liên ngân hàng qua đêm", rec: on, note: `${pp(on)}; 1 tuần ${fv(w1)}%, 1 tháng ${fv(m1)}%` },
          { name: "Tiền gửi bình quân, giao dịch mới", rec: dr, note: `${pp(dr)}; ${upDown(drc, { value: 0 })} ${fv(drc, { abs: 1 })} điểm % so cuối năm trước` }
        ]
      };
    }

    // ---- Chỉ tiêu theo dõi chính (Phần I): con số và câu diễn biến sinh từ bản ghi.
    // D09: không gán sẵn mức tín hiệu khi chưa có bộ ngưỡng định lượng được phê duyệt.
    // Quy tắc: "detail" diễn giải chính con số ở "value" (diễn biến qua các kỳ, so với ngưỡng), sau đó mới đến đánh giá.
    function buildRiskSignals() {
      // Tăng trưởng
      const g = L("GDP_YOY_Q"), gq = g ? getSeries("GDP_YOY_Q", "all").filter(r => r.year === g.year && r !== g) : [];
      const gy = g && R("GDP_YOY_Q", sameYearPrev(g));
      const gLast = gq[gq.length - 1];
      const gTxt = gq.length
        ? `${gLast && g.value >= gLast.value ? "Tăng tốc" : "Chậm lại"} từ ${gq.map(q => `${pl(q.period).replace(/\/\d{4}$/, "")} (${fv(q)}%)`).join(" và ")} ${cr(gLast)}; `
        : "";
      // Lạm phát
      const a = L("CPI_YTD_AVG"), ap = L("CPI_YTD_AVG", 1), core = L("CORE_INF_YTD");
      const gap = a ? Math.abs(T.cpiAvg - a.value) : 0;
      // Tín dụng
      const c = L("CREDIT_YTD"), c1 = L("CREDIT_YTD", 1), c2 = qEnd("CREDIT_YTD", c1);
      const dep = L("DEPOSIT_YTD"), cAtDep = dep && R("CREDIT_YTD", dep.period);
      // Thanh khoản
      const w = L("OMO_NET_WEEK"), od = w && R("OMO_NET_DAY", w.period), on = w && R("IB_ON", w.period);
      // Nợ xấu
      const n = L("NPL_EX5"), n1 = L("NPL_EX5", 1), n2 = L("NPL_EX5", 2);
      const nTrend = n && n1 && n2 ? (n2.value < n1.value && n1.value < n.value ? "Tăng qua ba kỳ công bố liên tiếp" : n2.value > n1.value && n1.value > n.value ? "Giảm qua ba kỳ công bố liên tiếp" : "Biến động qua ba kỳ công bố") : "Chưa đủ ba kỳ số liệu";
      // BĐS
      const re = L("RE_SHARE"), reN = re && R("RE_NPL", re.period), reO = re && R("RE_OWNUSE", re.period);
      // Đối ngoại
      const tc = L("TRADE_BAL_CUM"), tpy = tc && R("TRADE_BAL_CUM", sameYearPrev(tc)), tm = L("TRADE_BAL_M"), fx = L("FX_CENTRAL");
      const flip = tc && tpy && Math.sign(tc.value) !== Math.sign(tpy.value);
      // Xếp hạng
      const md = rating("Moody");
      return [
        { area: "Tăng trưởng & quá nóng", value: `GDP ${pp(g)}: ${fv(g, { sign: 1 })}%`, vrec: g,
          detail: `${gTxt}cùng kỳ ${g ? g.year - 1 : ""} tăng ${fv(gy)}% ${cr(gy)}. IMF: hoạt động kinh tế vượt mức tiềm năng ${cite("imf", "danhgia")}.`, tab: "details", group: "growth" },
        { area: "Lạm phát", value: `CPI bình quân ${pp(a, "short").replace("/" + (a ? a.year : ""), "")}: ${fv(a, { sign: 1 })}%`, vrec: a,
          detail: `${cap(upDown(a, ap))} từ ${fv(ap)}% của ${pp(ap)} ${cr(ap)}, ${a && a.value < T.cpiAvg ? "dưới" : "trên"} mục tiêu ${fnum(T.cpiAvg, 1)}%; lạm phát cơ bản bình quân ${fv(core)}% ${cr(core)}. IMF (13/11) dự báo lạm phát 2026–2027 vượt mục tiêu ${cite("imf", "danhgia")}.`, tab: "details", group: "inflation" },
        { area: "Tăng trưởng tín dụng", value: `${fv(c, { sign: 1 })}% so cuối năm trước (${pp(c, "short")})`, vrec: c,
          detail: `${cap(upDown(c, c1))} từ ${fv(c2)}% (${pp(c2, "short")}) ${cr(c2)} và ${fv(c1)}% (${pp(c1, "short")}) ${cr(c1)}; ${c && c.value < T.credit ? "dưới" : "vượt"} mức khoảng ${T.credit}% cả năm mà IMF đề nghị ${cite("imf", "danhgia")}. Cùng ngày ${pp(dep, "short")}: tín dụng tăng ${fv(cAtDep)}%, huy động ${fv(dep)}% ${cr(dep)}. AMRO: tỷ lệ tín dụng/GDP đã ở mức cao ${cite("amroBlog", "danhgia")}.`, tab: "banking" },
        { area: "Thanh khoản & nguồn vốn", value: `${w && w.value < 0 ? "Hút" : "Bơm"} ròng ${fv(w, { abs: 1 })} tỷ đồng`, vrec: w,
          detail: `${w && w.note ? w.note : ""} qua OMO; riêng phiên ${pp(od, "short")}: ${fv(od, { abs: 1 })} tỷ đồng${od && od.note ? `, ${od.note.charAt(0).toLowerCase() + od.note.slice(1)}` : ""}; lãi suất qua đêm ${fv(on)}% ngày ${pp(on, "short")} ${cr(on)}. AMRO: tín dụng tăng kéo dài đã làm căng thanh khoản ${cite("amroBlog", "danhgia")}.`, tab: "banking" },
        { area: "Chất lượng tài sản", value: `Nợ xấu ${fv(n)}% (${pp(n, "short")})`, vrec: n,
          detail: `Tỷ lệ nợ xấu nội bảng loại trừ 5 NH đặc biệt; ${upDown(n, n1)} từ ${fv(n2)}% (${pp(n2, "short")}) ${cr(n2)} và ${fv(n1)}% (${pp(n1, "short")}) ${cr(n1)}.`, tab: "banking" },
        { area: "Bất động sản", value: `${fv(re)}% tổng dư nợ (${pp(re, "short")})`, vrec: re,
          detail: `Tỷ trọng tín dụng BĐS trong tổng dư nợ; trong đó cho vay nhu cầu tự sử dụng ${fv(reO)}%, nợ xấu tín dụng BĐS ${fv(reN)}% ${cr(re)}. AMRO khuyến nghị tăng cường giám sát an toàn vĩ mô với BĐS và cho vay hộ gia đình ${cite("amroBlog", "danhgia")}.`, tab: "banking" },
        { area: "Đối ngoại & tỷ giá", value: `${cap(tbWord(tc))} ${fv(tc, { abs: 1 })} tỷ USD (${pp(tc, "short").replace(/\/\d{4}$/, "")})`, vrec: tc,
          detail: `${flip ? "Đảo chiều so với" : "Cùng kỳ năm trước:"} ${tbWord(tpy)} ${fv(tpy, { abs: 1 })} tỷ USD cùng kỳ ${tpy ? tpy.year : ""}; riêng ${pp(tm)} ${tbWord(tm)} ${fv(tm, { abs: 1 })} tỷ USD ${cr(tm)}. Tỷ giá trung tâm ${fv(fx)} VND/USD ngày ${pp(fx, "short")}${fx && /cao nhất/.test(fx.note || "") ? ", cao nhất từ trước đến nay" : ""} ${cr(fx)}. IMF: cán cân vãng lai chuyển sang thâm hụt ${cite("imf", "danhgia")}.`, tab: "details", group: "trade" },
        { area: "Đánh giá bên ngoài", value: md ? `Moody's ${md.rating}${md.change === "up" ? " ↑" : md.change === "down" ? " ↓" : ""} (${md.date.slice(0, 5)})` : "⚠", vsrc: "moodys",
          detail: md ? `${md.change === "up" ? "Nâng" : md.change === "down" ? "Hạ" : "Giữ"} ${md.prev ? `từ ${md.prev}` : ""}, triển vọng ${md.outlook.toLowerCase()}; còn cách hạng đầu tư ${md.notches} bậc, do điểm yếu khu vực ngân hàng ${cite("moodys")}.` : "", tab: "intl" }
      ];
    }

    // ---- Ba cột chỉ tiêu ----
    function buildPillars() {
      const fcRow = (label, org, key) => { const f = fc(org); return [label, `${fcv(f, "gdp26")}%${org === "IMF" ? ` / ${fcv(f, "gdp27")}%` : ""}`, key]; };
      const rt = ag => { const x = rating(ag); return x ? x.rating : "⚠"; };
      const g = L("GDP_YOY_Q"), c = L("CPI_YOY_M"), a = L("CPI_YTD_AVG"), i = L("IIP_YOY_M"), tc = L("TRADE_BAL_CUM");
      const cr_ = L("CREDIT_YTD"), d = L("DEPOSIT_YTD"), n = L("NPL_EX5"), ldr = L("LDR_SYS"), on = L("IB_ON");
      return [
        { title: "Kinh tế vĩ mô", tab: "details", color: "border-t-blue-900", rows: [
          [`GDP ${pp(g)}`, `${fv(g, { sign: 1 })}%`, g], [`CPI ${pp(c)} (YoY)`, `${fv(c, { sign: 1 })}%`, c], [`CPI bình quân ${pp(a, "short")}`, `${fv(a, { sign: 1 })}%`, a],
          [`IIP ${pp(i)} (YoY)`, `${fv(i, { sign: 1 })}%`, i], [`Cán cân TM lũy kế ${pp(tc, "short")}`, `${fv(tc)} tỷ USD`, tc] ] },
        { title: "Hệ thống ngân hàng", tab: "banking", color: "border-t-teal-700", rows: [
          [`Tín dụng đến ${pp(cr_, "short")}`, `${fv(cr_, { sign: 1 })}%`, cr_], [`Huy động đến ${pp(d, "short")}`, `${fv(d, { sign: 1 })}%`, d],
          [`Nợ xấu (loại trừ 5 NH), ${pp(n, "short")}`, `${fv(n)}%`, n], [`LDR toàn hệ thống, ${pp(ldr, "short")}`, `${fv(ldr)}%`, ldr], [`Liên NH qua đêm ${pp(on, "short")}`, `${fv(on)}%`, on] ] },
        { title: "Đánh giá quốc tế", tab: "intl", color: "border-t-amber-600", rows: [
          fcRow("IMF: GDP 2026 / 2027", "IMF", "imf"), fcRow("ADB: GDP 2026", "ADB", "adb"), fcRow("AMRO: GDP 2026", "AMRO", "amroBlog"), fcRow("World Bank: GDP 2026", "World Bank", "wb"),
          ["Moody's", rt("Moody"), "moodys"], ["S&P", rt("S&P"), "sp"], ["Fitch", rt("Fitch"), "fitch"] ] }
      ];
    }

    // ---- Nhận định tổng hợp: dữ kiện sinh từ bản ghi; đánh giá là nội dung đã duyệt ----
    function buildCommentary() {
      const g = L("GDP_YOY_Q"), gq = g ? getSeries("GDP_YOY_Q", "all").filter(r => r.year === g.year && r !== g) : [], gc = L("GDP_YOY_CUM");
      const i = L("IIP_YOY_M"), ic = L("IIP_YOY_CUM"), rm = L("RETAIL_YOY_M");
      const c = L("CPI_YOY_M"), cp = L("CPI_YOY_M", 1), cm = c && R("CPI_MOM_M", c.period), a = L("CPI_YTD_AVG"), k = L("CORE_INF_YTD");
      const tm = L("TRADE_BAL_M"), tc = L("TRADE_BAL_CUM"), fr = L("FDI_REG_CUM"), fd = fr && R("FDI_DISB_CUM", fr.period), fry = fr && R("FDI_REG_YOY", fr.period), fdy = fd && R("FDI_DISB_YOY", fd.period), fx = L("FX_CENTRAL");
      const cr_ = L("CREDIT_YTD"), dep = L("DEPOSIT_YTD"), cAtDep = dep && R("CREDIT_YTD", dep.period), on = L("IB_ON"), w = on && R("OMO_NET_WEEK", on.period);
      const n = L("NPL_EX5"), nOld = getSeries("NPL_EX5", "all")[0], nAll = L("NPL_ONBS"), nAllOld = getSeries("NPL_ONBS", "all")[0], re = L("RE_SHARE"), reN = re && R("RE_NPL", re.period);
      const fI = fc("IMF"), fA = fc("ADB"), fM = fc("AMRO"), fW = fc("World Bank"), md = rating("Moody"), sp = rating("S&P"), ft = rating("Fitch");
      return [
        { tag: "Tăng trưởng thực",
          fact: `GDP ${pp(g)} ước tăng ${fv(g)}%${gq.length ? ` (${gq.map(q => `${pl(q.period).replace(/\/\d{4}$/, "")}: ${fv(q)}%`).join(", ")})` : ""}; ${pp(gc)} tăng ${fv(gc)}% ${cr(g)}. IIP ${pp(i)} tăng ${fv(i)}%, ${pp(ic)} tăng ${fv(ic)}%; bán lẻ ${pp(rm)} tăng ${fv(rm)}% (danh nghĩa) ${cr(i)}.`,
          assessment: `IMF: hoạt động kinh tế vượt mức tiềm năng ${cite("imf", "danhgia")}.` },
        { tag: "Lạm phát",
          fact: `CPI ${pp(c)} ${upDown(cm, { value: 0 })} ${fv(cm, { abs: 1 })}% so tháng trước, tăng ${fv(c)}% so cùng kỳ (${pp(cp)}: ${fv(cp)}%); bình quân ${pp(a)} tăng ${fv(a)}%, ${a && a.value < T.cpiAvg ? "dưới" : "trên"} mục tiêu ${fnum(T.cpiAvg, 1)}%; lạm phát cơ bản bình quân ${fv(k)}% ${cr(c)}.`,
          assessment: `IMF (13/11, trước khi có số liệu tháng 11) dự báo lạm phát 2026–2027 vượt mục tiêu; ưu tiên ổn định giá ${cite("imf", "danhgia")}.` },
        { tag: "Đối ngoại & tỷ giá",
          fact: `${cap(pp(tm))} ${tbWord(tm)} ${fv(tm, { abs: 1 })} tỷ USD; ${pp(tc)} ${tbWord(tc)} ${fv(tc, { abs: 1 })} tỷ USD; FDI đăng ký ${fv(fr)} tỷ USD (${fv(fry, { sign: 1 })}%), thực hiện ${fv(fd)} tỷ USD (${fv(fdy, { sign: 1 })}%) ${cr(tm)}. Tỷ giá trung tâm ${fv(fx)} VND/USD ngày ${pp(fx, "short")}${fx && /cao nhất/.test(fx.note || "") ? ", cao nhất từ trước đến nay" : ""} ${cr(fx)}.`,
          assessment: `IMF: cán cân vãng lai chuyển sang thâm hụt; khuyến nghị tỷ giá linh hoạt hơn và tích lũy dần dự trữ ngoại hối ${cite("imf", "danhgia")}. NHNN cho biết sẵn sàng can thiệp khi cần ${cr(fx)}.` },
        { tag: "Tín dụng & thanh khoản",
          fact: `Tín dụng đến ${pp(cr_)} tăng ${fv(cr_)}% so cuối năm trước ${cr(cr_)}. Cùng ngày ${pp(dep, "short")}: tín dụng tăng ${fv(cAtDep)}%, huy động ${fv(dep)}% ${cr(dep)}. Lãi suất qua đêm ${fv(on)}% ngày ${pp(on, "short")}; NHNN ${w && w.value < 0 ? "hút" : "bơm"} ròng ${fv(w, { abs: 1 })} tỷ đồng qua OMO (${w && w.note ? w.note.replace(/^(Bơm|Hút) ròng /, "") : ""}) ${cr(on)}. Thông tư 50/2026/TT-NHNN có hiệu lực từ 01/12/2026 ${cite("tt50")}.`,
          assessment: `IMF: hướng tới tín dụng cuối năm khoảng ${T.credit}%, cho vay tương xứng vốn và nguồn vốn ổn định, tránh nới lỏng thêm quy định ${cite("imf", "danhgia")}. AMRO: tín dụng tăng kéo dài làm căng thanh khoản, đẩy chi phí vốn ${cite("amroBlog", "danhgia")}.` },
        { tag: "Chất lượng tài sản & bất động sản",
          fact: `Nợ xấu nội bảng loại trừ 5 NH đặc biệt ${upDown(n, nOld)} từ ${fv(nOld)}% (${pp(nOld, "short")}) ${cr(nOld)} ${toWord(n, nOld)} ${fv(n)}% (${pp(n, "short")}) ${cr(n)}; toàn hệ thống ${upDown(nAll, nAllOld)} từ ${fv(nAllOld)}% (${pp(nAllOld)}) ${toWord(nAll, nAllOld)} ${fv(nAll)}% (${pp(nAll, "short")}) ${cr(nAll)}. Tín dụng BĐS chiếm ${fv(re)}% dư nợ, nợ xấu BĐS ${fv(reN)}% (${pp(re, "short")}) ${cr(re)}.`,
          assessment: `NHNN yêu cầu không hạ chuẩn cho vay, không đánh đổi an toàn lấy tăng trưởng quy mô (VB 9608, 18/10/2026) ${cite("vb9608")}. AMRO khuyến nghị tăng cường giám sát an toàn vĩ mô với BĐS và cho vay hộ gia đình ${cite("amroBlog", "danhgia")}.` },
        { tag: "Góc nhìn quốc tế",
          fact: `Dự báo GDP 2026: IMF ${fcv(fI, "gdp26")}% (2027: ${fcv(fI, "gdp27")}%) ${cite("imf")}; ADB ${fcv(fA, "gdp26")}% ${cite("adb")}; AMRO ${fcv(fM, "gdp26")}% ${cite("amroBlog")}; WB ${fcv(fW, "gdp26")}% ${cite("wb")}. Moody's ${md && md.change === "up" ? "nâng lên" : ""} ${md ? md.rating : "⚠"} ngày ${md ? md.date.slice(0, 5) : ""} ${cite("moodys")}; S&P ${sp ? sp.rating : "⚠"} ${cite("sp")}; Fitch ${ft ? ft.rating : "⚠"}, triển vọng ${ft ? ft.outlook.toLowerCase() : ""} ${cite("fitch")}.`,
          assessment: `IMF khuyến nghị củng cố bộ đệm vốn và thanh khoản, đẩy nhanh chuyển sang Basel III, từng bước hướng tới khung an toàn vĩ mô hiện đại ${cite("imf", "danhgia")}. Moody's: hạng vẫn dưới mức đầu tư do điểm yếu khu vực ngân hàng ${cite("moodys")}.` }
      ];
    }

    // ---- Bản tin sao chép: mỗi dòng dữ kiện kèm nguồn ----
    function buildBrief() {
      const g = L("GDP_YOY_Q"), gq = g ? getSeries("GDP_YOY_Q", "all").filter(r => r.year === g.year && r !== g) : [], gc = L("GDP_YOY_CUM");
      const i = L("IIP_YOY_M"), im = i && R("IIP_MOM_M", i.period), ic = L("IIP_YOY_CUM");
      const rm = L("RETAIL_YOY_M"), rc = L("RETAIL_YOY_CUM"), rr = rc && R("RETAIL_REAL_CUM", rc.period);
      const c = L("CPI_YOY_M"), cp = L("CPI_YOY_M", 1), cm = c && R("CPI_MOM_M", c.period), a = L("CPI_YTD_AVG"), k = L("CORE_INF_YTD"), ky = L("CORE_INF_YOY_M");
      const tm = L("TRADE_BAL_M"), tc = L("TRADE_BAL_CUM"), ex = L("EXPORT_CUM"), imp = ex && R("IMPORT_CUM", ex.period);
      const fr = L("FDI_REG_CUM"), fd = fr && R("FDI_DISB_CUM", fr.period), fry = fr && R("FDI_REG_YOY", fr.period), fdy = fd && R("FDI_DISB_YOY", fd.period);
      const cr_ = L("CREDIT_YTD"), fx = L("FX_CENTRAL"), n = L("NPL_EX5"), nAll = L("NPL_ONBS"), ldr = L("LDR_SYS"), sm = ldr && R("SMLR_SYS", ldr.period);
      const fI = fc("IMF"), fA = fc("ADB"), fM = fc("AMRO"), fW = fc("World Bank"), md = rating("Moody"), sp = rating("S&P"), ft = rating("Fitch");
      const P = { plain: true }, PS = { plain: true, sign: true };
      const tmStreak = (() => { const s = getSeries("TRADE_BAL_M", "all"); let k2 = 0; for (let j = s.length - 1; j >= 0 && s[j].value > 0; j--) k2++; return k2; })();
      const total = ex && imp ? fnum(ex.value + imp.value, 2, P) : "[thiếu]";
      return [
        `BẢN TIN KINH TẾ VĨ MÔ VIỆT NAM — CẬP NHẬT ${META.collected.split(" ")[0]}`,
        "(Biên soạn: Nguyễn Công Hùng | Tài liệu tham khảo, tổng hợp từ nguồn công khai; nguồn ghi cuối mỗi dòng)",
        "",
        "1. TĂNG TRƯỞNG & SẢN XUẤT:",
        `- GDP ${pp(g)} ước tăng ${fv(g, PS)}% YoY${gq.length ? ` (${gq.map(q => `${q.period.split("/")[0]}: ${fv(q, PS)}%`).join("; ")})` : ""}; lũy kế ${pp(gc, "short")} đạt ${fv(gc, PS)}% YoY. ${srcPlain(g)}`,
        `- IIP ${pp(i)} tăng ${fv(i, PS)}% YoY (${fv(im, PS)}% MoM); lũy kế ${pp(ic, "short")} tăng ${fv(ic, PS)}% YoY. ${srcPlain(i)}`,
        `- Tổng mức bán lẻ & DV tiêu dùng ${pp(rm, "short")} tăng ${fv(rm, PS)}% YoY (${pp(rc, "short")}: ${fv(rc, PS)}% danh nghĩa; ${fv(rr, PS)}% loại trừ giá). ${srcPlain(rm)}`,
        "",
        "2. LẠM PHÁT:",
        `- CPI ${pp(c)} ${fv(cm, PS)}% MoM và ${fv(c, PS)}% YoY (${pp(cp, "short")}: ${fv(cp, PS)}%). ${srcPlain(c)}`,
        `- CPI bình quân ${pp(a, "short")} tăng ${fv(a, PS)}% YoY (mục tiêu ${fnum(T.cpiAvg, 1, P)}%); lạm phát cơ bản bình quân ${fv(k, PS)}% (riêng ${pp(ky, "short")}: ${fv(ky, PS)}% YoY). ${srcPlain(a)}`,
        "",
        "3. THƯƠNG MẠI & FDI:",
        `- Cán cân thương mại ${pp(tm, "short")} ${tbWord(tm)} ${fv(tm, { plain: true, abs: true })} tỷ USD${tmStreak >= 2 ? ` (tháng thứ ${tmStreak} liên tiếp xuất siêu)` : ""}; lũy kế ${pp(tc, "short")} ${tbWord(tc)} ${fv(tc, { plain: true, abs: true })} tỷ USD (tổng XNK ${total} tỷ USD). ${srcPlain(tm)}`,
        `- Vốn FDI ${pp(fr, "short")}: đăng ký ${fv(fr, P)} tỷ USD (${fv(fry, PS)}% YoY); thực hiện ${fv(fd, P)} tỷ USD (${fv(fdy, PS)}% YoY). ${srcPlain(fr)}`,
        "",
        "4. TIỀN TỆ & NGÂN HÀNG (NHNN, nhiều số liệu trích qua báo chí):",
        `- Tăng trưởng tín dụng đến ${pp(cr_)}: ${fv(cr_, PS)}% so với cuối năm trước. ${srcPlain(cr_)}`,
        `- Tỷ giá trung tâm VND/USD ngày ${pp(fx)}: ${fv(fx, P)} VND/USD. ${srcPlain(fx)}`,
        `- Nợ xấu nội bảng (loại trừ 5 NH đặc biệt) ${pp(n)}: ${fv(n, P)}% ${srcPlain(n)}; toàn hệ thống ${pp(nAll)}: ${fv(nAll, P)}% ${srcPlain(nAll)}.`,
        `- LDR toàn hệ thống ${pp(ldr)}: ${fv(ldr, P)}%; vốn ngắn hạn cho vay trung, dài hạn: ${fv(sm, P)}%. ${srcPlain(ldr)}`,
        "- Thông tư 50/2026/TT-NHNN có hiệu lực 01/12/2026; LCR/NSFR áp dụng từ 01/10/2028 (hoặc sớm hơn nếu ngân hàng đăng ký); trần LDR 95% áp dụng khi ngân hàng chuyển sang khung mới, trước đó vẫn theo TT 22/2019. (Nguồn: Hệ thống văn bản Chính phủ)",
        "",
        "5. GÓC NHÌN TỔ CHỨC QUỐC TẾ (đánh giá của các tổ chức):",
        `- Dự báo GDP 2026: IMF ${fcv(fI, "gdp26")}% (${fI ? fI.date : ""}); ADB ${fcv(fA, "gdp26")}% (${fA ? fA.date : ""}); AMRO ${fcv(fM, "gdp26")}% (${fM ? fM.date : ""}); WB ${fcv(fW, "gdp26")}% (${fW ? fW.date : ""}).`,
        "- IMF khuyến nghị ưu tiên ổn định giá, tín dụng cuối năm khoảng " + T.credit + "%, củng cố vốn – thanh khoản ngân hàng, đẩy nhanh Basel III, tránh nới lỏng thêm quy định. (Nguồn: IMF, 13/11/2026)",
        "- AMRO khuyến nghị bình thường hóa chính sách tiền tệ (duy trì thanh khoản phù hợp), tăng cường giám sát an toàn vĩ mô đối với bất động sản và cho vay hộ gia đình. (Nguồn: AMRO, 23/09/2026)",
        `- Moody's: ${md ? md.rating : "[thiếu]"} (${md ? md.outlook.toLowerCase() : ""}, ${md ? md.date : ""}); S&P: ${sp ? sp.rating : "[thiếu]"}; Fitch: ${ft ? ft.rating : "[thiếu]"} (${ft ? ft.outlook.toLowerCase() : ""}).`
      ].join("\n");
    }

    const state = {
      activeTab: "overview",
      activeGroup: "growth",
      timeRange: "24m",
      intlTopic: "all",
      charts: {}
    };

    // =========================================================================
    // 3. HELPER FUNCTIONS
    // =========================================================================
    function formatNum(val, decimals = 2) {
      if (val === null || val === undefined || Number.isNaN(val)) return "Chưa xác minh";
      if (Math.abs(val) >= 1000) return val.toLocaleString("vi-VN");
      return val.toLocaleString("vi-VN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }

    // Hiển thị đúng độ chính xác của nguồn (14,4 không thành 14,40)
    function formatSrc(val) {
      if (val === null || val === undefined || Number.isNaN(val)) return "Chưa xác minh";
      return val.toLocaleString("vi-VN", { maximumFractionDigits: 3 });
    }

    function showToast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.remove("hidden");
      clearTimeout(window.__toastTimer);
      window.__toastTimer = setTimeout(() => t.classList.add("hidden"), 3200);
    }

    function statusBadgeClass(status) {
      if (status === "Điều chỉnh" || status === "Chính thức") return "bg-emerald-50 text-emerald-800 border-emerald-200";
      if (status === "Ước tính" || status === "Sơ bộ") return "bg-blue-50 text-blue-800 border-blue-200";
      if (status === "Nguồn thứ cấp đối chiếu") return "bg-amber-50 text-amber-800 border-amber-200";
      return "bg-rose-50 text-rose-800 border-rose-200";
    }

    // Ngày kết thúc kỳ báo cáo: "Q3/2026", "11/2026", "9T/2026", "30/09/2026", "Năm 2025"
    function periodEnd(p) {
      let m;
      if ((m = p.match(/^Q([1-4])\/(\d{4})$/))) return new Date(+m[2], +m[1] * 3 - 1, 1);
      if ((m = p.match(/^(\d{1,2})T\/(\d{4})$/))) return new Date(+m[2], +m[1] - 1, 1);
      if ((m = p.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return new Date(+m[3], +m[2] - 1, +m[1]);
      if ((m = p.match(/^(\d{1,2})\/(\d{4})$/))) return new Date(+m[2], +m[1] - 1, 1);
      if ((m = p.match(/(\d{4})$/))) return new Date(+m[1], 11, 1);
      return null;
    }
    // D11: mốc thời gian lấy theo kỳ dữ liệu mới nhất trong kho (không theo đồng hồ máy người xem),
    // để biểu đồ và bản đồ nhiệt tự cuốn năm khi có bản ghi mới và không đổi theo ngày mở trang.
    const DATA_ASOF = (() => { const ds = RECORDS.map(r => periodEnd(r.period)).filter(Boolean); return ds.length ? new Date(Math.max(...ds)) : new Date(); })();
    // Phạm vi hiển thị trên biểu đồ: "24m" = 24 tháng tính đến kỳ dữ liệu mới nhất, "ytd" = từ đầu năm của kỳ đó.
    // Bảng dữ liệu luôn giữ toàn bộ bản ghi.
    const CHART_WINDOW_MONTHS = 24;
    function getSeries(code, range = "all") {
      const now = DATA_ASOF;
      const from = range === "24m" ? new Date(now.getFullYear(), now.getMonth() - (CHART_WINDOW_MONTHS - 1), 1)
                 : range === "ytd" ? new Date(now.getFullYear(), 0, 1) : null;
      return RECORDS.filter(r => {
        if (r.code !== code) return false;
        if (!from) return true;
        const d = periodEnd(r.period);
        return d ? d >= from : r.year >= from.getFullYear();
      }).sort((a, b) => (periodEnd(a.period) || new Date(a.year, 11, 1)) - (periodEnd(b.period) || new Date(b.year, 11, 1)));
    }

    function destroyChart(id) {
      if (state.charts[id]) {
        state.charts[id].destroy();
        delete state.charts[id];
      }
    }

    // =========================================================================
    // 4. RENDER OVERVIEW (KPI CARDS + CHARTS + RULE-BASED COMMENTARY)
    // =========================================================================
    // ---- Macro KPI cards (shown in "Kinh tế vĩ mô" tab) ----
    function renderMacroKpis() {
      const grid = document.getElementById("kpiGrid");
      grid.innerHTML = buildKpiCards().map(c => `
        <div class="kpi-card bg-white border ${state.activeGroup === c.group ? "border-slate-400" : "border-slate-200"} border-t-4 ${c.accent} rounded-xl p-4 shadow-sm flex flex-col justify-between cursor-pointer" data-card-group="${c.group}" tabindex="0" role="button">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <span class="text-xs font-semibold text-slate-600 leading-snug">${c.title}</span>
              <span class="text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0 ${statusBadgeClass(c.status)}">${c.status}</span>
            </div>
            <div class="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">${c.value}</div>
            <div class="text-xs font-medium text-slate-700 mt-0.5">${c.period}</div>
            <div class="text-[11px] text-slate-500 mt-1.5">${c.prev}</div>
            <div class="text-[11px] text-slate-600 mt-0.5">${c.sub}</div>
          </div>
          <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <a href="${c.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline font-medium truncate max-w-[65%]" onclick="event.stopPropagation()">${c.org}&nbsp;&#8599;</a>
            <span class="text-slate-400 tabular-nums">${c.date}</span>
          </div>
        </div>`).join("");
      grid.querySelectorAll("[data-card-group]").forEach(el => {
        el.addEventListener("click", () => {
          state.activeGroup = el.getAttribute("data-card-group");
          renderDetailView();
        });
      });
    }

    // ---- Overview: risk signals ----
    // =========================================================================
    // SOURCE REGISTRY FOR OVERVIEW — citation principle:
    //  Gốc      = văn bản của chính cơ quan công bố số liệu/nhận định
    //  Thứ cấp  = báo chí đưa lại số liệu của cơ quan chính thức (chỉ dùng khi không truy cập được bản gốc)
    //  Đánh giá = nhận định/dự báo của tổ chức quốc tế, hãng xếp hạng (chỉ dùng cho phần đánh giá)
    // Each figure carries exactly one source, placed right after it.
    // =========================================================================
    // SRC (danh mục nguồn) nạp từ data.js

    const CITE_STYLE = {
      goc: { tag: "Gốc", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
      thucap: { tag: "Thứ cấp", cls: "bg-amber-50 text-amber-800 border-amber-200" },
      danhgia: { tag: "Đánh giá", cls: "bg-indigo-50 text-indigo-800 border-indigo-200" }
    };

    // cite(key[, role]) — role "danhgia" when the source backs an assessment rather than a figure
    function cite(key, role) {
      const x = SRC[key];
      if (!x) return "";
      const st = CITE_STYLE[role || x.type];
      return `<a href="${x.url}" target="_blank" rel="noopener noreferrer" title="${st.tag}: ${x.label} (${x.date})" class="cite inline-flex items-center gap-1 align-baseline whitespace-nowrap text-[10px] leading-none px-1.5 py-0.5 rounded border ${st.cls} hover:underline no-underline font-medium">${x.short} · ${x.date}&nbsp;&#8599;</a>`;
    }

    // Quy tắc: "detail" diễn giải chính con số ở "value" (diễn biến qua các kỳ, so với ngưỡng), sau đó mới đến đánh giá.


    const TAB_LABELS = { news: "Điểm thông tin", details: "Kinh tế vĩ mô", banking: "Ngân hàng", intl: "Tổ chức quốc tế" };

    function renderRiskBoard() {
      const RISK_SIGNALS = buildRiskSignals();
      document.getElementById("riskGrid").innerHTML = RISK_SIGNALS.map(r => {
        const jump = r.group ? `data-jump-group="${r.group}"` : `data-jump-tab="${r.tab}"`;
        return `
        <div class="flex flex-col p-3.5 rounded-lg bg-slate-50 border border-slate-200 border-l-4 border-l-slate-400">
          <span class="text-[11px] font-bold uppercase tracking-wide text-slate-600">${r.area}</span>
          <div class="text-base font-bold text-slate-900 tabular-nums mt-1">${r.value} <span class="font-normal">${r.vrec ? cr(r.vrec) : cite(r.vsrc)}</span></div>
          <p class="text-[11px] text-slate-600 mt-1.5 leading-relaxed">${r.detail}</p>
          <button type="button" ${jump} class="mt-auto pt-2 self-start text-[10.5px] text-slate-500 hover:text-blue-800">Phân tích tại tab ${TAB_LABELS[r.tab]} &rarr;</button>
        </div>`;
      }).join("");
    }

    // ---- Overview: three pillars (each figure links to its source) ----
    function renderPillars() {
      const pillars = buildPillars();
      document.getElementById("pillarGrid").innerHTML = pillars.map(p => `
        <div class="bg-white border border-slate-200 border-t-4 ${p.color} rounded-xl p-4 shadow-sm flex flex-col">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-bold text-slate-900">${p.title}</h3>
            <button type="button" data-jump-tab="${p.tab}" class="text-[11px] text-slate-500 hover:text-blue-800">Phân tích chi tiết &rarr;</button>
          </div>
          <dl class="g3-kv divide-y divide-slate-100 text-xs flex-1">
            ${p.rows.map(r => `<div class="flex items-center justify-between gap-2 py-1.5"><dt class="text-slate-600">${r[0]}</dt><dd class="text-right"><span class="font-semibold tabular-nums text-slate-900">${r[1]}</span><div class="mt-0.5">${typeof r[2] === "string" ? cite(r[2]) : cr(r[2])}</div></dd></div>`).join("")}
          </dl>
        </div>`).join("");
    }

    function renderOverview() {
      try { if (window.GSATVM_NEWS) window.GSATVM_NEWS.renderStrip(); } catch (err) { console.error("renderStrip", err); }
      renderRiskBoard();
      renderPillars();
      try { renderOverviewCharts(); } catch (err) { console.error("renderOverviewCharts", err); }
      renderCommentary();
    }

    function renderOverviewCharts() {
      const small = { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } };
      destroyChart("overviewGdpChart");
      const gdpData = getSeries("GDP_YOY_Q", "24m");
      state.charts.overviewGdpChart = new Chart(document.getElementById("overviewGdpChart"), {
        type: "bar",
        data: { labels: gdpData.map(d => d.period.replace("/20", "/")), datasets: [{ data: gdpData.map(d => d.value), backgroundColor: gdpData.map(d => d.year === 2026 ? "#0F2544" : "#94A3B8"), borderRadius: 4, maxBarThickness: 26 }] },
        options: { ...small, plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `GDP: +${formatNum(ctx.parsed.y, 2)}% (${gdpData[ctx.dataIndex].status})` } } }, scales: { y: { beginAtZero: true, max: 11, grid: { color: "#F1F5F9" }, ticks: { callback: v => v + "%" } }, x: { grid: { display: false }, ticks: { font: { size: 10 } } } } }
      });

      destroyChart("overviewCpiChart");
      const cpiData = getSeries("CPI_YOY_M", "24m");
      state.charts.overviewCpiChart = new Chart(document.getElementById("overviewCpiChart"), {
        type: "line",
        data: { labels: cpiData.map(d => d.period), datasets: [
          { data: cpiData.map(d => d.value), borderColor: "#0F766E", backgroundColor: "rgba(15,118,110,0.08)", fill: true, tension: 0.25, pointRadius: 2 },
          { label: `Mục tiêu CPI bình quân năm ${fnum(T.cpiAvg, 1)}% (chỉ để tham chiếu, khác cơ sở so sánh)`, data: cpiData.map(() => T.cpiAvg), borderColor: "#B91C1C", borderDash: [6, 4], borderWidth: 1.2, pointRadius: 0 } ] },
        options: { ...small, plugins: { legend: { display: false }, tooltip: { filter: i => i.datasetIndex === 0, callbacks: { label: ctx => `CPI YoY: +${formatNum(ctx.parsed.y, 2)}%` } } }, scales: { y: { suggestedMin: 2, suggestedMax: 6, grid: { color: "#F1F5F9" }, ticks: { callback: v => v + "%" } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 6, font: { size: 10 } } } } }
      });

      destroyChart("overviewCreditChart");
      const crs = getSeries("CREDIT_YTD", "ytd");
      state.charts.overviewCreditChart = new Chart(document.getElementById("overviewCreditChart"), {
        type: "line",
        data: { labels: crs.map(d => d.period.slice(0, 5)), datasets: [
          { data: crs.map(d => d.value), borderColor: "#0F2544", backgroundColor: "rgba(15,37,68,0.08)", fill: true, tension: 0.2, pointRadius: 3 },
          { data: crs.map(() => T.credit), borderColor: "#B91C1C", borderDash: [6, 4], borderWidth: 1.2, pointRadius: 0 } ] },
        options: { ...small, plugins: { legend: { display: false }, tooltip: { filter: i => i.datasetIndex === 0, callbacks: { label: ctx => `Tín dụng: +${formatNum(ctx.parsed.y, 2)}%` } } }, scales: { y: { beginAtZero: true, suggestedMax: 16, grid: { color: "#F1F5F9" }, ticks: { callback: v => v + "%" } }, x: { grid: { display: false }, ticks: { font: { size: 10 } } } } }
      });
    }

    function renderCommentary() {
      const items = buildCommentary();

      document.getElementById("macroCommentaryGrid").innerHTML = items.map(item => `
        <div class="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col justify-between">
          <div class="space-y-2 text-xs leading-relaxed">
            <span class="font-bold text-slate-900 uppercase tracking-wide text-[11px]">${item.tag}</span>
            <p class="text-slate-800"><span class="font-semibold text-blue-900">Dữ kiện:</span> ${item.fact}</p>
            <p class="text-slate-600"><span class="font-semibold text-slate-800">Đánh giá &amp; rủi ro:</span> ${item.assessment}</p>
          </div>

        </div>
      `).join("");
    }

    // =========================================================================
    // 5. RENDER GROUP DETAIL VIEW
    // =========================================================================
    function renderDetailView() {
      renderMacroKpis();
      // Update active pill/range styling
      document.querySelectorAll("#groupFilterBar .pill-btn").forEach(btn => {
        const isActive = btn.getAttribute("data-group") === state.activeGroup;
        btn.classList.toggle("active", isActive);
        btn.classList.toggle("text-slate-700", !isActive);
      });
      document.querySelectorAll("#rangeFilterBar .range-btn").forEach(btn => {
        const isActive = btn.getAttribute("data-range") === state.timeRange;
        btn.classList.toggle("active", isActive);
        btn.classList.toggle("text-slate-700", !isActive);
      });

      const container = document.getElementById("detailChartsContainer");
      // Destroy previous detail charts
      ["detailChart1", "detailChart2"].forEach(destroyChart);

      if (state.activeGroup === "growth") {
        const gdpQ = getSeries("GDP_YOY_Q", state.timeRange);
        const iipM = getSeries("IIP_YOY_M", state.timeRange);
        container.innerHTML = `
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">GDP thực theo quý (YoY, %)</h3>
            <p class="text-xs text-slate-500 mb-3">Tách riêng từng quý • GDP cả năm: ${getSeries("GDP_YOY_CUM", "all").slice(-3).map(r => `${pl(r.period, "short")} (${fv(r, { sign: 1 })}%)`).join(", ")}</p>
            <div class="relative h-72"><canvas id="detailChart1"></canvas></div>
          </div>
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">Chỉ số sản xuất công nghiệp IIP theo tháng (YoY, %)</h3>
            <p class="text-xs text-slate-500 mb-3">Tháng 08/2026 để trống do chưa xác minh chỉ số toàn ngành (không điền 0, không nối nét giả)</p>
            <div class="relative h-72"><canvas id="detailChart2"></canvas></div>
          </div>
          <div class="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900 mb-2">Cầu nội địa — Tổng mức bán lẻ hàng hóa &amp; doanh thu dịch vụ tiêu dùng</h3>
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              ${["RETAIL_YOY_M|11/2026|Tháng 11/2026", "RETAIL_YOY_CUM|11T/2026|11 tháng 2026", "RETAIL_YOY_CUM|Năm 2025|Năm 2025", "RETAIL_YOY_CUM|Năm 2024|Năm 2024"].map(k => {
                const [c, per, lab] = k.split("|");
                const r = RECORDS.find(x => x.code === c && x.period === per);
                return `<div class="p-3 rounded-lg bg-slate-50 border border-slate-200"><div class="text-slate-500">${lab}</div><div class="text-lg font-bold tabular-nums text-slate-900">+${formatNum(r?.value, 1)}%</div><div class="text-[11px] text-slate-500">${r?.note || "Danh nghĩa, so cùng kỳ"}</div></div>`;
              }).join("")}
            </div>
          </div>
        `;
        state.charts.detailChart1 = new Chart(document.getElementById("detailChart1"), {
          type: "bar",
          data: {
            labels: gdpQ.map(d => d.period),
            datasets: [{ label: "GDP quý (% YoY)", data: gdpQ.map(d => d.value), backgroundColor: "#0F2544", borderRadius: 5 }]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { callback: v => v + "%" } } } }
        });
        state.charts.detailChart2 = new Chart(document.getElementById("detailChart2"), {
          type: "line",
          data: {
            labels: iipM.map(d => d.period),
            datasets: [{
              label: "IIP tháng (% YoY)",
              data: iipM.map(d => d.value),
              borderColor: "#1D4ED8",
              backgroundColor: "rgba(29, 78, 216, 0.1)",
              fill: false,
              spanGaps: false,
              pointRadius: 4,
              tension: 0.2
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { callback: v => v + "%" } } } }
        });
      } else if (state.activeGroup === "inflation") {
        const cpiYoy = getSeries("CPI_YOY_M", state.timeRange);
        const cpiMom = getSeries("CPI_MOM_M", state.timeRange);
        const cpiYtd = getSeries("CPI_YTD_AVG", state.timeRange);
        const coreYtd = getSeries("CORE_INF_YTD", state.timeRange);
        container.innerHTML = `
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">CPI tháng YoY (%) &amp; MoM (%)</h3>
            <p class="text-xs text-slate-500 mb-3">Tách chuỗi riêng; T07/2026 MoM để trống vì chưa xác minh số toàn quốc</p>
            <div class="relative h-72"><canvas id="detailChart1"></canvas></div>
          </div>
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">CPI bình quân YTD vs Lạm phát cơ bản YTD (%)</h3>
            <p class="text-xs text-slate-500 mb-3">So sánh xu hướng lạm phát chung và lạm phát cơ bản bình quân lũy kế</p>
            <div class="relative h-72"><canvas id="detailChart2"></canvas></div>
          </div>
        `;
        const momMap = new Map(cpiMom.map(d => [d.period, d.value]));
        state.charts.detailChart1 = new Chart(document.getElementById("detailChart1"), {
          type: "line",
          data: {
            labels: cpiYoy.map(d => d.period),
            datasets: [
              { label: "CPI YoY (%)", data: cpiYoy.map(d => d.value), borderColor: "#0F766E", tension: 0.25, pointRadius: 3 },
              { label: "CPI MoM (%)", data: cpiYoy.map(d => momMap.has(d.period) ? momMap.get(d.period) : null), borderColor: "#D97706", borderDash: [4, 3], spanGaps: false, tension: 0.2, pointRadius: 3 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: v => v + "%" } } } }
        });
        state.charts.detailChart2 = new Chart(document.getElementById("detailChart2"), {
          type: "line",
          data: {
            labels: cpiYtd.map(d => d.period),
            datasets: [
              { label: "CPI bình quân YTD (%)", data: cpiYtd.map(d => d.value), borderColor: "#0F2544", tension: 0.2, pointRadius: 4 },
              { label: "Lạm phát cơ bản YTD (%)", data: coreYtd.map(d => d.value), borderColor: "#059669", tension: 0.2, pointRadius: 4 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { suggestedMin: 2, suggestedMax: 5, ticks: { callback: v => v + "%" } } } }
        });
      } else {
        // trade / external sector
        if (state.activeGroup !== "trade") state.activeGroup = "trade";
        const tradeBal = getSeries("TRADE_BAL_CUM", state.timeRange);
        const fdiReg = getSeries("FDI_REG_CUM", state.timeRange);
        const fdiDisb = getSeries("FDI_DISB_CUM", state.timeRange);
        const fx = getSeries("FX_CENTRAL", "all");
        const exp11 = RECORDS.find(r => r.code === "EXPORT_CUM" && r.period === "11T/2026");
        const imp11 = RECORDS.find(r => r.code === "IMPORT_CUM" && r.period === "11T/2026");
        container.innerHTML = `
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">Cán cân thương mại lũy kế/năm (tỷ USD)</h3>
            <p class="text-xs text-slate-500 mb-3">Theo tháng (tỷ USD): ${getSeries("TRADE_BAL_M", "all").map(r => `${pl(r.period, "short")}: ${fv(r, { sign: 1 })}`).join(", ")}</p>
            <div class="relative h-72"><canvas id="detailChart1"></canvas></div>
          </div>
          <div class="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900">Vốn FDI đăng ký và thực hiện (tỷ USD)</h3>
            <p class="text-xs text-slate-500 mb-3">Hai chỉ tiêu độc lập, không cộng gộp • Nguồn: Cục Thống kê / Cục ĐTNN</p>
            <div class="relative h-72"><canvas id="detailChart2"></canvas></div>
          </div>
          <div class="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div class="text-xs font-semibold text-slate-600">Xuất khẩu 11T/2026</div>
              <div class="text-2xl font-bold tabular-nums text-slate-900 mt-1">${formatNum(exp11?.value, 2)} tỷ USD</div>
              <div class="text-[11px] text-slate-500 mt-1">${exp11?.note || ""} • Cục Thống kê</div>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div class="text-xs font-semibold text-slate-600">Nhập khẩu 11T/2026</div>
              <div class="text-2xl font-bold tabular-nums text-slate-900 mt-1">${formatNum(imp11?.value, 2)} tỷ USD</div>
              <div class="text-[11px] text-slate-500 mt-1">${imp11?.note || ""} • Cục Thống kê</div>
            </div>
            <div class="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
              <div class="text-xs font-semibold text-slate-600">Tỷ giá trung tâm VND/USD (${fx[0]?.period || ""})</div>
              <div class="text-2xl font-bold tabular-nums text-slate-900 mt-1">${fv(fx[0])}</div>
              <div class="text-[11px] text-slate-500 mt-1">${fx[0]?.note || ""} • <a href="${fx[0]?.url || "#"}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline">${fx[0]?.org || ""}&nbsp;&#8599;</a></div>
            </div>
          </div>
        `;
        state.charts.detailChart1 = new Chart(document.getElementById("detailChart1"), {
          type: "bar",
          data: {
            labels: tradeBal.map(d => d.period),
            datasets: [{ label: "Cán cân thương mại (tỷ USD)", data: tradeBal.map(d => d.value), backgroundColor: tradeBal.map(d => d.value >= 0 ? "#047857" : "#B91C1C"), borderRadius: 5 }]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: v => v + " tỷ" } } } }
        });
        const periodsFdi = Array.from(new Set([...fdiReg.map(d => d.period), ...fdiDisb.map(d => d.period)]));
        const regMap = new Map(fdiReg.map(d => [d.period, d.value]));
        const disbMap = new Map(fdiDisb.map(d => [d.period, d.value]));
        state.charts.detailChart2 = new Chart(document.getElementById("detailChart2"), {
          type: "bar",
          data: {
            labels: periodsFdi,
            datasets: [
              { label: "FDI đăng ký (tỷ USD)", data: periodsFdi.map(p => regMap.get(p) ?? null), backgroundColor: "#1E3A5F", borderRadius: 4 },
              { label: "FDI thực hiện (tỷ USD)", data: periodsFdi.map(p => disbMap.get(p) ?? null), backgroundColor: "#0EA5E9", borderRadius: 4 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { callback: v => v + " tỷ" } } } }
        });
      }
    }

    // =========================================================================
    // 6. RENDER DATA TABLE & CSV EXPORT
    // =========================================================================
    function populateIndicatorFilter() {
      const sel = document.getElementById("filterIndicator");
      Object.values(INDICATORS).forEach(ind => {
        const opt = document.createElement("option");
        opt.value = ind.code;
        opt.textContent = unesc(`${ind.code} — ${ind.name}`);
        sel.appendChild(opt);
      });
    }

    function getFilteredRecords() {
      const q = document.getElementById("filterSearch").value.trim().toLowerCase();
      const grp = document.getElementById("filterGroup").value;
      const indCode = document.getElementById("filterIndicator").value;
      const st = document.getElementById("filterStatus").value;
      return RECORDS.filter(r => {
        const meta = INDICATORS[r.code];
        if (grp !== "all" && meta.group !== grp) return false;
        if (indCode !== "all" && r.code !== indCode) return false;
        if (st !== "all" && r.status !== st) return false;
        if (q) {
          const hay = `${r.code} ${meta.name} ${r.period} ${r.org} ${r.status} ${r.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function renderDataTable() {
      const rows = getFilteredRecords();
      document.getElementById("tableCountLabel").textContent = `Đang hiển thị ${rows.length} / ${RECORDS.length} bản ghi kiểm chứng`;
      const tbody = document.getElementById("dataTableBody");
      if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-slate-500">Không có bản ghi nào khớp bộ lọc hiện tại.</td></tr>`;
        return;
      }
      tbody.innerHTML = rows.map(r => {
        const meta = INDICATORS[r.code];
        const valText = r.value === null ? `<span class="text-rose-700 font-medium">Chưa xác minh</span>` : `<span class="font-semibold text-slate-900 tabular-nums">${formatSrc(r.value)}</span>`;
        return `
          <tr class="hover:bg-slate-50">
            <td class="py-2 px-3 font-mono text-[11px] text-slate-700 whitespace-nowrap">${r.code}</td>
            <td class="py-2 px-3 font-medium text-slate-900">${meta.name}</td>
            <td class="py-2 px-3 whitespace-nowrap text-slate-800">${r.period}</td>
            <td class="py-2 px-3 text-right whitespace-nowrap">${valText}</td>
            <td class="py-2 px-3 whitespace-nowrap text-slate-600">${meta.unit}</td>
            <td class="py-2 px-3 text-slate-600 max-w-[200px]">${meta.method}</td>
            <td class="py-2 px-3 whitespace-nowrap">
              <span class="px-1.5 py-0.5 rounded border text-[10px] font-medium ${statusBadgeClass(r.status)}">${r.status} (${r.version})</span>
            </td>
            <td class="py-2 px-3 whitespace-nowrap text-slate-700">${r.org}</td>
            <td class="py-2 px-3 whitespace-nowrap text-slate-600">${r.pubDate}</td>
            <td class="py-2 px-3 whitespace-nowrap">
              <a href="${r.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline font-medium">Mở nguồn&nbsp;&#8599;</a>
            </td>
          </tr>
        `;
      }).join("");
    }

    function exportFilteredCsv() {
      const rows = getFilteredRecords();
      const headers = ["Ma_Chi_Tieu", "Ten_Chi_Tieu", "Ky_Bao_Cao", "Gia_Tri", "Don_Vi", "Phuong_Phap_So_Sanh", "Trang_Thai", "Phien_Ban", "To_Chuc_Cong_Bo", "Ngay_Cong_Bo", "Thoi_Diem_Thu_Thap", "Duong_Dan_Nguon", "Ghi_Chu"];
      const esc = v => `"${(typeof v === "number" ? String(v) : csvSafe(v)).replace(/"/g, '""')}"`;
      const csvLines = [headers.join(",")];
      rows.forEach(r => {
        const meta = INDICATORS[r.code];
        csvLines.push([
          r.code, meta.name, r.period, r.value === null ? "Chưa xác minh" : r.value,
          meta.unit, meta.method, r.status, r.version, r.org, r.pubDate, r.collectedAt, r.url, r.note
        ].map(esc).join(","));
      });
      const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `vietnam_macro_monitor_${rows.length}_records.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);
      showToast(`Đã tải xuống ${rows.length} bản ghi định dạng CSV.`);
    }

    // =========================================================================
    // 7. SOURCES & METHODOLOGY
    // =========================================================================
    function renderMethodologyView() {
      document.getElementById("sourceRegistryBody").innerHTML = SOURCES.map(s => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-medium text-slate-900">
            <a href="${s.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline">${s.name}&nbsp;&#8599;</a>
          </td>
          <td class="py-2.5 px-3 text-slate-700">${s.scope}</td>
          <td class="py-2.5 px-3 text-slate-600">${s.type}</td>
          <td class="py-2.5 px-3 tabular-nums text-slate-600 whitespace-nowrap">${s.lastChecked}</td>
        </tr>
      `).join("");

      document.getElementById("revisionTableBody").innerHTML = REVISIONS.map(r => `
        <tr class="hover:bg-slate-50">
          <td class="py-2.5 px-3 font-medium text-slate-900">${r.indicator}</td>
          <td class="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">${r.period}</td>
          <td class="py-2.5 px-3 text-slate-600">${r.v1}</td>
          <td class="py-2.5 px-3 font-semibold text-slate-900">${r.v2}</td>
          <td class="py-2.5 px-3 text-slate-600">${r.note}</td>
          <td class="py-2.5 px-3 whitespace-nowrap"><a href="${r.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline font-medium">${r.urlLabel}&nbsp;&#8599;</a></td>
        </tr>
      `).join("");

      document.getElementById("methodologyGrid").innerHTML = Object.values(INDICATORS).map(ind => `
        <div class="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="font-bold text-slate-900">${ind.name}</span>
            <span class="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-600">${ind.code}</span>
          </div>
          <p class="text-slate-600 mb-1.5">${ind.desc}</p>
          <div class="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
            <span><strong>Đơn vị:</strong> ${ind.unit}</span>
            <span><strong>Tần suất:</strong> ${ind.freq}</span>
            <span><strong>So sánh:</strong> ${ind.method}</span>
          </div>
        </div>
      `).join("");
    }

    // =========================================================================
    // 8. TAB SWITCHING & INTERACTIVE EVENTS
    // =========================================================================
    const TAB_IDS = ["overview", "news", "details", "banking", "intl", "table"];
    // Tab cũ đã gộp: giữ địa chỉ #analytics, #methodology cho liên kết đã lưu
    const TAB_ALIASES = { analytics: ["details", "analyticsBlock"], methodology: ["table", "methodologyBlock"] };

    function switchTab(tabName) {
      let anchor = null;
      if (TAB_ALIASES[tabName]) [tabName, anchor] = TAB_ALIASES[tabName];
      if (!TAB_IDS.includes(tabName)) tabName = "overview";
      state.activeTab = tabName;
      TAB_IDS.forEach(t => {
        document.getElementById(`view-${t}`).classList.toggle("hidden", t !== tabName);
      });
      document.querySelectorAll("nav .tab-btn").forEach(btn => {
        const isActive = btn.getAttribute("data-tab") === tabName;
        btn.classList.toggle("active", isActive);
        btn.classList.toggle("text-slate-200", !isActive);
      });
      if (location.hash !== "#" + tabName) history.replaceState(null, "", "#" + tabName);
      window.scrollTo({ top: 0 });
      const NEWS = window.GSATVM_NEWS || {};
      if (tabName === "overview") renderOverview();
      if (tabName === "news" && NEWS.renderNews) NEWS.renderNews();
      if (tabName === "banking") renderBankingView();
      if (tabName === "intl") renderIntlView();
      if (tabName === "details") { renderDetailView(); renderAnalyticsView(); }
      if (tabName === "table") { renderDataTable(); renderMethodologyView(); if (NEWS.renderHistory) NEWS.renderHistory(); }
      if (anchor) setTimeout(() => document.getElementById(anchor).scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }

    // Nếu không tải được Chart.js: thay biểu đồ bằng thông báo, phần còn lại của trang vẫn chạy
    if (typeof Chart === "undefined") {
      window.Chart = class {
        constructor(el) { if (el && el.parentElement) el.parentElement.innerHTML = '<p class="text-xs text-slate-500 p-4">Không tải được thư viện biểu đồ. Số liệu vẫn tra được tại tab Dữ liệu &amp; Nguồn.</p>'; }
        destroy() {}
      };
    }

    // ---- Mốc thời gian và kỳ dữ liệu: lấy từ data.js ----
    function renderMeta() {
      const c = L("CPI_YOY_M"), g = L("GDP_YOY_Q"), a9 = L("GDP_YOY_CUM");
      const set = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };
      set("headerStatusText", `Kỳ mới nhất: ${pp(c, "short")} &amp; ${g ? g.period : "⚠"}`);
      set("metaCollected", `Dữ liệu mới nhất: ${META.collected} • Kiểm tra nguồn: ${META.checked} ${META.timezone}`);
      set("intlUpdated", `Cập nhật đến ${META.collected.split(" ")[0]}`);
      const bankLatest = ["CREDIT_YTD", "IB_ON", "NPL_EX5", "LDR_SYS"].map(c => L(c)).filter(Boolean).sort((a, b) => periodEnd(b.period) - periodEnd(a.period))[0];
      set("bankDataAsOf", bankLatest ? `Số liệu mới nhất: ${bankLatest.period}` : "");
      set("footerUpdated", `Cập nhật: ${META.collected.split(" ")[0]}`);
      set("intlActualRef", `${pp(a9, "short")} (${fv(a9, { sign: 1 })}%, ${srcInfo(a9).org})`);
      document.querySelectorAll("[data-target]").forEach(el => { el.textContent = fnum(T[el.getAttribute("data-target")], el.getAttribute("data-target") === "credit" ? 0 : 1); });
      if (MISSING.size) console.warn("Thiếu bản ghi:", [...MISSING]);
    }

    // Bind listeners on DOM ready
    const __boot = () => {
      populateIndicatorFilter();
      // Lỗi biểu đồ (vd. không tải được Chart.js) không được làm dừng điều hướng
      renderMeta();
      try { renderOverview(); } catch (err) { console.error("renderOverview", err); }

      document.querySelectorAll("nav .tab-btn").forEach(btn => {
        btn.addEventListener("click", () => switchTab(btn.getAttribute("data-tab")));
      });

      document.addEventListener("click", e => {
        const g = e.target.closest("[data-jump-group]");
        if (g) { state.activeGroup = g.getAttribute("data-jump-group"); switchTab("details"); return; }
        const t = e.target.closest("[data-jump-tab]");
        if (t) { switchTab(t.getAttribute("data-jump-tab")); return; }
        const tb = e.target.closest("[data-jump-table]");
        if (tb) {
          document.getElementById("filterSearch").value = "";
          document.getElementById("filterGroup").value = "all";
          document.getElementById("filterStatus").value = "all";
          document.getElementById("filterIndicator").value = tb.getAttribute("data-jump-table");
          switchTab("table");
        }
      });

      document.querySelectorAll("#groupFilterBar .pill-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.activeGroup = btn.getAttribute("data-group");
          renderDetailView();
        });
      });

      document.querySelectorAll("#rangeFilterBar .range-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          state.timeRange = btn.getAttribute("data-range");
          renderDetailView();
        });
      });

      ["filterSearch", "filterGroup", "filterIndicator", "filterStatus"].forEach(id => {
        document.getElementById(id).addEventListener("input", renderDataTable);
        document.getElementById(id).addEventListener("change", renderDataTable);
      });

      document.getElementById("exportCsvBtn").addEventListener("click", exportFilteredCsv);
      document.getElementById("copyBriefBtn").addEventListener("click", copyExecutiveBrief);
      document.getElementById("overlayPresetSelect").addEventListener("change", renderOverlayChart);
      document.getElementById("toggleBenchmarkLine").addEventListener("change", renderOverlayChart);
      document.getElementById("compIndicator").addEventListener("change", () => {
        populateComparatorPeriods();
        renderComparatorResult();
      });
      document.getElementById("compPeriodA").addEventListener("change", renderComparatorResult);
      document.getElementById("compPeriodB").addEventListener("change", renderComparatorResult);

      const initialTab = location.hash.replace("#", "");
      if (initialTab && initialTab !== "overview") switchTab(initialTab);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", __boot); else __boot();

    // =========================================================================
    // 9. ADVANCED ANALYTICS, PERIOD COMPARATOR, BRIEF EXPORT & CSV SYNC
    // =========================================================================
    function renderAnalyticsView() {
      renderOverlayChart();
      renderCpiHeatmap();
      initComparatorControls();
      renderComparatorResult();
    }

    function renderOverlayChart() {
      destroyChart("overlayChart");
      const preset = document.getElementById("overlayPresetSelect").value;
      const showTarget = document.getElementById("toggleBenchmarkLine").checked;
      const foot = document.getElementById("overlayFootnote");
      let labels = [], datasets = [], scales = {};

      if (preset === "cpi_yoy_mom") {
        const yoy = getSeries("CPI_YOY_M", "ytd");
        const momMap = new Map(getSeries("CPI_MOM_M", "ytd").map(d => [d.period, d.value]));
        labels = yoy.map(d => d.period);
        datasets = [
          { label: "CPI YoY (% — trục trái)", data: yoy.map(d => d.value), borderColor: "#0F2544", backgroundColor: "rgba(15,37,68,0.08)", yAxisID: "y", tension: 0.25, pointRadius: 3.5 },
          { label: "CPI MoM (% — trục phải)", data: labels.map(p => momMap.has(p) ? momMap.get(p) : null), borderColor: "#D97706", backgroundColor: "rgba(217,119,6,0.12)", yAxisID: "y1", spanGaps: false, tension: 0.2, pointRadius: 3.5, borderDash: [4, 3] }
        ];
        if (showTarget) {
          datasets.push({ label: `Mục tiêu CPI bình quân năm ${fnum(T.cpiAvg, 1)}% (tham chiếu)`, data: labels.map(() => T.cpiAvg), borderColor: "#B91C1C", borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, yAxisID: "y" });
        }
        scales = {
          y: { type: "linear", position: "left", title: { display: true, text: "YoY (%)" }, suggestedMin: 2, suggestedMax: 6 },
          y1: { type: "linear", position: "right", title: { display: true, text: "MoM (%)" }, grid: { drawOnChartArea: false }, suggestedMin: -2, suggestedMax: 2 }
        };
        foot.textContent = `Ghi chú: ${RECORDS.filter(r => r.code === "CPI_MOM_M" && r.value === null).map(r => "CPI MoM " + pl(r.period, "short")).join(", ") || "Không có kỳ"} để trống do chưa xác minh số liệu toàn quốc; đường ${fnum(T.cpiAvg, 1)}% là mục tiêu CPI bình quân năm, chỉ để tham chiếu.`;
      } else if (preset === "cpi_vs_core") {
        const cpi = getSeries("CPI_YTD_AVG", "24m");
        const coreMap = new Map(getSeries("CORE_INF_YTD", "24m").map(d => [d.period, d.value]));
        labels = cpi.map(d => d.period);
        datasets = [
          { label: "CPI bình quân YTD (%)", data: cpi.map(d => d.value), borderColor: "#0F2544", tension: 0.2, pointRadius: 4, yAxisID: "y" },
          { label: "Lạm phát cơ bản YTD (%)", data: labels.map(p => coreMap.get(p) ?? null), borderColor: "#059669", tension: 0.2, pointRadius: 4, yAxisID: "y" }
        ];
        if (showTarget) {
          datasets.push({ label: `Mục tiêu CPI bình quân năm ${fnum(T.cpiAvg, 1)}% (tham chiếu)`, data: labels.map(() => T.cpiAvg), borderColor: "#B91C1C", borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, yAxisID: "y" });
        }
        scales = { y: { suggestedMin: 2.5, suggestedMax: 5.0, ticks: { callback: v => v + "%" } } };
        foot.textContent = "Ghi chú: So sánh khoảng cách giữa lạm phát toàn phần và lạm phát cơ bản bình quân lũy kế (24 tháng gần nhất).";
      } else if (preset === "fdi_reg_disb") {
        const reg = getSeries("FDI_REG_CUM", "24m");
        const disbMap = new Map(getSeries("FDI_DISB_CUM", "24m").map(d => [d.period, d.value]));
        labels = reg.map(d => d.period);
        datasets = [
          { type: "bar", label: "FDI Đăng ký (tỷ USD)", data: reg.map(d => d.value), backgroundColor: "#1E3A5F", borderRadius: 4, yAxisID: "y" },
          { type: "bar", label: "FDI Thực hiện (tỷ USD)", data: labels.map(p => disbMap.get(p) ?? null), backgroundColor: "#0EA5E9", borderRadius: 4, yAxisID: "y" }
        ];
        scales = { y: { beginAtZero: true, ticks: { callback: v => v + " tỷ" } } };
        foot.textContent = "Ghi chú: Vốn FDI đăng ký và vốn thực hiện tách riêng hoàn toàn; kỳ 6T/2025 và 10T/2025 chưa nạp số thực hiện tương ứng nên để trống.";
      } else {
        const gdp = getSeries("GDP_YOY_Q", "24m");
        labels = gdp.map(d => d.period);
        datasets = [
          { type: "bar", label: "GDP thực theo quý (% YoY)", data: gdp.map(d => d.value), backgroundColor: gdp.map(d => d.year === 2026 ? "#0F2544" : "#94A3B8"), borderRadius: 5, yAxisID: "y" }
        ];
        if (showTarget) {
          datasets.push({ type: "line", label: "Mục tiêu tăng trưởng 2026 (≥10%)", data: labels.map(() => T.gdp), borderColor: "#047857", borderWidth: 2, borderDash: [6, 4], pointRadius: 0, yAxisID: "y" });
        }
        scales = { y: { beginAtZero: true, max: 11, ticks: { callback: v => v + "%" } } };
        foot.textContent = "Ghi chú: GDP thực từng quý độc lập (không cộng dồn lũy kế) trong 24 tháng gần nhất.";
      }

      state.charts.overlayChart = new Chart(document.getElementById("overlayChart"), {
        type: "line",
        data: { labels, datasets },
        options: { responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false }, scales }
      });
    }

    function renderCpiHeatmap() {
      const cpiAll = getSeries("CPI_YOY_M", "all");
      const lookup = new Map(cpiAll.map(r => [r.period, r.value]));
      // D11: năm hiển thị theo kỳ CPI mới nhất có số liệu, tự cuốn năm khi có kỳ mới
      const lastCpi = cpiAll.filter(r => r.value !== null).slice(-1)[0];
      const nowY = lastCpi ? lastCpi.year : DATA_ASOF.getFullYear(); const years = [nowY - 1, nowY];
      const lastM = lastCpi ? periodEnd(lastCpi.period).getMonth() + 1 : 12;
      const setT = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
      setT("cpiHeatmapTitle", `Bảng nhiệt lạm phát CPI YoY theo tháng (${years[0]}–${years[1]})`);
      setT("cpiHeatmapNote", `Trực quan hóa tính mùa vụ và vùng đỉnh/đáy lạm phát; kỳ mới nhất ${unesc(lastCpi ? lastCpi.period : "—")}${lastM < 12 ? `, các tháng sau chưa công bố` : ""}.`);
      const cellStyle = v => {
        if (v === undefined || v === null) return "bg-slate-100 text-slate-400";
        if (v > T.cpiAvg) return "bg-rose-100 text-rose-900 font-semibold";
        if (v >= 3.5) return "bg-amber-100 text-amber-900 font-medium";
        return "bg-emerald-100 text-emerald-900";
      };
      document.getElementById("cpiHeatmapBody").innerHTML = years.map(y => {
        const tds = [];
        for (let m = 1; m <= 12; m++) {
          const key = `${String(m).padStart(2, "0")}/${y}`;
          const val = lookup.get(key);
          tds.push(`<td class="py-2 px-1 tabular-nums border border-white rounded ${cellStyle(val)}" title="${key}">${val !== undefined ? formatNum(val, 2) : "—"}</td>`);
        }
        return `<tr><td class="py-2 px-2 text-left font-bold text-slate-800">${y}</td>${tds.join("")}</tr>`;
      }).join("");
    }

    function initComparatorControls() {
      const indSel = document.getElementById("compIndicator");
      if (indSel.options.length === 0) {
        const eligible = Object.values(INDICATORS).filter(ind => RECORDS.filter(r => r.code === ind.code && r.value !== null).length >= 2);
        eligible.forEach(ind => {
          const opt = document.createElement("option");
          opt.value = ind.code;
          opt.textContent = unesc(`${ind.name} (${ind.unit})`);
          indSel.appendChild(opt);
        });
        indSel.value = "GDP_YOY_Q";
        populateComparatorPeriods();
      }
    }

    function populateComparatorPeriods() {
      const code = document.getElementById("compIndicator").value;
      const rows = RECORDS.filter(r => r.code === code && r.value !== null);
      const selA = document.getElementById("compPeriodA");
      const selB = document.getElementById("compPeriodB");
      selA.innerHTML = "";
      selB.innerHTML = "";
      rows.forEach((r, idx) => {
        const o1 = document.createElement("option"); o1.value = idx; o1.textContent = unesc(r.period); selA.appendChild(o1);
        const o2 = document.createElement("option"); o2.value = idx; o2.textContent = unesc(r.period); selB.appendChild(o2);
      });
      if (rows.length >= 2) {
        selA.value = String(Math.max(0, rows.length - 2));
        selB.value = String(rows.length - 1);
      }
    }

    function renderComparatorResult() {
      const code = document.getElementById("compIndicator").value;
      const meta = INDICATORS[code];
      const rows = RECORDS.filter(r => r.code === code && r.value !== null);
      const rA = rows[Number(document.getElementById("compPeriodA").value)];
      const rB = rows[Number(document.getElementById("compPeriodB").value)];
      const box = document.getElementById("compResultBox");
      if (!rA || !rB) {
        box.innerHTML = `<span class="text-slate-500">Chưa đủ 2 kỳ dữ liệu xác minh để so sánh.</span>`;
        return;
      }
      const diff = rB.value - rA.value;
      const diffUnit = meta.unit === "%" ? "đpt" : meta.unit;
      const sign = diff > 0 ? "+" : "";
      const diffColor = diff > 0 ? "text-emerald-800 bg-emerald-50 border-emerald-200" : (diff < 0 ? "text-rose-800 bg-rose-50 border-rose-200" : "text-slate-700 bg-slate-100 border-slate-200");
      box.innerHTML = `
        <div class="grid grid-cols-3 gap-2 items-center text-center mb-3">
          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-[11px] text-slate-500">Kỳ A: ${rA.period}</div>
            <div class="text-lg font-bold text-slate-900 tabular-nums">${formatNum(rA.value, 2)} ${meta.unit}</div>
            <a href="${rA.url}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-blue-800 hover:underline">${rA.status}&nbsp;&#8599;</a>
          </div>
          <div class="p-2.5 rounded-lg border ${diffColor}">
            <div class="text-[10px] uppercase font-semibold">Chênh lệch (B - A)</div>
            <div class="text-base font-bold tabular-nums">${sign}${formatNum(diff, 2)} ${diffUnit}</div>
          </div>
          <div class="p-2.5 rounded-lg bg-white border border-slate-200">
            <div class="text-[11px] text-slate-500">Kỳ B: ${rB.period}</div>
            <div class="text-lg font-bold text-slate-900 tabular-nums">${formatNum(rB.value, 2)} ${meta.unit}</div>
            <a href="${rB.url}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-blue-800 hover:underline">${rB.status}&nbsp;&#8599;</a>
          </div>
        </div>
        <div class="text-[11px] text-slate-600">Phương pháp: <strong>${meta.method}</strong> • So sánh cùng đơn vị, cùng phạm vi thống kê.</div>
      `;
    }

    function copyExecutiveBrief() {
      const brief = unesc(buildBrief());
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(brief).then(() => showToast("Đã sao chép Bản tin vĩ mô sẵn sàng dán vào Email/Google Docs.")).catch(() => fallbackCopy(brief));
      } else {
        fallbackCopy(brief);
      }
    }

    // =========================================================================
    // 10. INTERNATIONAL ORGANISATIONS VIEW
    // =========================================================================
    const ORG_COLORS = { "IMF": "#0F2544", "World Bank": "#0369A1", "ADB": "#0F766E", "AMRO": "#B45309" };

    function fmtForecast(v) {
      if (v === null || v === undefined) return '<span class="text-slate-400">—</span>';
      if (typeof v === "string") return `<span class="text-rose-800 font-medium">${v}</span>`;
      return `<span class="font-semibold text-slate-900 tabular-nums">${formatNum(v, 1)}</span>`;
    }

    function renderIntlView() {
      // Forecast table
      document.getElementById("intlForecastBody").innerHTML = INTL_FORECASTS.map(f => `
        <tr class="hover:bg-slate-50 ${f.latest ? "" : "text-slate-500"}">
          <td class="py-2 px-2.5">
            <div class="flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full shrink-0" style="background:${ORG_COLORS[f.org]}"></span>
              <span class="font-semibold text-slate-900">${f.org}</span>
              ${f.latest ? "" : '<span class="text-[10px] px-1 rounded bg-slate-100 border border-slate-200">bản trước</span>'}
            </div>
            <div class="text-[11px] text-slate-500 mt-0.5">${f.pub}</div>
          </td>
          <td class="py-2 px-2.5 whitespace-nowrap tabular-nums">${f.date}</td>
          <td class="py-2 px-2.5 text-right whitespace-nowrap">${fmtForecast(f.gdp26)}</td>
          <td class="py-2 px-2.5 text-right whitespace-nowrap">${fmtForecast(f.gdp27)}</td>
          <td class="py-2 px-2.5 text-right whitespace-nowrap">${fmtForecast(f.cpi26)}</td>
          <td class="py-2 px-2.5 text-right whitespace-nowrap">${fmtForecast(f.cpi27)}</td>
          <td class="py-2 px-2.5 whitespace-nowrap">
            <a href="${f.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline font-medium">Mở&nbsp;&#8599;</a>
            <div><span class="text-[10px] px-1.5 py-0.5 rounded border ${statusBadgeClass(f.status)}">${f.status === "Chính thức" ? "Gốc" : "Thứ cấp"}</span></div>
          </td>
        </tr>`).join("");

      // Forecast chart
      destroyChart("intlForecastChart");
      const fc = INTL_FORECASTS.slice().sort((a, b) => b.gdp26 - a.gdp26);
      const actual9m = RECORDS.find(r => r.code === "GDP_YOY_CUM" && r.period === "9T/2026");
      state.charts.intlForecastChart = new Chart(document.getElementById("intlForecastChart"), {
        type: "bar",
        data: {
          labels: fc.map(f => f.short),
          datasets: [
            { type: "bar", label: "Dự báo GDP 2026 (%)", data: fc.map(f => f.gdp26), backgroundColor: fc.map(f => ORG_COLORS[f.org] + (f.latest ? "" : "66")), borderRadius: 5, maxBarThickness: 38, order: 2 },
            { type: "line", label: "Thực hiện 9T/2026 (tham chiếu, khác kỳ)", data: fc.map(() => actual9m ? actual9m.value : null), borderColor: "#B91C1C", borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, order: 1 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatNum(ctx.parsed.y, ctx.datasetIndex === 0 ? 1 : 2)}%` } }
          },
          scales: {
            y: { beginAtZero: true, suggestedMax: 10, grid: { color: "#F1F5F9" }, ticks: { callback: v => v + "%" } },
            x: { grid: { display: false }, ticks: { font: { size: 10 } } }
          }
        }
      });

      // Topic filter
      const bar = document.getElementById("intlTopicBar");
      const chip = (key, label) => `<button type="button" data-intl-topic="${key}" class="pill-btn ${state.intlTopic === key ? "active" : "text-slate-700 hover:bg-slate-50"} px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-200">${label}</button>`;
      bar.innerHTML = chip("all", "Tất cả") + INTL_TOPICS.map(t => chip(t.key, t.label)).join("");
      bar.querySelectorAll("[data-intl-topic]").forEach(b => b.addEventListener("click", () => {
        state.intlTopic = b.getAttribute("data-intl-topic");
        renderIntlView();
      }));

      const cell = v => v ? `<td class="py-2.5 px-3 text-slate-700 leading-relaxed">${v}</td>` : `<td class="py-2.5 px-3 text-slate-300">—</td>`;
      document.getElementById("intlMatrixBody").innerHTML = INTL_TOPICS
        .filter(t => state.intlTopic === "all" || state.intlTopic === t.key)
        .map(t => {
          const m = INTL_MATRIX[t.key];
          return `<tr class="hover:bg-slate-50"><td class="py-2.5 px-3 font-semibold text-slate-900">${t.label}</td>${cell(m.imf)}${cell(m.amro)}${cell(m.wb)}${cell(m.adb)}</tr>`;
        }).join("");

      // Ratings
      const ladder = ["BB", "BB+", "BBB-"];
      document.getElementById("intlRatings").innerHTML = INTL_RATINGS.map(r => `
        <div class="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="font-bold text-slate-900 w-20">${r.agency}</span>
              <span class="text-lg font-bold tabular-nums ${r.change === "up" ? "text-emerald-800" : "text-slate-900"}">${r.rating}${r.change === "up" ? " ↑" : ""}</span>
              <span class="text-[10px] px-1.5 py-0.5 rounded border bg-white border-slate-200 text-slate-600">${r.outlook}</span>
            </div>
            <span class="text-[10px] font-medium px-1.5 py-0.5 rounded border bg-amber-50 border-amber-200 text-amber-800 whitespace-nowrap">Cách hạng đầu tư ${r.notches} bậc</span>
          </div>
          <div class="text-[11px] text-slate-500 mt-1">${r.date}</div>
          <p class="text-slate-600 mt-1 leading-relaxed">${r.note}</p>
          <a href="${r.url}" target="_blank" rel="noopener noreferrer" class="text-[11px] text-blue-800 hover:underline font-medium">Nguồn đối chiếu&nbsp;&#8599;</a>
        </div>`).join("");

      // Ấn phẩm mới nhất & trang Việt Nam
      document.getElementById("intlOrgCards").innerHTML = INTL_ORGS.map(g => `
        <div class="rounded-lg border border-slate-200 border-t-4 ${g.color} p-3.5 bg-white flex flex-col gap-2 text-xs">
          <div class="font-bold text-slate-900">${g.org}</div>
          <div>
            <div class="text-[11px] text-slate-500 tabular-nums">${g.latest.date}</div>
            <a href="${g.latest.url}" target="_blank" rel="noopener noreferrer" class="font-semibold text-blue-800 hover:underline">${g.latest.title}&nbsp;&#8599;</a>
            <p class="text-slate-600 mt-0.5 leading-relaxed">${g.latest.desc}</p>
          </div>
          <div class="text-[11px] text-slate-500"><span class="font-medium text-slate-600">Kỳ tiếp theo:</span> ${g.next}</div>
          <ul class="mt-auto pt-2 border-t border-slate-100 space-y-1">
            ${g.links.map(i => `<li><a href="${i.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline">${i.label}&nbsp;&#8599;</a></li>`).join("")}
          </ul>
        </div>`).join("");
    }

    // =========================================================================
    // 11. BANKING VIEW
    // =========================================================================
    function renderBankingView() {
      document.getElementById("bankKpiGrid").innerHTML = buildBankKpis().map(c => `
        <div class="bg-white border border-slate-200 border-t-4 ${c.accent} rounded-xl p-4 shadow-sm flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-2 mb-2">
              <span class="text-xs font-semibold text-slate-600 leading-snug">${c.title}</span>
              <span class="text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0 ${statusBadgeClass(c.status)}">${c.status === "Nguồn thứ cấp đối chiếu" ? "Qua báo chí" : c.status}</span>
            </div>
            <div class="text-2xl font-bold text-slate-900 tabular-nums tracking-tight">${c.value}</div>
            <div class="text-xs font-medium text-slate-700 mt-0.5">${c.period}</div>
            <div class="text-[11px] text-slate-500 mt-1.5">${c.sub}</div>
          </div>
          <div class="mt-3 pt-2.5 border-t border-slate-100 text-[11px]">
            <a href="${c.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline font-medium">${c.src}&nbsp;&#8599;</a>
          </div>
        </div>`).join("");

      // Credit chart
      destroyChart("bankCreditChart");
      const crs = getSeries("CREDIT_YTD", "ytd");
      state.charts.bankCreditChart = new Chart(document.getElementById("bankCreditChart"), {
        type: "line",
        data: {
          labels: crs.map(d => d.period.slice(0, 5)),
          datasets: [
            { label: "Tín dụng (% so cuối 2025)", data: crs.map(d => d.value), borderColor: "#0F2544", backgroundColor: "rgba(15,37,68,0.08)", fill: true, tension: 0.2, pointRadius: 4 },
            { label: "Định hướng ~15%", data: crs.map(() => T.credit), borderColor: "#B91C1C", borderDash: [6, 4], borderWidth: 1.5, pointRadius: 0 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } }, tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${formatNum(ctx.parsed.y, 2)}%` } } }, scales: { y: { beginAtZero: true, suggestedMax: 16, ticks: { callback: v => v + "%" } }, x: { grid: { display: false } } } }
      });

      // NPL chart
      destroyChart("bankNplChart");
      const all = getSeries("NPL_ONBS", "all"), ex5 = getSeries("NPL_EX5", "all");
      const labels = Array.from(new Set([...all, ...ex5].map(d => d.period))).sort((a, b) => a.split("/").reverse().join("").localeCompare(b.split("/").reverse().join("")));
      const mA = new Map(all.map(d => [d.period, d.value])), mE = new Map(ex5.map(d => [d.period, d.value]));
      state.charts.bankNplChart = new Chart(document.getElementById("bankNplChart"), {
        type: "bar",
        data: {
          labels: labels.map(l => l.slice(3)),
          datasets: [
            { label: "Toàn hệ thống", data: labels.map(l => mA.get(l) ?? null), backgroundColor: "#B91C1C", borderRadius: 4, maxBarThickness: 34 },
            { label: "Loại trừ 5 NH đặc biệt", data: labels.map(l => mE.get(l) ?? null), backgroundColor: "#F59E0B", borderRadius: 4, maxBarThickness: 34 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } } }, scales: { y: { beginAtZero: true, suggestedMax: 4, ticks: { callback: v => v + "%" } }, x: { grid: { display: false } } } }
      });

      // Rates
      const BR = buildBankRates();
      const rateRow = (name, value, sub) => `
        <tr>
          <td class="py-2 pr-2"><div class="font-medium text-slate-900">${name}</div>${sub || ""}</td>
          <td class="py-2 text-right text-base font-bold tabular-nums text-slate-900 whitespace-nowrap align-top">${value}</td>
        </tr>`;
      document.getElementById("bankRatesBody").innerHTML =
        `<tr><td colspan="2" class="pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Lãi suất điều hành</td></tr>` +
        BR.policy.map(([name, r]) => rateRow(name, fv(r))).join("") +
        `<tr><td colspan="2" class="pb-3 pt-1.5 text-[11px] text-slate-600 leading-relaxed">
          <div>Căn cứ: ${BANK_RATES_TEXT.basisDoc} ${cr(BR.basisRec)}</div>
          <div class="mt-1">${BANK_RATES_TEXT.confirm.text} ${cite(BANK_RATES_TEXT.confirm.src)}</div>
        </td></tr>` +
        `<tr><td colspan="2" class="pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Lãi suất thị trường</td></tr>` +
        BR.market.map(m => rateRow(m.name, fv(m.rec), `<div class="text-[11px] text-slate-500 mt-0.5">${m.note} ${cr(m.rec)}</div>`)).join("");

      // Ratio bars
      document.getElementById("bankRatioBars").innerHTML = BANK_RATIO_CFG.map(cfg => {
        const rec = L(cfg.code); const r = { ...cfg, name: INDICATORS[cfg.code] ? INDICATORS[cfg.code].name : cfg.code, value: rec ? rec.value : 0, date: rec ? rec.period : "⚠", url: rec ? rec.url : "#" };
        const max = r.limit * 1.15;
        const pct = Math.min(100, r.value / max * 100), lim = r.limit / max * 100;
        const usage = r.value / r.limit;
        const color = r.ref ? "bg-slate-500" : usage >= 0.9 ? "bg-rose-600" : usage >= 0.75 ? "bg-amber-500" : "bg-emerald-600";
        return `
        <div class="text-xs">
          <div class="flex items-center justify-between mb-1">
            <span class="font-medium text-slate-800">${r.name} <span class="font-normal text-slate-500">(${r.date})</span></span>
            <span class="font-bold tabular-nums text-slate-900">${fv(rec)}%</span>
          </div>
          <div class="relative h-3 rounded bg-slate-100">
            <div class="absolute inset-y-0 left-0 rounded ${color}" style="width:${pct}%"></div>
            <div class="absolute -top-1 -bottom-1 w-0.5 ${r.ref ? "border-l-2 border-dashed border-slate-500" : "bg-slate-900"}" style="left:${lim}%" title="${r.limitLabel}"></div>
          </div>
          <div class="text-[11px] text-slate-500 mt-1">${r.limitLabel}${r.ref ? "" : ` • Đã dùng ${formatNum(usage * 100, 0)}% giới hạn`} <a href="${r.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline">&#8599;</a></div>
        </div>`;
      }).join("");

      // Timeline
      const tagColor = t => ({ "Basel III": "bg-blue-50 text-blue-900 border-blue-200", "Tỷ lệ an toàn": "bg-indigo-50 text-indigo-900 border-indigo-200", "Thanh khoản": "bg-sky-50 text-sky-900 border-sky-200", "Nợ xấu": "bg-rose-50 text-rose-900 border-rose-200", "Chất lượng tín dụng": "bg-rose-50 text-rose-900 border-rose-200", "Tái cơ cấu": "bg-amber-50 text-amber-900 border-amber-200" }[t] || "bg-slate-50 text-slate-700 border-slate-200");
      const toDate = d => { const [dd, mm, yy] = d.split("/").map(Number); return new Date(yy, mm - 1, dd); };
      const today = new Date(); today.setHours(0, 0, 0, 0);
      // Chỉ hiển thị văn bản ban hành trong 12 tháng gần nhất (cuốn chiếu theo ngày xem)
      const regFrom = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
      const regs = BANK_REGS.filter(r => toDate(r.issued) >= regFrom);
      document.getElementById("bankRegTimeline").innerHTML = regs.map(r => {
        const st = CITE_STYLE[r.src.type];
        let eff = "";
        if (r.effective) {
          const inForce = toDate(r.effective) <= today;
          eff = `<span class="text-[10px] px-1.5 py-0.5 rounded border ${inForce ? "bg-slate-50 text-slate-700 border-slate-200" : "bg-orange-50 text-orange-800 border-orange-200"}">${inForce ? "Hiệu lực từ" : "Sắp hiệu lực"} ${r.effective}</span>`;
        } else if (r.effNote) {
          eff = `<span class="text-[10px] px-1.5 py-0.5 rounded border bg-slate-50 text-slate-700 border-slate-200">${r.effNote}</span>`;
        }
        const alt = r.alt ? ` <a href="${r.alt.url}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-slate-500 hover:text-blue-800 underline decoration-dotted">${r.alt.name}&nbsp;&#8599;</a>` : "";
        return `
        <li class="ml-4">
          <span class="absolute -left-[7px] mt-1.5 w-3 h-3 rounded-full bg-white border-2 border-blue-900"></span>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-semibold tabular-nums text-slate-500" title="Ngày ban hành">Ban hành ${r.issued}</span>
            ${eff}
            <span class="text-[10px] px-1.5 py-0.5 rounded border ${tagColor(r.tag)}">${r.tag}</span>
          </div>
          <p class="text-sm font-semibold text-slate-900 mt-0.5">${r.title}</p>
          <p class="text-xs text-slate-600">${r.body}</p>
          <div class="mt-1 flex flex-wrap items-center gap-1.5">
            <a href="${r.src.url}" target="_blank" rel="noopener noreferrer" title="${st.tag}: ${r.src.name}" class="cite inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border ${st.cls} hover:underline"><b>${st.tag}</b> · ${r.src.name}&nbsp;&#8599;</a>${alt}
            ${r.note ? `<span class="text-[10px] text-slate-400 italic">${r.note}</span>` : ""}
          </div>
        </li>`;
      }).join("");

      // Basel roadmap
      document.getElementById("baselHead").innerHTML = `<th class="py-2 px-3 text-left font-semibold">Chỉ tiêu</th>` + BASEL_ROADMAP.dates.map(d => `<th class="py-2 px-2 font-semibold tabular-nums">${d}</th>`).join("");
      document.getElementById("baselBody").innerHTML = BASEL_ROADMAP.rows.map(r => `<tr><td class="py-2 px-3 text-left font-semibold text-slate-900">${r.name}</td>${r.values.map(v => `<td class="py-2 px-2 tabular-nums ${v === "100%" ? "bg-emerald-50 text-emerald-900 font-semibold" : "text-slate-700"}">${v}</td>`).join("")}</tr>`).join("") +
        `<tr><td colspan="${BASEL_ROADMAP.dates.length + 1}" class="py-2 px-3 text-left text-[11px] text-slate-500">LCR: tối thiểu 50% từ 01/10/2028, tăng 10 đpt mỗi năm. NSFR: 90% → 95% → 100%. Ngân hàng đủ điều kiện có thể đăng ký áp dụng sớm. <a href="${BASEL_ROADMAP.url}" target="_blank" rel="noopener noreferrer" class="text-blue-800 hover:underline">Nguồn&nbsp;&#8599;</a></td></tr>`;

      // Links
      document.getElementById("bankLinks").innerHTML = BANK_LINKS.map(l => `
        <a href="${l.url}" target="_blank" rel="noopener noreferrer" class="block p-3 rounded-lg border border-slate-200 bg-slate-50 hover:border-blue-800">
          <div class="text-xs font-semibold text-blue-800">${l.label}&nbsp;&#8599;</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${l.desc}</div>
        </a>`).join("");
    }

    function fallbackCopy(text) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast("Đã sao chép vào bộ nhớ tạm.");
      } catch (e) {
        showToast("Không thể sao chép tự động trên trình duyệt này.");
      }
      document.body.removeChild(ta);
    }

    // Tay cầm cho kiểm thử tự động (không dùng trong giao diện)
    window.GSATVM_APP = { buildBrief, buildKpiCards, buildBankKpis, buildBankRates, buildRiskSignals, buildPillars, buildCommentary, MISSING, RECORDS, switchTab };
})();
