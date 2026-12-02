/* =========================================================
   model/risk2.js — 시장 위험 탭 2부 계산 (DOM 없음, 순수 함수)
   현금 대피 압력 · 자본 이동 비율 · 섹터 자금 흐름 · 레버리지 심리
   원본: index.html loadS2(renderCSP · renderRatioGrid · loadSparkline) ·
         loadS3(calcFlow · calcPriceChg · flowDirection · judgeDivergence · judgeStatus · renderLeverage)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const ymd = v => (v ? String(v).slice(0, 10) : null);
  const minD = arr => arr.filter(Boolean).sort()[0] || null;
  const maxD = arr => arr.filter(Boolean).sort().pop() || null;

  /** 차트 응답 → [{date, close, volume}] — 원본 loadS3 chartMap 과 같음 (종가 없는 날 제외, 거래량 없으면 0) */
  function toHist(c) {
    if (!c || c.error || !Array.isArray(c.dates)) return null;
    return c.dates.map((date, i) => ({ date: ymd(date), close: num(c.closes && c.closes[i]), volume: num(c.volumes && c.volumes[i]) ?? 0 }))
      .filter(x => x.close !== null);
  }
  /** 두 종목의 같은 날짜 종가끼리 나눈 비율 (원본 loadSparkline: BTC 는 주말에도 거래 → 날짜로 맞춤) */
  function ratioByDate(ha, hb) {
    if (!ha || !hb) return [];
    const bBy = new Map(hb.map(d => [d.date, d.close]));
    const out = [];
    ha.forEach(d => { const b = bBy.get(d.date); if (d.close && b) out.push({ date: d.date, v: d.close / b }); });
    return out;
  }
  /** 시세(quote)가 차트 마지막 날보다 새롭거나 같은 날이면 그 값을 마지막 점으로 — 큰 숫자와 추이를 한 기준으로 맞춘다 */
  function withQuote(series, qDate, qVal) {
    if (!isNum(qVal) || !qDate) return series;
    const lastD = series.length ? series[series.length - 1].date : null;
    if (!lastD || qDate > lastD) series.push({ date: qDate, v: qVal, quote: true });
    else if (qDate === lastD) series[series.length - 1] = { date: qDate, v: qVal, quote: true };
    return series;
  }

  /** 전일 대비 등락률 — 시세 날짜 바로 앞 거래일의 차트 종가 기준.
      평소엔 시세의 pctChange 와 같다. 스냅샷의 일봉이 하루 늦을 때 원본 pctChange 는 이틀 치 변화였다
      (10:35 SPY +1.47% = 11/27 대비, 실제 전일 11/30 대비 +0.84%). 차트가 없으면 원본 pctChange. */
  function dayChg(q, chart) {
    q = q || {};
    const p = num(q.price), d = ymd(q.date), h = toHist(chart);
    const orig = num(q.pctChange != null ? q.pctChange : q.changePercent);
    if (p && d && h && h.length) {
      for (let i = h.length - 1; i >= 0; i--) if (h[i].date < d) {
        if (!h[i].close) break;
        const pct = (p / h[i].close - 1) * 100;
        return { pct, prevDate: h[i].date, orig, adjusted: orig != null && Math.abs(pct - orig) > 0.01 };
      }
    }
    return { pct: orig, prevDate: null, orig, adjusted: false };
  }

  /* =========================================================
     1) 현금 대피 압력 — 원본 renderCSP
     TIPS 10Y(DFII10) + ICI MMF 주간 변화 → 0~10점
     ========================================================= */
  M.cash = function (src) {
    const tj = src['fred/DFII10/60'], ici = src.ici || {};
    const tipsObs = ((tj && tj.observations) || [])
      .filter(o => o && o.value !== '.' && isFinite(parseFloat(o.value)))
      .map(o => ({ date: ymd(o.date), v: parseFloat(o.value) }))
      .sort((a, b) => a.date.localeCompare(b.date));                  // 오래된 → 최신
    const tipsLast = tipsObs.length ? tipsObs[tipsObs.length - 1] : null;
    const tips = tipsLast ? tipsLast.v : null;

    // MMF: ICI history (주간, 소매+기관 합계, $B) — 원본과 같은 원천
    const mmf = (Array.isArray(ici.history) ? ici.history : [])
      .filter(h => h && num(h.totalB) != null && h.weekEnded)
      .map(h => ({ date: ymd(h.weekEnded), v: +(h.totalB / 1000).toFixed(3) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    const mmfTotal = num(ici.total) ?? (mmf.length ? mmf[mmf.length - 1].v : null);
    const mmfChgB = num(ici.changeB);
    const mmfAsOf = ymd(ici.weekEnded) || (mmf.length ? mmf[mmf.length - 1].date : null);

    // 압력 지수 (원본 그대로)
    const tipsScore = tips !== null ? (tips >= 2 ? 7 : tips >= 1 ? 4 : tips >= 0 ? 2 : 0) : 0;
    const c = mmfChgB ?? 0;
    const mmfScore = c > 50 ? 3 : c > 0 ? 2 : c > -20 ? 1 : 0;
    const score = Math.min(10, tipsScore + mmfScore);
    const missing = tips === null || mmfChgB === null;
    const missWhat = tips === null ? 'TIPS' : 'MMF 주간 변화';
    const state = missing ? '수신 실패' : score >= 7 ? '고압' : score >= 4 ? '중간' : '저압';
    const lv = missing ? 'neu' : score >= 7 ? 'bad' : score >= 4 ? 'warn' : 'good';
    const desc = missing ? `${missWhat} 데이터를 받지 못해 점수를 매기지 못했어요`
      : score >= 7 ? '현금 쪽으로 돈을 끌어당기는 힘이 세요' : score >= 4 ? '현금 선호가 어느 정도 있어요' : '현금을 쥐고 있을 이유가 약해요';

    const tipsDesc = tips === null ? null
      : tips >= 2 ? '물가를 빼고도 2% 넘게 받을 수 있어 국채·현금이 꽤 매력적이에요'
      : tips >= 1 ? '실질금리가 중간 수준이라 현금도 나쁘지 않은 선택지예요' : '실질금리가 낮아 현금을 쥐고 있을 매력이 적어요';
    const mmfDesc = mmfChgB === null ? null
      : mmfChgB > 50 ? '한 주 새 $50B 넘게 MMF로 들어왔어요 — 불안해서 현금으로 옮기는 돈이 많아요'
      : mmfChgB > 0 ? 'MMF로 돈이 들어오는 중이에요 — 조심스러운 분위기예요'
      : mmfChgB === 0 ? '주간 변화가 없어요' : 'MMF에서 돈이 빠지고 있어요 — 위험자산 쪽으로 옮겨 가는 흐름이에요';

    return {
      score: missing ? null : score, state, lv, desc, missing,
      tips, tipsDate: tipsLast ? tipsLast.date : null, tipsScore, tipsDesc, tipsSeries: tipsObs,
      mmfTotal, mmfChgB, mmfScore, mmfDesc, mmfAsOf, mmfSeries: mmf,
      asOf: tipsLast ? tipsLast.date : null,   // 일간 기준 신선도는 TIPS 날짜로 (MMF 는 주간 날짜를 화면에 따로 표시)
    };
  };
  M.cash.needs = ['fred/DFII10/60', 'ici'];

  /* =========================================================
     2) 자본 이동 비율 — 원본 PAIRS · renderRatioGrid · loadSparkline · (HVM 연동) renderZScore
     ========================================================= */
  const PAIRS = [
    { id: 'spy_tlt', a: 'SPY', an: 'SPY', b: 'TLT', bn: 'TLT', sub: '위험 선호', th: 1, on: ['Risk-On', 'good'], off: ['Risk-Off', 'bad'], sideOn: '주식', sideOff: '장기채' },
    { id: 'qqq_dia', a: 'QQQ', an: 'QQQ', b: 'DIA', bn: 'DIA', sub: '성장 vs 가치', th: 1, on: ['성장주 우위', 'good'], off: ['가치주 우위', 'bad'], sideOn: '성장주', sideOff: '가치주' },
    { id: 'btc_gold', a: 'BTC-USD', an: 'BTC', b: 'GC=F', bn: 'GOLD', sub: '디지털 vs 실물', th: 2, on: ['BTC 우위', 'good'], off: ['금으로 대피', 'bad'], sideOn: '비트코인', sideOff: '금' },
    { id: 'copper_gold', a: 'HG=F', an: 'COPPER', b: 'GC=F', bn: 'GOLD', sub: '실물 경기', th: 1, on: ['경기 확장', 'good'], off: ['경기 침체 우려', 'bad'], sideOn: '실물(구리)', sideOff: '금' },
  ];
  const S2_TICKERS = ['SPY', 'TLT', 'QQQ', 'DIA', 'GC=F', 'HG=F', 'BTC-USD'];
  const S2Q = 'quotes/' + S2_TICKERS.join(',');
  const S2C = S2_TICKERS.map(t => `chart/${t}/1mo`);

  M.ratios = function (src) {
    const q = (src[S2Q] && src[S2Q].quotes) || {};
    const Q = t => q[t] || {};
    const pairs = PAIRS.map(p => {
      const qa = Q(p.a), qb = Q(p.b);
      const pA = num(qa.price), pB = num(qb.price);
      if (!pA || !pB) return Object.assign({}, p, { miss: true });
      const ratio = pA / pB;
      // 변화율 = 두 자산 전일 대비 등락률의 단순 차이 (원본 그대로). 없으면 0으로 꾸미지 않고 '수신 실패'
      const ca = src[`chart/${p.a}/1mo`], cb = src[`chart/${p.b}/1mo`];
      const da = dayChg(qa, ca), db = dayChg(qb, cb);
      const chgA = da.pct, chgB = db.pct;
      const chgMiss = chgA == null || chgB == null;
      const ratioChg = chgMiss ? null : chgA - chgB;
      const [label, lv] = chgMiss ? ['수신 실패', 'neu'] : ratioChg > p.th ? p.on : ratioChg < -p.th ? p.off : ['중립', 'neu'];
      const dir = chgMiss ? null : ratioChg > p.th ? 'on' : ratioChg < -p.th ? 'off' : 'flat';
      // 최근 한 달 추이: 같은 날짜 종가 비율 (소수 6자리, 원본 loadSparkline) — 마지막 점은 위 큰 숫자와 같은 시세 기준
      const spark = ratioByDate(toHist(ca), toHist(cb)).map(d => ({ date: d.date, v: +d.v.toFixed(6) }));
      withQuote(spark, minD([ymd(qa.date), ymd(qb.date)]), ratio);
      return Object.assign({}, p, { ratio, chgA, chgB, ratioChg, label, lv, dir, spark: spark.length >= 2 ? spark : null, date: minD([ymd(qa.date), ymd(qb.date)]),
        prevA: da.prevDate, prevB: db.prevDate, adjusted: da.adjusted || db.adjusted,
        origChg: da.orig != null && db.orig != null ? da.orig - db.orig : null });
    });

    // HVM(고변동성 모드) — 원본 renderZScore 의 VIX·MOVE 60일 Z-score 판정. 변동성 섹션과 같은 값이 되도록 MT.model.vol 을 그대로 쓴다
    let hvm = null;
    if (M.vol) {
      let v = null; try { v = M.vol(src); } catch (e) { v = null; }
      const z = v && v.z;
      if (z) hvm = { level: z.level, active: !!z.hvm, label: z.mode, lv: z.lv, msg: z.msg, vixZ: z.vix, moveZ: z.move };
    }

    const ok = pairs.filter(p => !p.miss && p.dir);
    const sides = [];
    ok.forEach(p => { const s = p.dir === 'on' ? p.sideOn : p.dir === 'off' ? p.sideOff : null; if (s && !sides.includes(s)) sides.push(s); });
    return {
      pairs, hvm, sides,
      on: ok.filter(p => p.dir === 'on').length, off: ok.filter(p => p.dir === 'off').length, flat: ok.filter(p => p.dir === 'flat').length,
      missing: pairs.filter(p => p.miss || p.ratioChg == null).length,
      asOf: minD(pairs.map(p => p.date)),
    };
  };
  // needs: 큰 숫자(시세) + 전일 대비·추이(1개월 차트) — 이 둘이 다 있어야 화면과 같은 값이 나온다. optional: HVM 용 변동성 소스
  M.ratios.needs = [S2Q].concat(S2C);
  M.ratios.quoteKey = S2Q;
  Object.defineProperty(M.ratios, 'optional', { enumerable: true, get: () => (M.vol && M.vol.needs) || [] });

  /* =========================================================
     3) 섹터 자금 흐름 — 원본 SECTORS · calcFlow ~ judgeStatus · renderSectorBars · renderSectorSummary · selectSector
     ========================================================= */
  const SECTORS = [
    { ticker: 'XLK', name: '기술', label: 'Technology' },
    { ticker: 'XLV', name: '헬스케어', label: 'Health Care' },
    { ticker: 'XLF', name: '금융', label: 'Financials' },
    { ticker: 'XLY', name: '임의소비재', label: 'Cons. Discret.' },
    { ticker: 'XLP', name: '필수소비재', label: 'Cons. Staples' },
    { ticker: 'XLE', name: '에너지', label: 'Energy' },
    { ticker: 'XLU', name: '유틸리티', label: 'Utilities' },
    { ticker: 'XLI', name: '산업재', label: 'Industrials' },
    { ticker: 'XLB', name: '소재', label: 'Materials' },
    { ticker: 'XLRE', name: '부동산', label: 'Real Estate' },
    { ticker: 'XLC', name: '통신서비스', label: 'Comm. Services' },
  ];
  const LEV_TICKERS = ['TQQQ', 'SQQQ', 'UVXY'];
  const S3Q = 'quotes/' + SECTORS.map(s => s.ticker).concat(LEV_TICKERS).join(',');   // 원본 loadS3 와 같이 14종목 한 번에

  // 자금 흐름: 최근 N일 평균 거래대금(종가×거래량) − 이전 N일 평균 (AUM 대용)
  function calcFlow(h, days) {
    if (!h || h.length < days * 2) return null;
    const prev = h.slice(-days * 2, -days), curr = h.slice(-days);
    const pa = prev.reduce((s, d) => s + d.close * d.volume, 0) / prev.length;
    const ca = curr.reduce((s, d) => s + d.close * d.volume, 0) / curr.length;
    return ca - pa;
  }
  function calcPriceChg(h, days) {
    if (!h || h.length < days + 1) return null;
    const old = h[h.length - days - 1].close, now = h[h.length - 1].close;
    if (!old) return null;
    return (now - old) / old * 100;
  }
  const flowDir = f => (f === null ? null : f >= 0 ? 'inflow' : 'outflow');
  // ① 가격 방향 vs 자금 방향 (±1% 밖이면 가격 상승·하락)
  function judgeDivergence(pc, flow) {
    if (pc === null || flow === null) return 'unknown';
    const up = pc > 1.0, down = pc < -1.0, fin = flow > 0;
    if (up && !fin) return 'distribution';
    if (!up && fin) return 'accumulation';
    if (up && fin) return 'momentum';
    if (down && !fin) return 'capitulation';
    return 'unknown';                                   // 가격 보합(±1% 이내) + 유출 → 원본 판정표에 없음
  }
  // ② 5일·20일 방향 일치
  function judgeStatus(d5, d20) {
    if (!d5 || !d20) return 'unknown';
    if (d5 === 'inflow' && d20 === 'inflow') return 'strong_conviction';
    if (d5 === 'inflow' && d20 === 'outflow') return 'early_reversal';
    if (d5 === 'outflow' && d20 === 'inflow') return 'healthy_correction';
    if (d5 === 'outflow' && d20 === 'outflow') return 'deep_distribution';
    return 'unknown';
  }
  // 원본 DIV_META · STATUS_META · STATUS_INTERP (색: 매집 초록 · 분배 주황 · 모멘텀 회색 · 투매 빨강 / 강한 추세 초록 · 초기 반전 노랑 · 건강한 조정 파랑 · 탈출 추세 빨강)
  const DIV = {
    accumulation: { name: '매집', badge: '매집 중', lv: 'good', short: '가격은 내리거나 보합인데 돈이 들어와요', desc: '값은 오르지 않는데 거래대금은 늘고 있어요. 낮은 가격에 꾸준히 사 모으는 쪽이 있을 수 있어요.' },
    distribution: { name: '분배', badge: '분배 중', lv: 'warn', short: '가격은 오르는데 돈이 빠져요', desc: '값은 오르는데 거래대금은 줄고 있어요. 오른 가격에 보유분을 정리하는 쪽이 많을 수 있어, 상승이 막바지일 가능성을 염두에 둬요.' },
    momentum: { name: '모멘텀', badge: '모멘텀', lv: 'neu', short: '가격도 오르고 돈도 들어와요', desc: '값과 거래대금이 같이 늘어나는 무난한 상승이에요. 다만 이미 많은 사람이 따라 들어온 뒤일 수 있어요.' },
    capitulation: { name: '투매', badge: '투매', lv: 'bad', short: '가격도 내리고 돈도 빠져요', desc: '값이 내리는데 거래도 식고 있어요. 사려는 쪽이 물러나 받쳐 주는 힘이 약한 상태예요.' },
    unknown: { name: '불명', badge: '불명', lv: 'neu', short: '가격 보합(±1% 이내)인데 돈이 빠져요', desc: '가격이 5일 동안 ±1% 안에서 보합인데 돈은 빠지고 있어요. 원본 판정표(매집·분배·모멘텀·투매) 어디에도 해당하지 않아요.' },
  };
  const STATUS = {
    strong_conviction: { label: '강한 추세', lv: 'good', interp: '최근 5일과 20일 모두 거래대금이 늘었어요. 짧게 봐도 길게 봐도 같은 방향이라 지금 흐름이 쉽게 꺾이지 않을 가능성이 커요.' },
    early_reversal: { label: '초기 반전?', lv: 'warn', interp: '최근 5일은 늘었지만 20일로 보면 아직 줄어든 상태예요. 낮은 가격을 보고 돈이 막 붙기 시작한 단계일 수 있으니, 20일 흐름까지 돌아서는지 지켜봐요.' },
    healthy_correction: { label: '건강한 조정', lv: 'blue', interp: '20일 흐름은 여전히 늘고 있고 최근 5일만 줄었어요. 큰 흐름은 그대로인 채 잠깐 쉬어 가는 구간으로 볼 수 있어요.' },
    deep_distribution: { label: '탈출 추세', lv: 'bad', interp: '최근 5일과 20일 모두 거래대금이 줄고 있어요. 짧게 봐도 길게 봐도 관심이 식는 중이라 네 경우 중 흐름이 가장 약해요.' },
    unknown: { label: '데이터 부족', lv: 'neu', interp: '판정에 필요한 가격 기록이 모자라요.' },
  };

  M.sectors = function (src) {
    const q = (src[S3Q] && src[S3Q].quotes) || {};
    const list = SECTORS.map(s => {
      const c = src[`chart/${s.ticker}/3mo`], h = toHist(c);
      const qq = q[s.ticker] || {};
      const dc = dayChg(qq, c);
      const base = Object.assign({}, s, { price: num(qq.price), pctChange: dc.pct, prevDate: dc.prevDate, priceDate: ymd(qq.date) });
      // 5일 비교 10일치 · 20일 비교 40일치 → 최소 42일치 (원본)
      if (!h || h.length < 42) return Object.assign(base, { ok: false, hist: h, reason: h && h.length ? 'short' : 'missing' });
      const priceChg5 = calcPriceChg(h, 5), priceChg20 = calcPriceChg(h, 20);
      const flow5 = calcFlow(h, 5), flow20 = calcFlow(h, 20);
      const dir5 = flowDir(flow5), dir20 = flowDir(flow20);
      const status = judgeStatus(dir5, dir20);
      const div = judgeDivergence(priceChg5, flow5);
      // 5일 AUM 변화율(막대용): (현재 5일 평균 − 이전 5일 평균) / 이전 5일 평균 × 100
      const prevAvg5 = h.slice(-10, -5).reduce((a, d) => a + d.close * d.volume, 0) / 5;
      const currAvg5 = h.slice(-5).reduce((a, d) => a + d.close * d.volume, 0) / 5;
      const flowChg5 = prevAvg5 > 0 ? (currAvg5 - prevAvg5) / prevAvg5 * 100 : 0;
      return Object.assign(base, {
        ok: true, hist: h, priceChg5, priceChg20, flow5, flow20, flowChg5, dir5, dir20, status, div,
        divMeta: DIV[div] || DIV.unknown, statusMeta: STATUS[status] || STATUS.unknown,
        aligned: dir5 && dir20 ? dir5 === dir20 : null, asOf: h[h.length - 1].date,
      });
    });
    const valid = list.filter(x => x.ok);
    const sorted = valid.slice().sort((a, b) => (b.flowChg5 ?? 0) - (a.flowChg5 ?? 0));
    const groups = { accumulation: [], distribution: [], momentum: [], capitulation: [], unknown: [] };
    valid.forEach(x => (groups[x.div] || groups.unknown).push(x.ticker));
    const by = {}; list.forEach(x => { by[x.ticker] = x; });
    return {
      list, by, sorted, groups, n: valid.length, total: SECTORS.length,
      inflow: valid.filter(x => x.flowChg5 >= 0).length, outflow: valid.filter(x => x.flowChg5 < 0).length,
      maxAbs: Math.max(0.1, ...valid.map(x => Math.abs(x.flowChg5 ?? 0))),
      DIV, STATUS, asOf: maxD(valid.map(x => x.asOf)),
    };
  };
  M.sectors.needs = SECTORS.map(s => `chart/${s.ticker}/3mo`);
  M.sectors.optional = [S3Q];

  /* =========================================================
     4) 레버리지 심리 — 원본 renderLeverage
     원본 모순: 큰 숫자는 시세(quote) 비율, 전일 대비는 '시세 ÷ 차트 끝에서 두 번째 종가', 20일 범위는 차트 종가만 썼다.
     차트가 하루 늦게 갱신되면 세 값이 서로 다른 날짜를 가리킨다 (10:35: 1.269 vs 1.139, 전일 대비 +18.87% 는 이틀 치).
     → 날짜로 맞춘 한 시계열(차트 종가 + 더 최신이면 시세)을 만들어 큰 숫자·전일 대비·20일 범위를 모두 여기서 계산한다.
     ========================================================= */
  const fmtVol = v => (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : String(v));
  M.lev = function (src) {
    const q = (src[S3Q] && src[S3Q].quotes) || {};
    const tq = toHist(src['chart/TQQQ/3mo']), sq = toHist(src['chart/SQQQ/3mo']), uv = toHist(src['chart/UVXY/3mo']);
    const qt = q.TQQQ || {}, qs = q.SQQQ || {}, qu = q.UVXY || {};
    const pt = num(qt.price), ps = num(qs.price);

    const series = ratioByDate(tq, sq);
    const chartLast = series.length ? series[series.length - 1].date : null;
    withQuote(series, minD([ymd(qt.date), ymd(qs.date)]), pt && ps ? pt / ps : null);
    const lastPt = series.length ? series[series.length - 1] : null;
    const cur = lastPt ? lastPt.v : null;
    const prevPt = series.length >= 2 ? series[series.length - 2] : null;
    const chg = cur != null && prevPt && prevPt.v > 0 ? (cur - prevPt.v) / prevPt.v * 100 : null;
    let signal = null, sigLv = 'neu';
    if (cur != null) {
      if (cur > 1.5) { signal = '강한 상승 베팅 우위'; sigLv = 'good'; }
      else if (cur > 1) { signal = '상승 베팅 우위'; sigLv = 'good'; }
      else if (cur > 0.7) { signal = '하락 베팅 우위'; sigLv = 'bad'; }
      else { signal = '강한 하락 베팅 우위'; sigLv = 'bad'; }
    }
    // 20일 범위 안 현재 위치
    let range = null;
    const win = series.slice(-20);
    if (win.length >= 2) {
      const vals = win.map(d => d.v), mn = Math.min(...vals), mx = Math.max(...vals);
      range = { min: mn, max: mx, cur, pct: mx > mn ? (cur - mn) / (mx - mn) * 100 : 50, from: win[0].date, to: win[win.length - 1].date, n: win.length };
    }

    // UVXY: 오늘(마지막 봉) 거래량 vs 직전 5일 평균
    let uvxy = null;
    if (uv && uv.length >= 6) {
      const today = uv[uv.length - 1], vol = today.volume;
      const avg5 = uv.slice(-6, -1).reduce((s, d) => s + d.volume, 0) / 5;
      const chgPct = avg5 > 0 ? (vol - avg5) / avg5 * 100 : null;
      const x = avg5 > 0 ? vol / avg5 : 1;
      const pct = Math.min(x / 3 * 100, 100);                  // 3배 = 100%
      const gaugeLv = x > 2 ? 'bad' : x > 1.3 ? 'warn' : 'good';
      const c = chgPct ?? 0;   // 원본: 변화율이 없으면 모든 비교가 거짓 → 중립
      const [label, lv, desc] = chgPct != null && c > 100 ? ['강한 공포 신호', 'bad', '거래량이 평소의 두 배를 넘었어요 — 하락에 대비하려는 손이 크게 몰렸어요']
        : chgPct != null && c > 50 ? ['헤지 수요 급증', 'warn', '거래량이 평소보다 절반 넘게 많아요 — 하락 대비 수요가 빠르게 늘었어요']
        : chgPct != null && c > 20 ? ['헤지 수요 증가', 'warn', '거래량이 평소보다 조금 많아요 — 하락 대비 수요가 늘고 있어요']
        : chgPct != null && c < -30 ? ['안도 신호', 'good', '거래량이 평소보다 크게 적어요 — 하락 걱정이 누그러졌어요']
        : ['중립', 'neu', '거래량이 평소와 비슷해요'];
      const qd = ymd(qu.date);
      uvxy = { vol, volTxt: fmtVol(vol), avg5, chgPct, x, pct, gaugeLv, label, lv, desc, date: today.date, stale: !!(qd && qd > today.date) };
    }

    return {
      ratio: cur, chg, prevDate: prevPt ? prevPt.date : null, date: lastPt ? lastPt.date : null,
      fromQuote: !!(lastPt && lastPt.quote), chartLast, signal, lv: sigLv, range, uvxy,
      series, asOf: (lastPt && lastPt.date) || (uvxy && uvxy.date) || null,
    };
  };
  // 시세(S3Q)까지 있어야 큰 숫자가 최신 값이 된다 → needs 에 포함 (홈이 needs 만으로 불러도 탭과 같은 값)
  M.lev.needs = ['chart/TQQQ/3mo', 'chart/SQQQ/3mo', 'chart/UVXY/3mo', S3Q];
})();
