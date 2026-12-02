/* =========================================================
   model/global.js — 글로벌 탭 계산 (DOM 없음, 순수 함수)
   원본: index.html loadT3 9024~9637 (macromonitor.zbbg.kr, 소스 /t3)
   - 다이버전스·동조화 음영은 원본 규칙을 '원 일별 데이터'에서 그대로 계산한다.
     (그릴 때 점을 줄이는 일은 tabs/global.js 가 하고, 구간 위치만 옮긴다)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const ymd = v => String(v || '').slice(0, 10);
  /** [{date,value}] 정리 — 날짜 순, 값은 숫자 아니면 null (원본은 null 도 배열에 둔다) */
  const ser = s => (Array.isArray(s) ? s : []).filter(p => p && p.date).map(p => ({ date: ymd(p.date), value: num(p.value) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const lastOf = s => (s.length ? s[s.length - 1] : null);

  /* ---------- 원본 공통 도우미 ---------- */
  // 원본 rangeStart / drawEngineChart: 오늘에서 n개월·n년 전 (toISOString 날짜)
  function cutoff(range) {
    const d = new Date();
    if (range === '3M') d.setMonth(d.getMonth() - 3);
    else if (range === '6M') d.setMonth(d.getMonth() - 6);
    else if (range === '1Y') d.setFullYear(d.getFullYear() - 1);
    else if (range === '3Y') d.setFullYear(d.getFullYear() - 3);
    else d.setFullYear(d.getFullYear() - 5);
    return d.toISOString().slice(0, 10);
  }
  // 원본 이진탐색 정렬: 각 날짜에 '그 날짜 이전 마지막 관측값' (없으면 null)
  function align(dates, src) {
    const sd = src.map(q => q.date), sv = src.map(q => q.value);
    return dates.map(date => {
      let lo = 0, hi = sd.length - 1, idx = -1;
      while (lo <= hi) { const mid = (lo + hi) >> 1; if (sd[mid] <= date) { idx = mid; lo = mid + 1; } else hi = mid - 1; }
      return idx >= 0 ? sv[idx] : null;
    });
  }
  // 원본 dma10 / dma10arr: 10개 창에 유효값 8개 이상일 때만 유효값 평균
  const dma10 = arr => arr.map((v, i, a) => {
    if (i < 9) return null;
    const sl = a.slice(i - 9, i + 1).filter(x => x != null);
    return sl.length >= 8 ? sl.reduce((s, x) => s + x, 0) / sl.length : null;
  });
  // 원본 buildRanges: true 가 이어지는 [시작, 끝] 구간
  function ranges(arr) {
    const out = []; let rs = null;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && rs === null) rs = i;
      if (!arr[i] && rs !== null) { out.push([rs, i - 1]); rs = null; }
    }
    if (rs !== null) out.push([rs, arr.length - 1]);
    return out;
  }
  const pct = (a, b) => (num(a) != null && num(b) != null && a !== 0 ? (b / a - 1) * 100 : null);
  const firstNum = a => a.find(v => num(v) != null);
  const lastNum = a => { for (let i = a.length - 1; i >= 0; i--) if (num(a[i]) != null) return a[i]; return null; };

  /* ---------- DXY vs Broad Dollar 다이버전스 ----------
     원본 _drawDxyChart: DXY 날짜 기준, Broad·S&P 500 은 이진탐색 정렬.
     10일 이동평균을 3영업일 전과 비교 —
       악성(빨강): DXY 10DMA ≤ 3일 전 & Broad 10DMA > 3일 전
       역방향(초록): DXY 10DMA ≥ 3일 전 & Broad 10DMA < 3일 전
     이동평균은 선택한 기간 안의 데이터로만 계산한다(원본과 같음 — 기간 첫 9일은 음영 없음). */
  const DXY_RANGES = ['3M', '6M', '1Y', '3Y', '5Y'];
  M.gdiv = function (src) {
    const d = src.t3 || {};
    const dxy = ser(d.dxy && d.dxy.series), broad = ser(d.broadDollar && d.broadDollar.series), spy = ser(d.spy5y);
    if (!dxy.length || !broad.length) return { ok: false, asOf: lastOf(dxy) && lastOf(dxy).date };
    const win = {};
    for (const r of DXY_RANGES) {
      const cut = cutoff(r);
      const f = dxy.filter(x => x.date >= cut);
      const labels = f.map(x => x.date), dv = f.map(x => x.value);
      const bv = align(labels, broad), sv = align(labels, spy);
      const D = dma10(dv), B = dma10(bv);
      const test = (i, fn) => { if (i < 3) return false; const dc = D[i], dp = D[i - 3], bc = B[i], bp = B[i - 3]; if (!dc || !dp || !bc || !bp) return false; return fn(dc, dp, bc, bp); };
      const isDiv = dv.map((_, i) => test(i, (dc, dp, bc, bp) => dc <= dp && bc > bp));
      const isRev = dv.map((_, i) => test(i, (dc, dp, bc, bp) => dc >= dp && bc < bp));
      const div = ranges(isDiv), rev = ranges(isRev);
      const n = labels.length, li = n - 1;
      // 마지막 거래일 판정과 그 판정이 이어진 거래일 수
      const state = n && isDiv[li] ? 'div' : n && isRev[li] ? 'rev' : null;
      let run = 0; if (state) { const a = state === 'div' ? isDiv : isRev; for (let i = li; i >= 0 && a[i]; i--) run++; }
      win[r] = {
        labels, dxy: dv, broad: bv, spy: sv.some(v => v != null) ? sv : null,
        bands: div.map(([s, e]) => ({ lv: 'bad', from: s, to: e })).concat(rev.map(([s, e]) => ({ lv: 'good', from: s, to: e }))),
        nDiv: div.length, nRev: rev.length, state, run,
        chgDxy: pct(firstNum(dv), lastNum(dv)), chgBroad: pct(firstNum(bv), lastNum(bv)),
      };
    }
    const w = win['1Y'];
    const STATE = { div: { label: '악성 다이버전스', lv: 'bad' }, rev: { label: '역방향 다이버전스', lv: 'good' } };
    const dl = lastOf(dxy), bl = lastOf(broad), sl = lastOf(spy);
    return {
      ok: true, win, ranges: DXY_RANGES,
      state: w.state, run: w.run, stateLabel: w.state ? STATE[w.state].label : '신호 없음', lv: w.state ? STATE[w.state].lv : 'neu',
      dxyLast: dl, broadLast: bl, spyLast: sl,
      chg1y: { dxy: w.chgDxy, broad: w.chgBroad },
      broadLag: bl && dl && bl.date < dl.date ? bl.date : null,   // Broad 는 연준 H.10 주간 갱신이라 늦다 → 이후 날짜는 직전 값으로 이어진다
      asOf: dl && dl.date,
    };
  };
  M.gdiv.needs = ['t3'];

  /* ---------- 위험 선호 4대 지표 ----------
     원본 Row 2 KPI 카드. 'mma3' 는 원본이 '3MMA' 라고 표기하지만 계산은 최근 3개 관측값(3거래일) 평균이다
     (워커 mma3, 없으면 calcMma3: 최근 20개 중 양수만 → 마지막 3개 평균, 소수 4자리 반올림). */
  const calcMma3 = series => {
    if (!series || series.length < 3) return null;
    const vals = series.slice(-20).map(d => d.value).filter(v => v > 0 && isFinite(v));
    if (vals.length < 3) return null;
    const cur = vals.slice(-3).reduce((s, v) => s + v, 0) / 3;
    const prv = vals.length >= 4 ? vals.slice(-4, -1).reduce((s, v) => s + v, 0) / 3 : cur;
    return { cur: +cur.toFixed(4), prv: +prv.toFixed(4), dir: cur > prv ? 'up' : cur < prv ? 'down' : 'flat' };
  };
  const SIG_LV = { red: 'bad', yellow: 'warn', green: 'good', n: 'neu' };
  M.gcards = function (src) {
    const d = src.t3 || {};
    const out = [];
    // 카드 1: 금/은 비율 — 신호는 워커가 준 그대로 (현재 > 200일 평균이면 red)
    const gsr = d.gsr || {};
    const gCur = num(gsr.current), gDma = num(gsr.dma200);
    const gSig = gCur == null ? 'n' : (['red', 'yellow', 'green'].includes(gsr.sig) ? gsr.sig : 'n');
    out.push({ key: 'gsr', name: '금/은 비율 (GSR)', role: '실물 침체 조기 경보기', v: gCur, vTxt: gCur == null ? '—' : gCur.toFixed(1),
      base: gDma || null, baseTxt: gDma ? gDma.toFixed(1) : null, baseLabel: '200일 평균', spread: num(gsr.spread),
      sig: gSig, state: { red: '안전자산 도피', green: '안정', yellow: '관찰', n: '수신 실패' }[gSig], lv: SIG_LV[gSig], asOf: (lastOf(ser(gsr.series)) || {}).date });
    // 카드 2~4: 현재 vs 3일 평균 — 원본은 비율을 앞단에서 다시 계산하고 신호도 다시 판정한다
    const ratio = (x, o) => {
      x = x || {};
      const s = ser(x.series);
      const mma3 = x.mma3 && num(x.mma3.cur) != null ? x.mma3 : calcMma3(s);
      const cur = num(x.current);
      const spread = mma3 && cur ? +((cur - mma3.cur) / mma3.cur * 100).toFixed(2) : num(x.spread);
      const sig = cur == null ? 'n' : mma3 ? (cur > mma3.cur ? o.above : o.below) : (['red', 'yellow', 'green'].includes(x.sig) ? x.sig : 'n');
      return { key: o.key, name: o.name, role: o.role, v: cur, vTxt: cur == null ? '—' : o.fmt(cur),
        base: mma3 ? mma3.cur : null, baseTxt: mma3 ? o.fmt(mma3.cur) : null, baseLabel: '3일 평균', spread,
        sig, state: o.labels[sig], lv: SIG_LV[sig], asOf: (lastOf(s) || {}).date };
    };
    out.push(ratio(d.copperGold, { key: 'cg', name: '구리/금 비율', role: '글로벌 성장 · 장기금리 프록시', fmt: v => (v * 1000).toFixed(2), above: 'green', below: 'red',
      labels: { red: '수축 압력', green: '성장 팽창', yellow: '혼조', n: '수신 실패' } }));
    out.push(ratio(d.usdcnh, { key: 'cnh', name: 'USD/CNH', role: '역외 위안화 · 신흥국 유동성 밸브', fmt: v => v.toFixed(4), above: 'red', below: 'green',
      labels: { red: '위안화 약세', green: '위안화 강세', yellow: '관찰', n: '수신 실패' } }));
    out.push(ratio(d.spyEem, { key: 'se', name: 'SPY / EEM', role: '글로벌 자본 이동 나침반', fmt: v => v.toFixed(2), above: 'yellow', below: 'green',
      labels: { yellow: '미국 쏠림', green: '자본 확산', red: '경계', n: '수신 실패' } }));
    return {
      cards: out,
      nRisk: out.filter(c => c.lv === 'bad' || c.lv === 'warn').length,
      nOk: out.filter(c => c.lv !== 'neu').length,
      asOf: ymd(d._savedAt) || null,
    };
  };
  M.gcards.needs = ['t3'];

  /* ---------- 글로벌 실물 경기 · 자본 동조화 ----------
     원본 drawEngineChart: A 날짜 기준, B 는 '기간으로 자른 B' 에서 이진탐색 정렬.
     두 지표의 10일 이동평균을 3일 전과 비교 — 둘 다 오르면 성장 확증, 둘 다 내리면 침체 확증, 나머지 혼조.
     배지: 마지막 거래일이 빨강 구간 끝이면 '침체 확증', 초록 구간 끝이면 '성장 확증', 아니면 '혼조'. */
  function syncRanges(d1, d2) {
    const green = [], red = []; let gs = null, rs = null;
    for (let i = 3; i < d1.length; i++) {
      const a = d1[i], ap = d1[i - 3], b = d2[i], bp = d2[i - 3];
      if (!a || !ap || !b || !bp) {
        if (gs !== null) { green.push([gs, i - 1]); gs = null; }
        if (rs !== null) { red.push([rs, i - 1]); rs = null; }
        continue;
      }
      const up = a > ap && b > bp, down = a < ap && b < bp;
      if (up) { if (rs !== null) { red.push([rs, i - 1]); rs = null; } if (gs === null) gs = i; }
      else if (down) { if (gs !== null) { green.push([gs, i - 1]); gs = null; } if (rs === null) rs = i; }
      else { if (gs !== null) { green.push([gs, i - 1]); gs = null; } if (rs !== null) { red.push([rs, i - 1]); rs = null; } }
    }
    if (gs !== null) green.push([gs, d1.length - 1]);
    if (rs !== null) red.push([rs, d1.length - 1]);
    return { green, red };
  }
  // 원본 calc3mma: 최근 20개 중 양수만 → 마지막 3개 평균 (반올림 없음)
  const calc3mma = s => {
    if (!s || !s.length) return null;
    const vals = s.slice(-20).map(d => d.value).filter(v => v > 0 && isFinite(v));
    return vals.length < 3 ? null : vals.slice(-3).reduce((a, v) => a + v, 0) / 3;
  };
  /* 원본 모순: 카드는 latest.value, 차트·3일 평균은 series 를 쓴다 — 워커의 latest 가 series 끝과 다를 때
     (예: 10:35 KOSPI 카드 5,221.2 = 11/30 vs 차트 끝 5,424.9 = 12/2) 숫자가 어긋난다.
     → 둘 중 더 최근 날짜 값 하나로 series 를 맞추고, 카드·3일 평균·차트를 모두 그 series 에서 만든다. */
  function unify(series, latest) {
    const s = series.slice();
    const L = latest && latest.date && num(latest.value) != null ? { date: ymd(latest.date), value: num(latest.value) } : null;
    const t = lastOf(s);
    let fixed = null;
    if (L && (!t || L.date > t.date)) { s.push(L); fixed = 'append'; }
    else if (L && t && L.date === t.date && L.value !== t.value) { s[s.length - 1] = L; fixed = 'replace'; }
    else if (L && t && L.date < t.date) fixed = 'series-newer';
    return { s, fixed, latestDate: L && L.date };
  }
  const SYNC_RANGES = ['3M', '1Y', '3Y'];
  function engine(name, aRaw, bRaw, o) {
    const A = unify(ser(aRaw && aRaw.series), aRaw && aRaw.latest), B = unify(ser(bRaw && bRaw.series), bRaw && bRaw.latest);
    const kpi = (S, nm, dDelta, dp) => {
      const t = lastOf(S.s), cur = t ? t.value : null, mma3 = calc3mma(S.s);
      return { name: nm, cur, date: t && t.date, mma3, delta: cur && mma3 ? +(cur - mma3).toFixed(dDelta) : null, dp, fixed: S.fixed, latestDate: S.latestDate };
    };
    const win = {};
    for (const r of SYNC_RANGES) {
      const cut = cutoff(r);
      const fa = A.s.filter(x => x.date >= cut), fb = B.s.filter(x => x.date >= cut);
      const labels = fa.map(x => x.date), va = fa.map(x => x.value), vb = align(labels, fb);
      const { green, red } = syncRanges(dma10(va), dma10(vb));
      const li = labels.length - 1, lg = green[green.length - 1], lr = red[red.length - 1];
      const badge = lr && lr[1] === li ? '침체 확증' : lg && lg[1] === li ? '성장 확증' : '혼조';
      win[r] = { labels, a: va, b: vb, bands: red.map(([s, e]) => ({ lv: 'bad', from: s, to: e })).concat(green.map(([s, e]) => ({ lv: 'good', from: s, to: e }))), badge };
    }
    const badge = win['3Y'].badge;   // 원본 기본 기간(3Y)의 마지막 거래일 판정 — 마지막 판정은 기간과 무관
    const aL = lastOf(A.s), bL = lastOf(B.s);
    return {
      name, a: kpi(A, o.a, o.ad, o.adp), b: kpi(B, o.b, o.bd, o.bdp),
      win, ranges: SYNC_RANGES, badge, lv: badge === '침체 확증' ? 'bad' : badge === '성장 확증' ? 'good' : 'neu',
      // B 를 A 날짜에 맞춰 그리므로 마지막 날짜가 다르면 차트 끝과 카드 값이 달라질 수 있다
      bAhead: aL && bL && bL.date > aL.date ? bL.date : null,
      bBehind: aL && bL && bL.date < aL.date ? bL.date : null,
      asOf: aL && aL.date,
    };
  }
  M.sync = function (src) {
    const d = src.t3 || {}, ae = d.asiaEngine || {}, ee = d.euroEngine || {};
    // 원본 engKpi: 차이는 AUD·EUR 소수 4자리, KOSPI 1자리, FEZ 2자리로 반올림. 표시 자릿수는 |값|>100 이면 1, 아니면 4
    // (FEZ 는 차이를 2자리로 반올림하므로 표시도 2자리로 맞춘다 — 원본은 63.3000 처럼 4자리)
    const factory = engine('글로벌 팩토리 & 공급망', ae.aud, ae.kospi, { a: 'AUD/USD', ad: 4, adp: 4, b: 'KOSPI', bd: 1, bdp: 1 });
    const demand = engine('글로벌 수요 & 자본 밸런스', ee.eurusd, ee.fez, { a: 'EUR/USD', ad: 4, adp: 4, b: 'FEZ', bd: 2, bdp: 2 });
    const dates = [factory.asOf, demand.asOf].filter(Boolean).sort();
    return { factory, demand, asOf: dates[0] || null, ok: !!(factory.asOf || demand.asOf) };
  };
  M.sync.needs = ['t3'];
})();
