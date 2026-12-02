/* =========================================================
   model/real.js — 실물·물가 탭 계산 (DOM 없음, 순수 함수)
   원본: index.html loadT2(/t2: corporate·labor·consumer) · loadT1(원자재 모멘텀 · liq.inflation)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  /** 'YYYY-MM' → 'YYYY-MM-01' (차트·날짜 도우미가 쓰는 모양으로) */
  const ymd = s => { const t = String(s || ''); return /^\d{4}-\d{2}$/.test(t) ? t + '-01' : t.slice(0, 10); };
  /** 원본 라벨의 이모지 제거 */
  const noEmoji = s => String(s || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  const maxStr = arr => arr.filter(Boolean).sort().pop() || null;

  /* ---------- 성장: GDPNow · 지역 연준 제조업/서비스업 ----------
     원본 loadT2 Section 1 (corp.gdpNow, corp.mfg, corp.svc) */
  const KR_REGION = [[/\bNY\b/g, '뉴욕'], [/\bPhilly\b/g, '필라델피아'], [/\bDallas\b/g, '댈러스'], [/\bRichmond\b/g, '리치먼드'], [/\bKansas City\b/g, '캔자스시티']];
  const krRegion = s => KR_REGION.reduce((a, [re, k]) => a.replace(re, k), String(s || ''));
  const SIG_LV = { green: 'good', yellow: 'warn', red: 'bad' };

  function region(d) {
    if (!d || typeof d !== 'object') return null;
    const hist = (d.hist || []).filter(h => h && h.date);
    const sh = (d.seriesHist || []).filter(s => s && Array.isArray(s.data));
    const n = sh.length;
    const allLabels = (d.labels || []).map(krRegion);
    // 원본은 labels[i] ↔ seriesHist[i] 로 짝지어 그린다. labels 가 더 길면 뒤쪽은 데이터가 없는 지역
    const used = sh.map((_, i) => allLabels[i] || `지수 ${i + 1}`);
    const dropped = allLabels.slice(n);
    // 복합 평균이 실제로 받은 지역 지수들의 평균인지 확인 (소수 1자리 반올림 오차 허용)
    let avgOk = n > 0 && hist.length > 0;
    hist.forEach((h, i) => {
      const v = sh.map(s => num(s.data[i])).filter(x => x != null);
      if (!v.length || num(h.composite) == null) return;
      if (Math.abs(v.reduce((a, b) => a + b, 0) / v.length - h.composite) > 0.051) avgOk = false;
    });
    const sig = d.signal || {};
    const label = noEmoji(sig.label);
    const cut = label.indexOf('—');
    return {
      cur: num(d.current), prev: num(d.prev), delta: num(d.delta), asOf: d.asOf || null,
      count: num(d.count) != null ? d.count : n, used, dropped, avgOk,
      labels: hist.map(h => ymd(h.date)),
      composite: hist.map(h => num(h.composite)),
      series: sh.map((s, i) => ({ name: used[i], data: hist.map((_, k) => num(s.data[k])) })),
      sig: cut > 0 ? label.slice(0, cut).trim() : label,
      sigDesc: cut > 0 ? label.slice(cut + 1).trim() : '',
      lv: SIG_LV[sig.level] || 'neu',
    };
  }

  M.growth = function (src) {
    const C = (src.t2 || {}).corporate || {};
    const g = C.gdpNow || {};
    const gv = num(g.current);
    // 원본 색 기준: ≥2.5 건강한 성장 / 0~2.5 둔화 구간 / <0 역성장
    const [gSt, gLv] = gv == null ? [null, 'neu'] : gv >= 2.5 ? ['건강한 성장', 'good'] : gv >= 0 ? ['둔화 구간', 'warn'] : ['역성장', 'bad'];
    let qtr = null;
    const qm = String(g.qtrDate || '').match(/^(\d{4})-(\d{2})/);
    if (qm) qtr = `${qm[1]}년 ${Math.floor((+qm[2] - 1) / 3) + 1}분기`;
    const c = g.components;
    const comps = c ? [['PCE (소비)', c.pce], ['민간투자', c.investment], ['재고 변동', c.inventories], ['순수출', c.netExports], ['정부지출', c.government]]
      .map(([label, v]) => ({ label, v: num(v) })).filter(x => x.v != null) : [];
    const totAbs = comps.reduce((a, x) => a + Math.abs(x.v), 0) || 1;
    comps.forEach(x => { x.pct = Math.round(Math.abs(x.v) / totAbs * 100); });
    return {
      gdp: { v: gv, st: gSt, lv: gLv, delta: num(g.delta), asOf: g.asOf || null, qtr, comps, warn: !!g.qualityWarning, warnReason: g.warningReason || '' },
      mfg: region(C.mfg), svc: region(C.svc),
      asOf: g.asOf || (C.mfg && C.mfg.asOf) || null, releasedAt: g.releasedAt || null,
    };
  };
  M.growth.needs = ['t2'];

  /* ---------- 고용 파이프라인 5단계 ----------
     원본 loadT2 Section 2: 단계별 신호(s1Lvl~s5Lvl) · 표시값 · 히트 행 */
  const LV = { green: 'good', amber: 'warn', red: 'bad', cb: 'crit', n: 'neu' };
  M.labor = function (src) {
    const L = (src.t2 || {}).labor || {};
    const jL = L.jolts || {}, tH = L.tempHelp || {}, ic = L.ic4wsa || {}, pM = L.payems || {}, sH = L.sahm || {}, uR = L.unrate || {};
    const jc = num(jL.current), tc = num(tH.current), td = num(tH.delta), iy = num(ic.yoy), m3 = num(pM.mma3), lt = num(pM.latest), sc = num(sH.current), uc = num(uR.current);

    const s1 = jc == null ? 'n' : jL.decline3m ? 'amber' : 'green';
    const s2 = tc == null ? 'n' : tH.consecNeg ? 'red' : (td != null && td < 0 ? 'amber' : td == null ? 'n' : 'green');
    const s3 = ic.circuitBreaker ? 'cb' : iy == null ? 'n' : iy >= 10 ? 'red' : iy >= 5 ? 'amber' : 'green';
    const s4 = pM.circuitBreaker ? 'cb' : m3 == null ? 'n' : m3 < 100 ? 'red' : m3 < 150 ? 'amber' : 'green';
    const s5 = sH.triggered ? 'red' : sc == null ? 'n' : (sc >= 0.3 ? 'amber' : 'green');
    const fail = '수신 실패';

    const icMain = num(ic.icsaLatest) != null ? ic.icsaLatest : num(ic.current);
    const ser = sH.series || [];
    const sahmDelta = ser.length >= 2 && num(ser[ser.length - 1].value) != null && num(ser[ser.length - 2].value) != null
      ? +((ser[ser.length - 1].value - ser[ser.length - 2].value).toFixed(2)) : null;
    const nfpGap = lt != null && m3 != null ? lt - m3 : null;

    const stages = [
      { key: 'jolts', name: 'JOLTS 구인건수', short: '구인(JOLTS)', sig: s1, asOf: jL.asOf, freq: 'm',
        badge: s1 === 'n' ? fail : s1 === 'amber' ? '3개월 연속 하락' : '정상',
        main: jc != null ? (jc / 1000).toFixed(2) + 'M' : '—', sub: null,
        heat: { label: '전년 대비', v: num(jL.yoy), d: 1, unit: '%' } },
      { key: 'temp', name: '임시직 고용', short: '임시직', sig: s2, asOf: tH.asOf, freq: 'm',
        badge: s2 === 'red' ? '해고 전조' : s2 === 'amber' ? '감소 중' : s2 === 'n' ? fail : '정상',
        main: tc != null ? nf(tc, 1) + 'K' : '—', sub: null,
        heat: { label: '전월 대비', v: td, d: 1, unit: 'K' } },
      { key: 'ic4wsa', name: '실업수당 신규 청구', short: '실업수당 청구', sig: s3, asOf: ic.asOf, freq: 'w',
        badge: s3 === 'cb' ? '서킷브레이커' : s3 === 'red' ? '전년 대비 +10% 급증' : s3 === 'amber' ? '증가 추세' : s3 === 'n' ? fail : '정상',
        main: icMain != null ? Math.round(icMain / 1000) + 'K' : '—',
        sub: num(ic.current) != null ? `4주 평균 ${Math.round(ic.current / 1000)}K` : null,
        heat: { label: '전년 대비', v: iy, d: 1, unit: '%' } },
      { key: 'payems', name: 'NFP 비농업 신규고용', short: 'NFP', sig: s4, asOf: pM.asOf, freq: 'm',
        badge: s4 === 'cb' ? '서킷브레이커' : s4 === 'red' ? '3개월 평균 100K 미만' : s4 === 'amber' ? '둔화 감시' : s4 === 'n' ? fail : '정상',
        main: lt != null ? signed(lt, 0, 'K') : '—',
        sub: m3 != null ? `3개월 평균 ${signed(m3, 0, 'K')}` : null,
        heat: { label: '3개월 평균 대비', v: nfpGap, d: 0, unit: 'K' } },
      { key: 'sahm', name: '실업률 · 샴 룰', short: '샴 룰', sig: s5, asOf: sH.asOf, freq: 'm',
        badge: s5 === 'red' ? '침체 확정' : s5 === 'amber' ? '경계 구간' : s5 === 'n' ? fail : '안전',
        main: uc != null && sc != null ? `${uc.toFixed(1)}% / ${sc.toFixed(2)}` : uc != null ? uc.toFixed(1) + '%' : sc != null ? sc.toFixed(2) : '—',
        sub: uc != null && num(uR.prev) != null ? `실업률 전월 ${uR.prev.toFixed(1)}%` : null,
        heat: { label: '샴 룰 전월 대비', v: sahmDelta, d: 2, unit: '' } },
    ];
    stages.forEach(s => { s.lv = LV[s.sig]; });
    return { stages, joltsYoy: num(jL.yoy), icYoy: iy, asOf: jL.asOf || null, releasedAt: jL.releasedAt || null };
  };
  M.labor.needs = ['t2'];

  /* ---------- 소비자 건강 3단계 + 저축률 vs 연체율 ----------
     원본 loadT2 Section 3: consSig · 단계별 배지 · 다이버전스(3MMA 기울기) 구간 */
  const consSig = o => (!o || num(o.current) == null) ? 'n' : (['red', 'yellow', 'green'].includes(o.sig) ? o.sig : 'n');
  const CLV = { red: 'bad', yellow: 'warn', green: 'good', n: 'neu' };
  const CTXT = {
    umc: { red: '전년 대비 급락', yellow: '3개월 하락', green: '안정' },
    psav: { red: '비상금 고갈', yellow: '주의', green: '안정' },
    delinq: { red: '임계점 돌파', yellow: '주의', green: '안정' },
    retail: { red: '소비 붕괴', yellow: '일시 위축', green: '실질 성장' },
  };
  const card = (o, k) => { const s = consSig(o); return { sig: s, lv: CLV[s], badge: s === 'n' ? '수신 실패' : CTXT[k][s] }; };

  M.consumer = function (src) {
    const C = (src.t2 || {}).consumer || {};
    const u = C.umcsent || {}, p = C.psavert || {}, dq = C.delinq || {}, r = C.realRetail || {};
    const umc = Object.assign(card(u, 'umc'), { cur: num(u.current), mma3: num(u.mma3), yoy: num(u.yoy), asOf: u.asOf, avg12: num(u.avg12),
      series: (u.series || []).filter(x => x && x.date).map(x => ({ date: ymd(x.date), v: num(x.value) })) });
    const psav = Object.assign(card(p, 'psav'), { cur: num(p.current), delta: num(p.delta), mma3: num(p.mma3), asOf: p.asOf });
    const delinq = Object.assign(card(dq, 'delinq'), { cur: num(dq.current), prev: num(dq.prev), yoyDelta: num(dq.yoyDelta), asOf: dq.asOf });
    const rs = (r.series || []).filter(x => x && x.date);
    const mm = {}; (r.mma3Series || []).forEach(x => { if (x && x.date) mm[ymd(x.date)] = num(x.value); });
    const retail = Object.assign(card(r, 'retail'), { cur: num(r.current), mma3: num(r.mma3), nominal: num(r.nominalMom), asOf: r.asOf,
      series: rs.map(x => ({ date: ymd(x.date), v: num(x.value), m3: mm[ymd(x.date)] ?? null })) });

    // 저축률(월간) vs 연체율(분기) — 분기 값을 월간 축에 계단식으로 맞춘다
    let div = null;
    const ps = (p.series5y || []).filter(x => x && x.date), ds = (dq.series5y || []).filter(x => x && x.date);
    if (ps.length && ds.length) {
      const labels = ps.map(x => ymd(x.date));
      const months = labels.map(d => d.slice(0, 7));
      const psa = ps.map(x => num(x.value));
      // 원본은 '2021-10-01' <= '2021-10' 문자열 비교라 분기 값이 한 달 늦게 반영된다 → 월(YYYY-MM)로 비교해 분기 첫 달부터 반영
      const del = months.map(m => { let v = null; for (const q of ds) { if (String(q.date).slice(0, 7) <= m) v = num(q.value); else break; } return v; });
      const mma3 = vals => vals.map((v, i, a) => { if (i < 2) return null; const t = [a[i], a[i - 1], a[i - 2]]; if (t.some(x => x == null)) return null; return +(t.reduce((s, x) => s + x, 0) / 3).toFixed(3); });
      const p3 = mma3(psa), d3 = mma3(del);
      // 가위 벌어짐: 저축률 3MMA 하락 & 연체율 3MMA 상승이 동시에
      const on = psa.map((_, i) => i >= 1 && p3[i] != null && p3[i - 1] != null && d3[i] != null && d3[i - 1] != null && p3[i] < p3[i - 1] && d3[i] > d3[i - 1]);
      const ranges = []; let st = null;
      on.forEach((x, i) => { if (x && st === null) st = i; if (!x && st !== null) { ranges.push([st, i - 1]); st = null; } });
      if (st !== null) ranges.push([st, on.length - 1]);
      div = { labels, psa, del, ranges, now: on[on.length - 1] === true, months: on.filter(Boolean).length };
    }
    return { umc, psav, delinq, retail, divCB: !!C.divCB, div, asOf: u.asOf || p.asOf || null, releasedAt: u.releasedAt || null };
  };
  M.consumer.needs = ['t2'];

  /* ---------- 원자재 모멘텀 (12종) ----------
     원본 loadT1 COMM_ARR/COMM_TILES: 1개월 등락률 = 3개월 종가에서 21번째 전(20거래일 전) 대비, ±5% 신호 */
  const COMM = [['CL=F', 'WTI 원유'], ['BZ=F', '브렌트유'], ['NG=F', '천연가스'], ['URA', '우라늄 (URA)'], ['HG=F', '구리'], ['ALI=F', '알루미늄'],
    ['GC=F', '금'], ['SI=F', '은'], ['ZW=F', '밀'], ['ZS=F', '대두'], ['LBR=F', '목재'], ['BDRY', '건화물 운임']];
  const COMM_T = COMM.map(c => c[0]);
  const QKEY = 'quotes/' + COMM_T.join(',');
  const CKEY = t => `chart/${t}/3mo`;
  M.commod = function (src) {
    const Q = (src[QKEY] || {}).quotes || {};
    const items = COMM.map(([t, name]) => {
      const q = Q[t] || {};
      const price = num(q.price);
      const ch = src[CKEY(t)];
      const closes = ch && !ch.error && Array.isArray(ch.closes) ? ch.closes : [];
      const i20 = Math.max(closes.length - 21, 0);
      const p20 = closes[i20] ?? null, lst = closes[closes.length - 1] ?? null;
      const c1m = (num(p20) != null && p20 > 0 && num(lst) != null) ? +((lst - p20) / p20 * 100).toFixed(1) : null;
      const [st, lv] = c1m == null ? [null, 'neu'] : c1m >= 5 ? ['압력', 'bad'] : c1m <= -5 ? ['완화', 'good'] : ['중립', 'neu'];
      return { t, name, price, cur: q.currency || null, chg1d: num(q.pctChange), chg1m: c1m, st, lv, date: price != null ? (q.date || null) : null, hasChart: closes.length > 0 };
    });
    const got = items.filter(x => x.price != null).length, charts = items.filter(x => x.hasChart).length;
    return {
      items, got, charts, total: COMM.length,
      press: items.filter(x => x.st === '압력'), ease: items.filter(x => x.st === '완화'), flat: items.filter(x => x.st === '중립'),
      partial: got < COMM.length || charts < COMM.length,
      asOf: maxStr(items.map(x => x.date)),
    };
  };
  M.commod.quotesKey = QKEY;
  M.commod.chartKeys = COMM_T.map(CKEY);
  M.commod.needs = [QKEY].concat(COMM_T.map(CKEY));

  /* ---------- 인플레이션 표 + PPI−CPI ----------
     원본 loadT1 INFL_ROWS · 추세(±0.01 기준 냉각/가열/고착) · PPI−CPI 스프레드 */
  const INFL = [
    ['ppi', 'PPI', '생산자물가지수', 'PPIFIS', '생산·도매 단계에서 매겨지는 가격이에요. 소비자 가격보다 먼저 움직이는 편이에요.'],
    ['cpi', 'CPI', '소비자물가지수', 'CPIAUCSL', '도시 가계가 사는 상품·서비스 전반의 가격이에요. 뉴스에 가장 자주 나오는 물가예요.'],
    ['coreCpi', 'Core CPI', '근원 소비자물가', 'CPILFESL', '값이 크게 출렁이는 식품·에너지를 빼고 계산해요. 바탕에 깔린 물가 흐름을 볼 때 써요.'],
    ['pce', 'PCE', '개인소비지출 물가', 'PCEPI', '가계가 실제로 돈을 쓴 비율대로 품목 무게를 매겨요. 집세 몫이 CPI보다 작아요.'],
    ['corePce', 'Core PCE', '근원 PCE', 'PCEPILFE', '연준이 2% 목표를 맞췄는지 잴 때 쓰는 잣대예요.'],
    ['wages', '시간당 임금', '평균 시간당 임금', 'CES0500000003', '인건비는 서비스 가격에 그대로 얹혀요. 매달 고용보고서에 함께 실려요.'],
  ];
  M.infl = function (src) {
    const I = (src.liq || {}).inflation || {};
    const rows = INFL.map(([key, label, full, id, tip]) => {
      const d = I[key] || {};
      const cur = num(d.curYoY), prev = num(d.prevYoY);
      let trend = null, lv = 'neu';
      if (cur == null || prev == null) { trend = null; }
      else if (cur < prev - 0.01) { trend = '냉각'; lv = 'good'; }
      else if (cur > prev + 0.01) { trend = '가열'; lv = 'bad'; }
      else { trend = '고착'; lv = 'warn'; }
      return { key, label, full, id, tip, cur, prev, asOf: d.asOf || null, released: d.released || null, trend, lv };
    });
    const ppi = num((I.ppi || {}).curYoY), cpi = num((I.cpi || {}).curYoY);
    const sp = ppi != null && cpi != null ? +(ppi - cpi).toFixed(2) : null;
    const spread = { v: sp, st: sp == null ? null : sp > 0 ? '전가 압력' : '마진 압박', lv: sp == null ? 'neu' : sp > 0 ? 'warn' : 'good',
      note: sp == null ? '' : sp > 0 ? '생산 단계 가격이 더 빨리 올라, 시차를 두고 소비자 가격에 얹힐 수 있어요' : '생산자 판매가격 상승률이 소비자물가 상승률보다 높지 않아요. 원본은 이 경우를 마진 압박으로 분류해요' };
    const by = t => rows.filter(r => r.trend === t);
    return { rows, spread, heat: by('가열'), cool: by('냉각'), sticky: by('고착'), n: rows.filter(r => r.trend).length,
      asOf: maxStr(rows.map(r => r.asOf)), releasedAt: maxStr(rows.map(r => r.released)) };
  };
  M.infl.needs = ['liq'];

  /* ---------- 기대 인플레이션 ----------
     원본 loadT1 expectSignal/mkCard: liq.inflation.bei10 · t5y5y (시장, 일간) · mich (설문, 월간) */
  const expSig = (v, type) => {
    if (v == null) return [null, 'neu'];
    if (type === 'market') return v > 2.60 ? ['위험', 'bad'] : v >= 2.40 ? ['주의', 'warn'] : ['안정', 'good'];
    return v > 4.0 ? ['위험', 'bad'] : v >= 3.0 ? ['주의', 'warn'] : ['안정', 'good'];
  };
  M.exp = function (src) {
    const I = (src.liq || {}).inflation || {};
    const mk = (d, type) => {
      d = d || {};
      const v = num(d.current), prev = num(d.prev), dl = num(d.delta);
      const [st, lv] = expSig(v, type);
      return { v, st, lv, asOf: d.asOf || null,
        d1bp: dl != null ? +(dl * 100).toFixed(1) : null,          // 전일 Δ (% → bp)
        d1m: num(d.delta1m),                                        // 1개월 Δ (이미 bp)
        prevBp: v != null && prev != null ? +((v - prev) * 100).toFixed(1) : null }; // 미시간 전월 대비 (bp)
    };
    const bei = mk(I.bei10, 'market'), t5 = mk(I.t5y5y, 'market'), mich = mk(I.mich, 'consumer');
    return { bei, t5, mich, asOf: bei.asOf || t5.asOf || mich.asOf || null };
  };
  M.exp.needs = ['liq'];
})();
