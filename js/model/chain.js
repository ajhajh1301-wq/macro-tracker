/* =========================================================
   model/chain.js — 온체인 탭 계산 (DOM 없음, 순수 함수)
   원본: index.html loadT4 8534 · renderOnchainMacro 8582~9011 (macromonitor.zbbg.kr, 소스 /onchain-macro)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const ymd = v => String(v || '').slice(0, 10);
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

  /* ---------- 스테이블코인 (온체인 달러 배관) ----------
     원본: KPI 총액이 0/없으면 history 마지막 항목으로 채운다. 총액 0 은 '수신 실패'(워커가 0 으로 채움). */
  M.stable = function (src) {
    const d = src.onchain || {};
    let st = Object.assign({}, d.stablecoin || {});
    const hist = (Array.isArray(st.history) ? st.history : []).filter(h => h && h.date).map(h => ({ date: ymd(h.date), total: num(h.totalB), usdt: num(h.usdtB), usdc: num(h.usdcB), usdcPct: num(h.usdcPct) })).sort(byDate);
    if ((!st.totalB || st.totalB === 0) && hist.length) {
      const l = d.stablecoin.history[d.stablecoin.history.length - 1] || {};
      st = Object.assign(st, { totalB: l.totalB || st.totalB, usdtB: l.usdtB || st.usdtB, usdcB: l.usdcB || st.usdcB, usdcPct: l.usdcPct || st.usdcPct });
    }
    const total = num(st.totalB), ok = (total || 0) > 0;
    const usdt = ok && st.usdtB ? num(st.usdtB) : null, usdc = ok && st.usdcB ? num(st.usdcB) : null;
    const usdcPct = ok ? num(st.usdcPct) : null;
    // USDT 비중: 원본은 표시하지 않음. 총액은 원래 USDT+USDC 두 개뿐 — 합이 총액과 1% 넘게 다르면 나머지를 '기타'로 따로 보여 준다
    const usdtPct = ok && usdt != null ? usdt / total * 100 : null;
    const other = ok && usdt != null && usdc != null && Math.abs(total - usdt - usdc) > total * 0.01 ? total - usdt - usdc : null;
    const h = hist.filter(x => x.total != null && x.total > 0);
    const f = h[0], l = h[h.length - 1];
    // 증감: history 첫 값 → 화면의 총액(KPI). 날짜는 KPI 기준일, 없으면 history 끝
    const endV = ok ? total : l && l.total, endD = (ok && ymd(st.asOf)) || (l && l.date);
    const chg = f && endV && endD && f.date < endD ? { abs: endV - f.total, pct: (endV / f.total - 1) * 100, from: f.date, to: endD } : null;
    return {
      ok, total: ok ? total : null, usdt, usdc, usdcPct, usdtPct, other, otherPct: other != null ? other / total * 100 : null,
      source: st.source || 'DefiLlama', stale: !!st.stale,
      hist: h.length > 1 ? h : [], chg,
      asOf: ymd(st.asOf) || null,
    };
  };
  M.stable.needs = ['onchain'];

  /* ---------- 실물자산 토큰화 (RWA) ----------
     원본: loadT4 의 rwaProtos 는 항상 빈 배열(8552행 — DefiLlama 직접 받기를 없앰)이라 목록 = 워커 rwa.protocols.
     합계 = 목록 tvlB 합(워커 totalB 는 쓰지 않음), 비중 = tvlB/합계 소수 1자리.
     표는 상위 8개, 도넛은 상위 6개 + 기타. 여기서는 상위 8개 막대 + 기타(9위 이하 합).
     자산 유형·토큰화 국채는 이름 키워드로 분류. TVL 추이는 history 에서 마지막(당일 부분 집계)을 뺀다. */
  const GOLD_KW = ['gold', 'xaut', 'paxg'];
  const TBILL_KW = ['buidl', 'fobxx', 'ousg', 'benji', 'stbt', 'usyc', 'tbill', 'treasury', 'franklin', 'spiko', 'anemoy', 'wisdomtree'];
  const typeOf = name => { const n = String(name || '').toLowerCase(); return GOLD_KW.some(k => n.includes(k)) ? '금' : TBILL_KW.some(k => n.includes(k)) ? '국채' : '신용'; };
  M.rwa = function (src) {
    const d = src.onchain || {}, r = d.rwa || {};
    const list = (Array.isArray(r.protocols) ? r.protocols : []).filter(p => p && p.name).map(p => ({ name: String(p.name), symbol: p.symbol || '', tvl: num(p.tvlB) || 0, chain: p.chain || '' }));
    const total = list.reduce((s, p) => s + p.tvl, 0);
    list.forEach(p => { p.pct = total > 0 ? +(p.tvl / total * 100).toFixed(1) : 0; p.type = typeOf(p.name); });
    const TOP = 8, top = list.slice(0, TOP), rest = list.slice(TOP);
    const restTvl = rest.reduce((s, p) => s + p.tvl, 0);
    const tbills = list.filter(p => TBILL_KW.some(k => p.name.toLowerCase().includes(k)));
    const histAll = (Array.isArray(r.history) ? r.history : []).filter(h => h && h.date).map(h => ({ date: ymd(h.date), tvl: num(h.tvlB) }));
    const hist = histAll.slice(0, -1);   // 원본: 당일 부분 집계 제외
    const lastFull = hist.length ? hist[hist.length - 1] : null, partial = histAll.length ? histAll[histAll.length - 1] : null;
    return {
      ok: list.length > 0, list, top, n: list.length, total: list.length ? total : null,
      rest: rest.length ? { n: rest.length, tvl: restTvl, pct: total > 0 ? +(restTvl / total * 100).toFixed(1) : 0, names: rest.map(p => p.name) } : null,
      maxTvl: top.length ? Math.max(...top.map(p => p.tvl)) : 0,
      tbills, tbillSum: tbills.reduce((s, p) => s + p.tvl, 0),
      hist: hist.length > 5 ? hist : [], lastFull, partial,
      workerTotal: num(r.totalB),   // 워커가 따로 준 합계 — 원본 화면에는 쓰이지 않음(보고용)
      stale: !!r.stale,
      // 원본 데이터 상태 날짜: history 마지막 날짜, 없으면 워커 수집 시각
      asOf: (partial && partial.date) || (r.stale ? null : ymd(d._savedAt)) || null,
    };
  };
  M.rwa.needs = ['onchain'];

  /* ---------- BTC 현물 ETF 순유입 ----------
     원본: dailyFlows 는 최신→과거. 누적 = 시간순 마지막 cumFlow(출시 이후 누적), 최고점 대비 수준으로 색:
       ≥95% 강세 유지 · 85~95% 조정 구간 · <85% 자금 이탈 가속.
     경고: alert === 'ETF_OUTFLOW_WARNING' 이면 배너, consecutiveOutflows ≥ 3 이면 패널 경고. */
  M.etf = function (src) {
    const d = src.onchain || {}, e = d.etf || {};
    const raw = Array.isArray(e.dailyFlows) ? e.dailyFlows : [];
    const flows = raw.filter(f => f && f.date).map(f => ({ date: ymd(f.date), net: num(f.netFlow), cum: num(f.cumFlow) })).sort(byDate);
    const ok = flows.length > 10;   // 원본 차트·KPI 조건
    const cums = flows.map(f => f.cum).filter(v => v != null);
    const lastCum = ok ? (flows[flows.length - 1].cum || 0) : null;
    const maxCum = cums.length ? Math.max(...cums) : null;
    const peak = maxCum != null ? flows.find(f => f.cum === maxCum) : null;
    const fromPeak = ok && maxCum > 0 ? lastCum / maxCum : null;
    const status = fromPeak == null ? null : fromPeak >= 0.95 ? { state: '강세 유지', lv: 'good' } : fromPeak >= 0.85 ? { state: '조정 구간', lv: 'warn' } : { state: '자금 이탈 가속', lv: 'bad' };
    // 원본: 최근 1일 = 최신 행의 netFlow (워커 latestNet 은 값이 없어도 0 이라 쓰지 않음)
    const top = raw[0] || null;
    const latest = top ? { date: ymd(top.date), net: num(top.netFlow) } : null;
    const streak = num(e.consecutiveOutflows) || 0;
    // 원본 경고는 워커 consecutiveOutflows 그대로 쓴다. 다만 휴장·미집계 행은 netFlow 0 으로 들어와 연속 집계를 끊는다
    // (예: 12/1 이 0 이라 0일 — 그 앞 11/17~11/30 은 매일 유출). 0 행을 건너뛴 연속 유출 일수를 함께 계산해 보여 준다.
    let streakSkip0 = 0;
    for (const f of flows.slice().reverse()) { if (f.net === 0 || f.net == null) continue; if (f.net < 0) streakSkip0++; else break; }
    // 월별 합계 (요약·차트용 — 원본에는 없음, 일별 값을 그대로 더함)
    const monthly = [];
    flows.forEach(f => { const ym = f.date.slice(0, 7); let m = monthly[monthly.length - 1]; if (!m || m.ym !== ym) monthly.push(m = { ym, sum: 0, days: 0 }); if (f.net != null) { m.sum += f.net; m.days++; } });
    // 최근 n거래일 합: 0 행(휴장·미집계)은 거래일로 세지 않는다
    const sumLast = n => { const s = flows.filter(f => f.net != null && f.net !== 0).slice(-n); return s.length ? s.reduce((a, f) => a + f.net, 0) : null; };
    return {
      ok, flows, lastCum, maxCum, peakDate: peak && peak.date, fromPeak, status,
      latest, latestZero: !!(latest && latest.net === 0),
      streak, streakSkip0,
      alert: d.alert === 'ETF_OUTFLOW_WARNING',
      warn: streak >= 3,
      alertDays: streak || 3,   // 원본 배너 문구: `최근 ${consecutiveOutflows || 3}일 연속 순유출`
      monthly, sum20: sumLast(20),
      range: flows.length ? { from: flows[0].date, to: flows[flows.length - 1].date, n: raw.length } : null,
      startCum: flows.length ? flows[0].cum : null,
      updated: e.updated || null,
      asOf: latest ? latest.date : null,
    };
  };
  M.etf.needs = ['onchain'];
})();
