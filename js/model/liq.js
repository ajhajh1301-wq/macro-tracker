/* =========================================================
   model/liq.js — 유동성·금리 탭 계산 (DOM 없음, 순수 함수)
   원본: index.html loadT1 · liq-tower (macromonitor.zbbg.kr)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const r1 = v => (num(v) == null ? null : +v.toFixed(1));
  const p2 = n => String(n).padStart(2, '0');
  const MON = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  /** 'YYYY-MM-DD' · 'YYYYMMDD' · 'November 27, 2026' · ISO 시각 → 'YYYY-MM-DD' */
  function ymd(v) {
    if (v == null || v === '') return null;
    const s = String(v).trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s*(\d{4})/); if (m && MON[m[1].toLowerCase()]) return `${m[3]}-${p2(MON[m[1].toLowerCase()])}-${p2(m[2])}`;
    return null;
  }
  const inParen = s => { const m = String(s || '').match(/\((\d{4}-\d{2}-\d{2})\)/); return m ? m[1] : null; };
  const minDate = (...a) => a.filter(Boolean).sort()[0] || null;

  /* =========================================================
     순유동성 모멘텀 — 원본 loadT1 'Net Liquidity Momentum' (/liq → nlMomentum, 워커 계산값)
     NL = 연준 자산 − TGA − ON RRP, Score = (NL현재 − 직전 4주 평균) / |평균| × 100
     ========================================================= */
  M.nl = function (src) {
    const L = src.liq || {}, n = L.nlMomentum || {}, S = n.sources || {}, rr = L.repoRegime || {};
    const score = num(n.score);
    const key = n.regime === 'risk_on' ? 'risk_on' : n.regime === 'risk_off' ? 'risk_off' : null;
    const regime = key === 'risk_on' ? 'Risk-On' : key === 'risk_off' ? 'Risk-Off' : null;
    const series = (n.series || []).filter(x => x && x.date).map(x => ({ date: ymd(x.date), walcl: num(x.walcl), tga: num(x.tga), rrp: num(x.rrp), nl: num(x.nl) }));
    const asOf = ymd(n.asOf) || (series[0] && series[0].date) || ymd(L.asOf);
    // 각 구성값이 어느 자료·날짜인지 (워커 sources 문자열: 'H.4.1 reserve_credit (2026-11-27)', 'DTS daily (2026-11-30)', 'FRED RRPONTSYD daily')
    const walclSrc = String(S.walcl || ''), tgaSrc = String(S.tga || ''), rrpSrc = String(S.rrp || '');
    const walcl = { v: num(n.walcl), date: inParen(walclSrc), rc: /reserve_credit/i.test(walclSrc), src: /H\.4\.1/i.test(walclSrc) ? 'H.4.1' : '' };
    const tga = { v: num(n.tga), date: inParen(tgaSrc), src: /DTS/i.test(tgaSrc) ? '재무부 일별(DTS)' : /H\.4\.1|WTREGEN/i.test(tgaSrc) ? 'H.4.1' : '' };
    const rrp = { v: num(n.rrp), date: inParen(rrpSrc) || (/RRPONTSYD/i.test(rrpSrc) ? ymd(rr.rrpAsOf) : null), src: /RRPONTSYD/i.test(rrpSrc) ? 'FRED 일별' : '' };
    // 원본 경계값(툴팁): +0.5% 초과 확실한 Risk-On · ±0.5% 이내 중립(노이즈) · −0.5% 미만 확실한 Risk-Off
    const strength = score == null ? null : Math.abs(score) <= 0.5 ? 'neutral' : 'strong';
    const sameWalcl = series.length > 1 && series.every(x => x.walcl != null && x.walcl === series[0].walcl);
    return {
      score, regime, key, lv: key === 'risk_on' ? 'good' : key === 'risk_off' ? 'bad' : 'neu',
      desc: key === 'risk_on' ? '유동성 팽창 국면' : key === 'risk_off' ? '유동성 수축 국면' : '—',
      strength, current: num(n.currentNL), avg4w: num(n.avg4wNL), walcl, tga, rrp, series, sameWalcl, asOf,
    };
  };
  M.nl.needs = ['liq'];

  /* =========================================================
     시장 괴리 추적기 — 원본 loadT1 Divergence Tracker
     SPY 4주 모멘텀 = (종가 − 20거래일 전 종가) / 20거래일 전 × 100 (소수 2자리), NL Score 와 부호 비교
     ========================================================= */
  const DIV = {
    bearish: { title: '약세 괴리', tag: '급락 주의', lv: 'bad', desc: '순유동성은 줄었는데 주가는 올랐어요. 돈이 받쳐 주지 않는 상승이라 되돌림이 클 수 있어요.' },
    bullish: { title: '강세 괴리', tag: '매수 기회', lv: 'warn', desc: '순유동성은 늘었는데 주가는 아직 내려 있어요. 돈이 먼저 움직였고 주가가 뒤처진 상태예요.' },
    bull: { title: '정상 랠리', tag: '안전', lv: 'good', desc: '순유동성과 주가가 같이 올라요. 돈이 받쳐 주는 오름세예요.' },
    drain: { title: '정상 하락', tag: '관망', lv: 'neu', desc: '순유동성과 주가가 같이 내려요. 빠져나간 돈만큼 가격이 눈높이를 낮추는 중이에요.' },
  };
  M.div = function (src) {
    const nl = M.nl(src);
    const ch = src['chart/SPY/3mo'] || {};
    // 원본은 종가 배열을 그대로 쓰지만(null 이면 0으로 계산됨), 여기서는 날짜·종가 쌍에서 빈 값을 빼고 20거래일 간격을 맞춘다
    const pairs = (ch.closes || []).map((v, i) => [(ch.dates || [])[i], num(v)]).filter(p => p[1] != null);
    const closes = pairs.map(p => p[1]);
    const spy4w = closes.length >= 21 && closes[closes.length - 21]
      ? +((closes[closes.length - 1] - closes[closes.length - 21]) / closes[closes.length - 21] * 100).toFixed(2) : null;
    const s = nl.score;
    let type = null;
    if (s != null && spy4w != null) {
      if (s < 0 && spy4w > 0) type = 'bearish';
      else if (s > 0 && spy4w < 0) type = 'bullish';
      else if (s >= 0 && spy4w >= 0) type = 'bull';
      else type = 'drain';
    }
    const spyAsOf = pairs.length ? ymd(pairs[pairs.length - 1][0]) : null;
    return Object.assign({ type, nlScore: s, spy4w, spyAsOf, spyLast: closes.length ? closes[closes.length - 1] : null, nlAsOf: nl.asOf, asOf: minDate(nl.asOf, spyAsOf) || nl.asOf }, type ? DIV[type] : { title: null, tag: null, lv: 'neu', desc: '' });
  };
  M.div.needs = ['liq', 'chart/SPY/3mo'];
  M.div.CFG = DIV;

  /* =========================================================
     NL Score 1~4주 예측 — 원본 loadT1 'NL 1~4주 예측 계산'
     예측 NL[w] = 현재 NL − 누적 netDrain, 예측 Score = (예측 NL − 이동 4주 평균) / |평균| × 100
     이동 평균 = 앞선 예측주 + 현재 실제 + 과거 실제 (원본과 같은 순서)
     ========================================================= */
  const CONF = ['높음', '중간', '낮음', '낮음'];   // 원본 W1~W4 신뢰도
  M.fcst = function (src) {
    const nl = M.nl(src);
    const n = (src.liq || {}).nlMomentum || {};
    const drains = (((src.liqTower || {}).vampire || {}).weeks) || [];
    const nlSeries = n.series || [];
    const cur = num(n.currentNL);
    const base = { current: { score: nl.score, nl: cur, regime: nl.regime, lv: nl.lv }, asOf: nl.asOf };
    if (cur == null || drains.length < 4 || nlSeries.length < 4) return Object.assign(base, { ok: false, items: [] });
    const fNLs = []; let cum = 0;
    for (let w = 0; w < 4; w++) { cum += num(drains[w] && drains[w].netDrain) ?? 0; fNLs.push(+(cur - cum).toFixed(2)); }
    const items = fNLs.map((fNL, w) => {
      const prior4 = [];
      for (let k = 1; k <= 4; k++) {
        if (k <= w) prior4.push(fNLs[w - k]);
        else if (k === w + 1) prior4.push(nlSeries[0] ? num(nlSeries[0].nl) : null);
        else prior4.push(nlSeries[k - w - 1] ? num(nlSeries[k - w - 1].nl) : null);
      }
      const valid = prior4.filter(v => v != null);
      const avg = valid.length ? valid.reduce((s, v) => s + v, 0) / valid.length : null;
      const score = avg != null && Math.abs(avg) > 1 ? +((fNL - avg) / Math.abs(avg) * 100).toFixed(2) : null;
      const regime = score == null ? null : score > 0 ? 'Risk-On' : score < 0 ? 'Risk-Off' : '중립';
      const d = drains[w] || {};
      const weekDrain = num(d.netDrain) ?? 0;
      return { w: w + 1, label: d.label || `W${w + 1}`, dateRange: d.dateRange || '', fNL, score, regime, lv: regime === 'Risk-On' ? 'good' : regime === 'Risk-Off' ? 'bad' : 'neu', weekDrain, change: -weekDrain, conf: CONF[w] };
    });
    return Object.assign(base, { ok: true, items });
  };
  M.fcst.needs = ['liq', 'liqTower'];

  /* =========================================================
     MMF 자금 이동 국면 — 원본 loadT1 'MMF Quality Analysis' (5가지 국면 매트릭스)
     4주 Δ: ICI 히스토리 [0]−[4], 은행예금 series [0]−[4], RRP 는 5영업일 Δ로 방향 대리 (원본과 동일)
     ========================================================= */
  const MMF = {
    A_danger: { state: '예금 이탈 심화', tag: '위험', lv: 'bad', why: '4주 동안 MMF로 들어간 돈이 은행 예금에서 빠진 돈의 1.5배를 넘어요. 예금이 마르면 은행이 대출을 줄일 수밖에 없어 돈 빌리기가 어려워질 수 있어요.' },
    A_warn: { state: '조용한 뱅크런', tag: '경고', lv: 'warn', why: '예금은 줄고 MMF는 늘었지만, MMF 증가가 예금 감소의 1.5배 이하예요. 예금 일부가 MMF 쪽으로 옮겨 가는 초기 단계예요.' },
    B_safe: { state: '건강한 자금 대기', tag: '안전', lv: 'good', why: '은행 예금을 깎지 않고 MMF가 불었어요. 위험자산 밖에서 때를 기다리는 현금이 쌓이는 중이에요.' },
    C_bull: { state: '진짜 랠리', tag: '유동성 공급', lv: 'good', why: 'MMF 잔고와 역레포(RRP) 잔고가 모두 줄었어요. 묶여 있던 현금이 시장으로 풀려나오는 흐름이에요.' },
    D_fake: { state: '가짜 랠리 주의', tag: '심리적 랠리', lv: 'warn', why: 'MMF는 줄었는데 역레포(RRP)는 줄지 않았어요. 새 돈이 들어온 게 아니라 있던 돈이 자리만 바꾼 거라 오름세가 오래가기 어려울 수 있어요.' },
  };
  M.mmfFlow = function (src) {
    const L = src.liq || {}, I = src.ici || null;
    const mmf = L.mmf || {}, bd = L.bankDeposits || {}, rr = L.repoRegime || {};
    const hist = (I && I.history) || [];
    const kvCount = I ? (num(I.kvCount) ?? 0) : 0;
    const m0 = hist[0] ? num(hist[0].totalB) : null, m4 = hist[4] ? num(hist[4].totalB) : null;
    const mmf4w = m0 != null && m4 != null ? +(m0 - m4).toFixed(1) : null;
    const bs = bd.series || [];
    const b0 = bs[0] ? num(bs[0].value) : null, b4 = bs[4] ? num(bs[4].value) : null;
    const bank4w = b0 != null && b4 != null ? +(b0 - b4).toFixed(1) : null;
    const rrpD = num(rr.rrpDelta5d);
    let key = null, ratio = null;
    if (mmf4w != null && bank4w != null && rrpD != null) {
      if (mmf4w > 0) {
        if (bank4w < 0) { ratio = +(mmf4w / Math.abs(bank4w)).toFixed(2); key = ratio > 1.5 ? 'A_danger' : 'A_warn'; }
        else key = 'B_safe';
      } else key = rrpD < 0 ? 'C_bull' : 'D_fake';
    }
    const c = key ? MMF[key] : { state: null, tag: null, lv: 'neu', why: '' };
    const mt = mmf.total || {};
    const total = I && num(I.total) != null ? { T: I.total, asOf: ymd(I.weekEnded), wow: num(I.changeB), src: 'ICI' }
      : { T: num(mt.current) != null ? mt.current / 1000 : null, asOf: ymd(mt.asOf), wow: num(mt.delta), src: '/liq' };
    const bankRel = bs[0] && ymd(bs[0].released);
    return {
      key, state: c.state, tag: c.tag, lv: c.lv, why: c.why, ratio,
      d4w: { mmf: mmf4w, bank: bank4w, rrp: rrpD },
      d4wDates: { mmf: [hist[4] && ymd(hist[4].weekEnded), hist[0] && ymd(hist[0].weekEnded)], bank: [bs[4] && ymd(bs[4].date), bs[0] && ymd(bs[0].date)] },
      kvCount, kvOk: kvCount >= 5, hasIci: !!I,
      total, rrp: { cur: num(rr.rrpCurrent), d5: rrpD, asOf: ymd(rr.rrpAsOf) },
      bank: { cur: num(bd.current), wow: num(bd.delta), asOf: ymd(bd.asOf), released: bankRel },
      asOf: total.asOf || ymd(bd.asOf) || ymd(L.asOf), releasedAt: null,
    };
  };
  M.mmfFlow.needs = ['liq', 'ici'];
  M.mmfFlow.CFG = MMF;

  /* =========================================================
     민간 레포 유입 국면 — 원본 loadT1 Regime Matrix (워커 repoRegime.regime)
     ========================================================= */
  const REPO = {
    expansion: { state: '정상 유입', tag: '유동성 확장', lv: 'good', desc: '역레포(RRP)에서 나온 돈이 민간 레포 시장으로 넘어가 거래량이 늘었어요. 연준에 맡겨 뒀던 현금이 시장에서 돌기 시작한 거예요.' },
    divergence: { state: '분산 및 대기', tag: '엇갈림', lv: 'warn', desc: 'RRP 잔고는 줄지만 레포 거래량은 늘지 않아요. 나온 돈이 단기 국채(T-Bill)로 가거나 아직 쓰이지 않고 있어요.' },
    contraction: { state: '유동성 파킹', tag: '유동성 수축', lv: 'bad', desc: '돈이 다시 연준 역레포(RRP)로 들어가 쌓이고 있어요. 레포 거래량과 상관없이 시장에서 현금이 빠지는 쪽이에요.' },
  };
  M.repo = function (src) {
    const rr = (src.liq || {}).repoRegime || {};
    // 원본: 모르는 regime 값은 divergence 설정으로 표시
    const key = rr.regime ? (REPO[rr.regime] ? rr.regime : 'divergence') : null;
    const c = key ? REPO[key] : { state: null, tag: null, lv: 'neu', desc: '' };
    const rrpAsOf = ymd(rr.rrpAsOf), sofrAsOf = ymd(rr.sofrVolAsOf);
    return {
      key, state: c.state, tag: c.tag, lv: c.lv, desc: c.desc,
      rrpD5: num(rr.rrpDelta5d), sofrD5: num(rr.sofrVolDelta5d), rrpCur: num(rr.rrpCurrent), sofrCur: num(rr.sofrVolCurrent),
      rrpAsOf, sofrAsOf, asOf: minDate(rrpAsOf, sofrAsOf) || ymd((src.liq || {}).asOf),
    };
  };
  M.repo.needs = ['liq'];
  M.repo.CFG = REPO;

  /* =========================================================
     연준·재무부 배관 — 원본 renderTowerS1~S4 (/liq-tower) + checkQraStatus (/qra-status)
     ========================================================= */
  const termKo = t => String(t || '').replace(/(\d+)-Week/g, '$1주').replace(/(\d+)-Year/g, '$1년').replace(/(\d+)-Month/g, '$1개월').replace(/-/g, ' ').trim() + '물';
  M.fed = function (src) {
    const T = src.liqTower || {}, fed = T.fed || {}, h = fed.h41 || {};
    const h41Date = ymd(h.data_date);
    const g = k => { const d = h[k]; return d ? { cur: num(d.cur), prev: num(d.prev), delta: num(d.delta), date: ymd(d.date) } : null; };

    /* ---- S1: H.4.1 ---- */
    const res = g('reserve_balances'), rrpH = g('rrp'), buf = g('buffer'), ta = g('total_assets'), loans = g('loans');
    const an = h.walcl_anomaly || {};
    const regime = an.regime ?? 'QT';
    const regimeLabel = regime === 'QT' ? '긴축(QT)' : '완화(QE)';
    // 원본 LED: SPIKE_WARNING 빨강 · WATCH 주황 · 지준금 < $2.5T 빨강 · < $3T 주황 · 그 외 초록
    const rc = res ? res.cur : null;
    const status = an.status === 'SPIKE_WARNING' ? { text: '경색 경고', lv: 'bad' }
      : an.status === 'WATCH' ? { text: '총자산 증가 주의', lv: 'warn' }
      : rc == null ? { text: null, lv: 'neu' } : rc < 2500 ? { text: '지준금 위험', lv: 'bad' } : rc < 3000 ? { text: '지준금 주의', lv: 'warn' } : { text: '지준금 여유', lv: 'good' };
    const anomaly = {
      status: an.status || null, regime, regimeLabel, avg13w: num(an.avg_13w_delta), threshold: num(an.threshold) ?? 10,
      walclDelta: num(an.walcl_delta), loansDelta: num(an.loans_delta), loansCur: num(an.loans_cur), loansCause: (num(an.loans_delta) ?? 0) > 2,
    };
    // 부채 구조 (원본: 값 > 0 인 항목만, 비율 = 값/총계)
    const lib = h.liabilities || {}, tot = num(lib.total) || 1;
    const liab = [['res', '지준금'], ['rrp', 'RRP'], ['tga', 'TGA'], ['curr', '화폐'], ['other', '기타']]
      .map(([k, label]) => ({ k, label, val: num(lib[k]) })).filter(b => b.val > 0).map(b => Object.assign(b, { pct: b.val / tot * 100 }));

    /* ---- S2: TGA (DTS 일별 우선) ---- */
    const dts = ((fed.tgaDts || {}).series || []).filter(o => o && o.date && num(o.close) != null);
    const tg = h.tga || {};
    let tga = { cur: num(tg.cur), date: ymd(tg.date) || h41Date, src: tg.source === 'DTS' ? 'DTS' : 'H.4.1', d1: num(tg.delta), unified: false };
    const dl = dts[dts.length - 1];
    // 모순 처리: H.4.1 카드의 TGA(h41.tga)가 DTS 시계열 마지막 날보다 오래됐으면 DTS 최신값으로 통일한다
    if (dl && (!tga.date || dl.date > tga.date)) {
      tga = { cur: dl.close, date: dl.date, src: 'DTS', d1: dts.length >= 2 ? +(dl.close - dts[dts.length - 2].close).toFixed(1) : null, unified: true, was: { cur: tga.cur, date: tga.date } };
    }
    const wk = dts.length >= 6 ? +(dts[dts.length - 1].close - dts[dts.length - 6].close).toFixed(1) : null;
    // 원본 LED: 전일 Δ ≥ +40B 빨강 / ≥ +15B 주황 · 주간 Δ ≥ +60B 빨강 / ≥ +25B 주황 (증가만 경고)
    const dayD = tga.src === 'DTS' ? tga.d1 : null;
    const weekD = wk ?? (tga.src !== 'DTS' ? tga.d1 : null);
    const lvDay = dayD == null ? -1 : dayD >= 40 ? 2 : dayD >= 15 ? 1 : 0;
    const lvWeek = weekD == null ? -1 : weekD >= 60 ? 2 : weekD >= 25 ? 1 : 0;
    const tlv = Math.max(lvDay, lvWeek);
    const tgaState = tlv < 0 ? { text: null, lv: 'neu' } : [{ text: '안정', lv: 'good' }, { text: '흡수 주의', lv: 'warn' }, { text: '흡수 중', lv: 'bad' }][tlv];
    const hint = tga.d1 == null ? '' : tga.d1 < -20 ? 'TGA 잔고가 줄었어요. 재무부가 쓴 돈이 시장으로 나가요' : tga.d1 > 20 ? 'TGA 잔고가 늘었어요. 시장의 현금이 재무부 계좌로 들어가요' : 'TGA 잔고 변화가 크지 않아요';
    const tgaSeries = dts.length > 1 ? dts.map(o => ({ date: o.date, value: o.close }))
      : (fed.tgaSeries || []).filter(o => o && num(o.value) != null).map(o => ({ date: ymd(o.date), value: +(o.value / 1000).toFixed(1) }));
    Object.assign(tga, { wk, lvDay, lvWeek, state: tgaState.text, lv: tgaState.lv, hint, series: tgaSeries, seriesSrc: dts.length > 1 ? 'DTS 일별' : 'WTREGEN 주간' });

    // 국채 순발행 모멘텀 (연준 보유 국채 WoW Δ, H.4.1 proxy) — 원본: Δ<0 QT 흡수 압박, 그 외 QE 방출
    const tt = g('treasury_total');
    const ttD = tt ? tt.delta : null;
    const issue = { delta: ttD, cur: tt ? tt.cur : null, date: tt ? tt.date : null,
      state: ttD == null ? null : ttD < 0 ? '흡수 압박' : '유동성 방출', lv: ttD == null ? 'neu' : ttD < 0 ? 'bad' : 'good',
      hint: ttD == null ? '' : ttD < 0 ? '연준이 가진 국채가 줄었어요(QT). 그만큼 시장 현금이 빠지는 쪽이에요' : ttD > 0 ? '연준이 가진 국채가 늘었어요. 그만큼 시장에 현금이 풀리는 쪽이에요' : '연준이 가진 국채가 그대로예요. 시장 현금을 거둬들이지 않았어요' };

    /* ---- SOMA 만기 분포 ---- */
    const mat = h.maturity || {};
    const soma = [['treasury_within_15d', '15일 이내'], ['treasury_d16_90d', '16~90일'], ['treasury_d91_1y', '91일~1년'], ['treasury_y1_5y', '1~5년'], ['treasury_y5_10y', '5~10년'], ['treasury_over_10y', '10년 초과']]
      .map(([k, label]) => ({ label, v: num(mat[k]) }));
    const hasSoma = soma.some(b => b.v != null);
    const within1y = hasSoma ? soma.slice(0, 3).reduce((a, b) => a + (b.v || 0), 0) : null;

    /* ---- S3: QRA · 결제 예정 ---- */
    const qs = (src.qraStatus && src.qraStatus.active) || null;
    const q = qs || T.qraActive || null;
    const qra = q ? {
      quarter: q.target_quarter || null, net: num(q.net_borrowing_billions), tgaTarget: num(q.tga_target_balance_billions),
      appliedBy: q.applied_by === 'manual' ? 'manual' : 'auto', appliedAt: q.applied_at || null, announced: ymd(q.announcement_date),
      srcUrl: q.source_url || '', pdfUrl: q.pdf_url || '', match: q.quarter_match !== false,
      others: (q.quarters || []).filter(x => x && x.quarter && x.quarter !== q.target_quarter).map(x => ({ quarter: x.quarter, net: num(x.net_borrowing_billions), cash: num(x.end_cash_balance_billions) })),
      quote: ((q.quarters || []).find(x => x && x.quarter === q.target_quarter) || {}).evidence_quote || '',
    } : null;
    const settle = (T.auctions || []).slice(0, 10).map(a => {
      const amt = num(a.offeringAmt);
      return { name: `${a.type || ''} ${termKo(a.term)}`.trim(), type: a.type, auction: ymd(a.auctionDate), issue: ymd(a.issueDate), amt: amt && amt > 0 ? amt / 1e9 : null };
    });

    /* ---- S4: 유동성 드레인 4주 예측 (부호: + 공급, − 흡수) ---- */
    const vamp = T.vampire || {};
    const weeks = (vamp.weeks || []).map(w => {
      const b = w.breakdown || {}, neg = v => (num(v) == null ? null : r1(-v));
      return {
        label: w.label || '', wk: (String(w.label || '').match(/\d+/) || [''])[0], dateRange: w.dateRange || '',
        net: neg(w.netDrain), netDrain: num(w.netDrain),
        comp: { gov: neg(b.govOutflow), bill: neg(b.billAbsorb), coupon: neg(b.couponDrain), qt: neg(b.qtDrain) },
        meta: w.meta || null, auctions: (w.auctionDetail || []).slice(0, 4).map(a => ({ label: a.label, gross: num(a.grossBn) })), danger: !!w.isDangerZone,
      };
    });
    const drain = { weeks, rrpBn: num(vamp.rrpBn), billWeightLabel: vamp.billWeightLabel || '', danger: weeks.filter(w => w.danger), hasAlert: weeks.some(w => w.danger) };

    const savedAt = ymd(T._savedAt || h._savedAt);
    return {
      h41: { date: h41Date, res, rrp: rrpH, buf, ta, loans, anomaly, status, liab, liabTotal: num(lib.total), liabTgaDts: tg.source === 'DTS', tgaDate: ymd(tg.date) },
      tga, issue, soma, hasSoma, within1y, qra, settle, drain, savedAt,
      asOf: h41Date || savedAt,
    };
  };
  M.fed.needs = ['liqTower'];
  M.fed.optional = ['qraStatus'];
  M.fed.ymd = ymd;

  /* ---------- 국채 금리 · 장단기 금리차 ----------
     원본 loadT1: 금리 카드(liq.yields), 스프레드 카드(liq.spreads, 10거래일 평균·3단계 신호·최근 정상화), 금리 시계열(/yields-hist) */
  M.rates = function (src) {
    const L = src.liq || {}, Y = src.yieldsHist || {};
    const yd = L.yields || {};
    const tenors = [['dgs2', '2년물'], ['dgs5', '5년물'], ['dgs10', '10년물'], ['dgs30', '30년물']]
      .map(([k, name]) => ({ key: k, name, v: num(yd[k] && yd[k].current), d: num(yd[k] && yd[k].delta), asOf: yd[k] && yd[k].asOf }));

    // 원본 spAvg10: 최근 10거래일 값(%)×100 의 평균, 소수 1자리
    const avg10 = hist => {
      const s = [...(hist || [])].sort((a, b) => b.date.localeCompare(a.date));
      const v = s.slice(0, 10).map(d => d.value * 100).filter(x => x != null && isFinite(x));
      return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null;
    };
    const spread = (sp, label, sub) => {
      if (!sp) return null;
      const bp = sp.current != null ? +(sp.current * 100).toFixed(1) : null;
      const a10 = avg10(sp.history);
      // 원본 3단계 신호: 정상(현재>0·평균>0) / 경고(현재<0·평균>0) / 역전(현재<0·평균<0) / 그 외 —
      let status = '—', lv = 'neu';
      if (bp != null && bp > 0 && a10 != null && a10 > 0) { status = '정상'; lv = 'good'; }
      else if (bp != null && bp < 0 && a10 != null && a10 > 0) { status = '경고'; lv = 'warn'; }
      else if (bp != null && bp < 0 && a10 != null && a10 < 0) { status = '역전'; lv = 'bad'; }
      const hist = [...(sp.history || [])].sort((a, b) => a.date.localeCompare(b.date)).map(d => ({ date: d.date, bp: +(d.value * 100).toFixed(2) }));
      // 최근 정상화(0 이하 → 플러스로 바뀐 날) 1회
      let lastCross = null;
      for (let i = hist.length - 1; i >= 1; i--) if (hist[i].bp > 0 && hist[i - 1].bp <= 0) { lastCross = hist[i].date; break; }
      return { label, sub, bp, avg10: a10, status, lv, lastCross, hist, asOf: sp.asOf };
    };
    const s = L.spreads || {};
    const yh = Y.labels && Y.labels.length ? { labels: Y.labels, dgs2: Y.dgs2, dgs5: Y.dgs5, dgs10: Y.dgs10, dgs30: Y.dgs30 } : null;
    return {
      tenors,
      s2_10: spread(s.s2_10, '2s10s', '시장 심리'),
      s3m_10: spread(s.s3m_10, '3m10y', '뉴욕 연준 침체 모델'),
      yh,
      asOf: (tenors.find(t => t.asOf) || {}).asOf || (yh && yh.labels[yh.labels.length - 1]) || L.asOf,
    };
  };
  M.rates.needs = ['liq'];
  M.rates.optional = ['yieldsHist'];
})();
