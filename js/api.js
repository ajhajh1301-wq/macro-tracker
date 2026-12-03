/* =========================================================
   api.js — 데이터 받기 · 저장본 · 상태
   - 원본 사이트(macromonitor.zbbg.kr)가 쓰는 공개 엔드포인트를 그대로 읽는다.
   - 같은 소스는 유효 시간 안에 한 번만 받는다 (원본 서버 부담 최소화, force=1 은 쓰지 않음).
   - 받은 데이터는 브라우저에 저장해 두고, 다음 방문 첫 화면과 연결 실패 때 쓴다.
   ========================================================= */
(function () {
  const W = 'https://macrolens-worker.macrolens.workers.dev';
  const GH = 'https://raw.githubusercontent.com/z66g/macromonitor/main/data';
  const OFR = 'https://data.financialresearch.gov/v1/series/multifull';
  const MIN = 60000;
  const ymdAgo = (days, months = 0) => { const d = new Date(); d.setDate(d.getDate() - days); d.setMonth(d.getMonth() - months); return d.toISOString().slice(0, 10); };
  const AJ = { Accept: 'application/json' };

  /* 고정 소스 — key: { url, ttl(ms), timeout(ms), label } */
  const SRC = {
    market:         { url: () => `${W}/market`, ttl: 5 * MIN, timeout: 12000, label: '시세 스냅샷' },
    liq:            { url: () => `${W}/liq`, ttl: 15 * MIN, timeout: 20000, label: '유동성·금리·물가' },
    liqTower:       { url: () => `${W}/liq-tower`, ttl: 15 * MIN, timeout: 20000, label: '유동성 예측모델' },
    ici:            { url: () => `${W}/ici`, ttl: 30 * MIN, timeout: 15000, label: 'MMF 자산 (ICI)' },
    h41:            { url: () => `${W}/h41-history?weeks=52`, ttl: 30 * MIN, timeout: 90000, label: '연준 H.4.1' },
    dxy:            { url: () => `${W}/dxy`, ttl: 15 * MIN, timeout: 15000, label: '달러 인덱스' },
    jpy:            { url: () => `${W}/jpy`, ttl: 15 * MIN, timeout: 10000, label: '엔/달러' },
    ofrFsi:         { url: () => `${W}/ofr-fsi`, ttl: 30 * MIN, timeout: 10000, label: '금융 스트레스' },
    pipe3:          { url: () => `${W}/pipe3`, ttl: 30 * MIN, timeout: 15000, label: '신용·실물 리스크' },
    yieldsHist:     { url: () => `${W}/yields-hist`, ttl: 30 * MIN, timeout: 20000, label: '국채 금리 시계열' },
    t2:             { url: () => `${W}/t2`, ttl: 30 * MIN, timeout: 25000, label: '실물 경기' },
    t3:             { url: () => `${W}/t3`, ttl: 30 * MIN, timeout: 25000, label: '글로벌' },
    onchain:        { url: () => `${W}/onchain-macro`, ttl: 30 * MIN, timeout: 20000, label: '온체인' },
    calendar:       { url: () => `${W}/calendar`, ttl: 30 * MIN, timeout: 15000, label: '이벤트 캘린더' },
    econResults:    { url: () => `${GH}/econ_results.json`, ttl: 30 * MIN, timeout: 12000, label: '지표 발표 결과' },
    news:           { url: () => `${W}/news`, ttl: 10 * MIN, timeout: 15000, label: '뉴스' },
    newsDigest:     { url: () => `${W}/news-digest`, ttl: 10 * MIN, timeout: 10000, label: '핵심 뉴스' },
    auctionResults: { url: () => `${W}/auction-results?limit=100`, ttl: 30 * MIN, timeout: 20000, label: '국채 경매 결과' },
    auctions:       { url: () => `${GH}/auctions.json`, ttl: 30 * MIN, timeout: 12000, label: '국채 경매 일정' },
    qraStatus:      { url: () => `${W}/qra-status`, ttl: 60 * MIN, timeout: 8000, label: '재무부 QRA' },
    ofrNypd:        { url: () => `${OFR}?mnemonics=NYPD-PD_SB_T_L30-A,NYPD-PD_SL_T_L30-A,NYPD-PD_SB_T_GE30-A,NYPD-PD_SL_T_GE30-A&start_date=${ymdAgo(151 * 7 + 14)}&remove_nulls=true`, headers: AJ, ttl: 60 * MIN, timeout: 15000, label: '프라이머리 딜러 (OFR)' },   // 원본: 151주 + 14일
    ofrMmf:         { url: () => `${OFR}?mnemonics=MMF-MMF_TOT-M,MMF-MMF_T_TOT-M,MMF-MMF_RP_TOT-M,MMF-MMF_RP_wFR-M,MMF-MMF_RP_wDFI-M,MMF-MMF_RP_wFFI-M,MMF-MMF_RP_wFICC-M,MMF-MMF_BRA_TOT-M,MMF-MMF_AG_TOT-M&start_date=${ymdAgo(0, 8)}&remove_nulls=true`, headers: AJ, ttl: 60 * MIN, timeout: 15000, label: 'MMF 포트폴리오 (OFR)' },
    // 뉴욕 연준 — 원본이 브라우저에서 직접 받는 단기자금시장 지표 (워커 /fred 는 이 시리즈를 거절함)
    nyfedSofr:      { url: () => 'https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json', headers: AJ, ttl: 30 * MIN, timeout: 15000, label: 'SOFR (뉴욕 연준)' },
    nyfedRrp:       { url: () => 'https://markets.newyorkfed.org/api/rp/reverserepo/all/results/last/2.json', headers: AJ, ttl: 30 * MIN, timeout: 15000, label: 'ON RRP (뉴욕 연준)' },
    nyfedSrf:       { url: () => 'https://markets.newyorkfed.org/api/rp/repo/all/results/last/14.json', headers: AJ, ttl: 30 * MIN, timeout: 15000, label: 'SRF (뉴욕 연준)' },
  };
  /* 매개변수 소스 — 'fred/ID/LIMIT', 'chart/TICKER/RANGE', 'quotes/T1,T2' */
  function resolve(key) {
    if (SRC[key]) return SRC[key];
    const [kind, a, b] = key.split('/');
    if (kind === 'fred') return { url: () => `${W}/fred?series_id=${encodeURIComponent(a)}&limit=${+b || 2}&sort_order=desc`, ttl: 30 * MIN, timeout: 12000, label: `FRED ${a}` };
    if (kind === 'chart') return { special: 'chart', ticker: a, range: b || '3mo', ttl: 10 * MIN, timeout: 12000, label: `${a} 차트` };
    if (kind === 'quotes') return { special: 'quotes', tickers: a.split(','), ttl: 5 * MIN, timeout: 12000, label: '시세' };
    if (kind === 'yq') return { special: 'yq', tickers: a.split(','), ttl: 3 * MIN, timeout: 12000, label: '실시간 시세' };
    throw new Error('unknown source ' + key);
  }

  /* ---------- 요청: 동시 6개 제한 · 일시 오류 재시도 (원본과 같은 방식) ---------- */
  const MAX = 6; let active = 0; const waitQ = [];
  const acquire = () => active < MAX ? (active++, Promise.resolve()) : new Promise(r => waitQ.push(r));
  const release = () => { const n = waitQ.shift(); if (n) n(); else active--; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function fetchJSON(url, ms, headers, retries = 2) {
    for (let a = 0; ; a++) {
      await acquire();
      const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), ms);
      let resp = null, err = null;
      try { resp = await fetch(url, { headers, signal: ctrl.signal, cache: 'no-cache' }); } catch (e) { err = e; }   // no-cache: 서버가 304로 가볍게 답할 수 있게
      finally { clearTimeout(timer); release(); }
      const timedOut = err && err.name === 'AbortError';
      const retryable = err ? (!timedOut || a === 0) : (resp.status === 429 || resp.status >= 500);
      if (!retryable || a >= retries) {
        if (err) throw new Error(timedOut ? '응답 시간 초과' : '연결 실패');
        if (!resp.ok) throw new Error('서버 오류 ' + resp.status);
        const d = await resp.json();
        if (!d || d.error) throw new Error(d && d.error ? String(d.error).slice(0, 80) : '빈 응답');
        return d;
      }
      await sleep(800 * (a + 1) + Math.random() * 400);
    }
  }

  /* ---------- 시세: /market 스냅샷 우선, 없거나 6시간 지난 종목만 실시간 경로 ---------- */
  const MARKET_STALE = 6 * 3600 * 1000;
  const mktFresh = e => e && e.price != null && e.dates && e.dates.length && Date.now() - new Date(e.fetchedAt || 0).getTime() < MARKET_STALE;
  async function quotes(tickers, ms) {
    const snap = await get('market').then(r => r.data).catch(() => null);
    const out = {}, miss = [];
    for (const t of tickers) {
      const e = snap && snap.tickers && snap.tickers[t];
      if (mktFresh(e)) { const { dates, closes, volumes, ...q } = e; out[t] = q; } else miss.push(t);
    }
    if (miss.length) {
      const live = await fetchJSON(`${W}/yahoo?tickers=${miss.map(encodeURIComponent).join(',')}`, ms).catch(() => null);
      for (const t of miss) out[t] = (live && live.quotes && live.quotes[t]) || { ticker: t, error: '수신 실패', price: null };
    }
    if (!Object.values(out).some(q => q && q.price != null)) throw new Error('시세 수신 실패');
    return { quotes: out, asOf: snap && snap.checkedAt };
  }
  /* 실시간 시세만 (스냅샷을 거치지 않음) — '오늘 시장' 탭용. 스냅샷의 등락률은 종목에 따라 기준일이 어긋나는 경우가 있어서.
     워커가 한 번에 15개까지만 받으므로 나눠서 요청. 등락은 pctChange 만 믿는다 (prevClose 는 직전 체결가라 기준이 다름) */
  async function yq(tickers, ms) {
    const parts = []; for (let i = 0; i < tickers.length; i += 15) parts.push(tickers.slice(i, i + 15));
    const rs = await Promise.all(parts.map(p => fetchJSON(`${W}/yahoo?tickers=${p.map(encodeURIComponent).join(',')}`, ms).catch(() => null)));
    const out = {};
    tickers.forEach(t => { const q = rs.map(r => r && r.quotes && r.quotes[t]).find(Boolean); out[t] = q && isNum(q.price) ? q : { ticker: t, error: '수신 실패', price: null }; });
    if (!Object.values(out).some(q => q.price != null)) throw new Error('시세 수신 실패');
    return { quotes: out, fetchedAt: new Date().toISOString() };
  }
  async function chart(ticker, range, ms) {
    if (range === '3mo' || range === '1mo') {
      const snap = await get('market').then(r => r.data).catch(() => null);
      const e = snap && snap.tickers && snap.tickers[ticker];
      if (mktFresh(e)) {
        let { dates, closes, volumes } = e;
        if (range === '1mo') {
          const cut = new Date(dates[dates.length - 1] + 'T00:00:00Z'); cut.setUTCMonth(cut.getUTCMonth() - 1);
          const from = dates.findIndex(d => d >= cut.toISOString().slice(0, 10));
          if (from > 0) { dates = dates.slice(from); closes = closes.slice(from); volumes = volumes.slice(from); }
        }
        return { ticker, range, name: e.name, currency: e.currency, count: dates.length, dates, closes, volumes };
      }
    }
    return fetchJSON(`${W}/yahoo-chart?ticker=${encodeURIComponent(ticker)}&range=${range}`, ms);
  }

  /* ---------- 캐시 ---------- */
  const mem = new Map();          // key -> { at, p, gen, failed }
  const last = new Map();         // key -> { data, at }  이번 방문에서 마지막으로 성공한 값 (저장 못 한 큰 응답 대비)
  const status = {};              // key -> { state: ok|cached|error|loading, at, error, label }
  const LS = 'mt:c:';
  const listeners = new Set();
  const emit = () => listeners.forEach(f => { try { f(status); } catch (e) {} });
  let gen = 0;                    // 수동 새로고침 회차 — 같은 회차 안에서는 키마다 한 번만 받는다
  const parsed = new Map();       // key -> { at, data }  저장본 파싱 결과 (섹션마다 큰 JSON 을 다시 파싱하지 않게)
  function saved(key) {
    if (parsed.has(key)) return parsed.get(key);
    let v = null; try { const s = store.get(LS + key); v = s ? JSON.parse(s) : null; } catch (e) { v = null; }
    if (v) parsed.set(key, v);
    return v;
  }
  function save(key, data) {
    const at = Date.now(); parsed.set(key, { at, data });
    const s = JSON.stringify({ at, data });
    if (s.length > 1500000) return;                       // 너무 큰 응답은 저장하지 않음 (이번 방문 동안은 last 로 대체)
    if (!store.set(LS + key, s)) {                        // 용량이 차면 오래된 것부터 지운다
      const ks = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(LS)) ks.push(k); } } catch (e) {}
      ks.map(k => { let at0 = 0; try { at0 = JSON.parse(store.get(k) || '{}').at || 0; } catch (e) {} return [k, at0]; })
        .sort((a, b) => a[1] - b[1]).slice(0, 4).forEach(([k]) => { store.del(k); parsed.delete(k.slice(LS.length)); });
      store.set(LS + key, s);
    }
  }

  /**
   * get(key, {force}) → Promise<{ data, at, cached, error }>
   *  - force: TTL 을 무시하고 다시 받는다. 단, 이번 새로고침 회차에 이미 받았거나 받는 중이면 그 결과를 같이 쓴다
   *  - cached:true 면 연결에 실패해 저장본(또는 이번 방문의 마지막 성공 값)을 돌려준 것
   *  - 둘 다 없으면 reject
   */
  function get(key, opt = {}) {
    const src = resolve(key);
    const hit = mem.get(key);
    if (hit && !opt.force && Date.now() - hit.at < src.ttl) return hit.p;
    if (hit && opt.force && !hit.settled) return hit.p;                                   // 받는 중이면 회차와 상관없이 같이 쓴다 (새로고침 연타 대비)
    if (hit && opt.force && hit.gen === gen && !hit.failed && Date.now() - hit.at < src.ttl) return hit.p;   // 이번 회차에 이미 받았고 아직 유효
    status[key] = Object.assign(status[key] || {}, { state: 'loading', label: src.label });
    emit();
    const run = src.special === 'quotes' ? quotes(src.tickers, src.timeout)
      : src.special === 'yq' ? yq(src.tickers, src.timeout)
      : src.special === 'chart' ? chart(src.ticker, src.range, src.timeout)
      : fetchJSON(src.url(), src.timeout, src.headers);
    const ent = { at: Date.now(), p: null, gen, failed: false, settled: false };
    ent.p = run.then(data => {
      ent.settled = true;
      save(key, data); last.set(key, { data, at: Date.now() });
      status[key] = { state: 'ok', at: Date.now(), label: src.label };
      emit();
      return { data, at: Date.now(), cached: false };
    }).catch(err => {
      ent.failed = true; ent.settled = true;
      const ls = saved(key), lm = last.get(key);
      const sv = lm && (!ls || lm.at >= ls.at) ? lm : ls;
      status[key] = { state: sv ? 'cached' : 'error', at: sv ? sv.at : null, error: err.message, label: src.label };
      emit();
      if (mem.get(key) === ent) ent.at = Date.now() - src.ttl + 60000;   // 1분 뒤 다시 시도
      if (sv) return { data: sv.data, at: sv.at, cached: true, error: err.message };
      throw err;
    });
    mem.set(key, ent);
    return ent.p;
  }
  /** 저장본을 바로 꺼낸다 (첫 화면용). 없으면 null */
  function peek(key) { const lm = last.get(key), sv = lm || saved(key); return sv ? { data: sv.data, at: sv.at, cached: true, peek: true } : null; }
  /** 수동 새로고침 회차를 하나 올린다 */
  function newRound() { gen++; }

  MT.api = { get, peek, newRound, status, resolve, onStatus: f => listeners.add(f), WORKER: W };
})();
