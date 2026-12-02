/* =========================================================
   model/extra.js — 이벤트 캘린더 · 뉴스 · 국채 경매 계산 (DOM 없음, 순수 함수)
   원본: index.html 캘린더 7359~7757 · 경매 패널 11671~12017 · 뉴스 패널 11571~12362
   날짜는 모두 KST 기준 'YYYY-MM-DD' (원본 nowKST · todayKSTStr 와 같은 방식)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && isFinite(+v) ? +v : null);
  const YMD = /^\d{4}-\d{2}-\d{2}$/;

  /* ---------- KST 날짜 도우미 ---------- */
  const todayKST = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  const U = ymd => { const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  const addDays = (ymd, n) => new Date(U(ymd) + n * 864e5).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((U(b) - U(a)) / 864e5);
  const dowOf = ymd => new Date(U(ymd)).getUTCDay();
  /** '12월 2일 (수)' */
  const dayLabel = ymd => { const d = new Date(U(ymd)); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${DOW[d.getUTCDay()]})`; };
  /** ISO 시각 → KST 날짜 'YYYY-MM-DD' */
  const kstDate = iso => { const t = Date.parse(iso); return isFinite(t) ? new Date(t + 9 * 36e5).toISOString().slice(0, 10) : null; };
  /** 원본 dday 규칙: 0 → D-DAY, 미래 → D-n, 과거 → D+n (워커 값은 받은 날 기준이라 저장본이면 어긋나므로 다시 계산) */
  const ddayOf = (ymd, today) => { const n = dayDiff(today, ymd); return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`; };
  const REL = { '-1': '어제', 0: '오늘', 1: '내일', 2: '모레' };
  /** 어제·오늘·내일·모레, 그 밖은 D-n / D+n */
  const relDay = (ymd, today) => { const n = dayDiff(today, ymd); return REL[n] || (n > 0 ? `D-${n}` : `D+${-n}`); };
  const fixMinus = s => String(s ?? '').replace(/^-/, MINUS);
  M.xDate = { todayKST, addDays, dayDiff, dowOf, dayLabel, kstDate, relDay, U };

  /* =========================================================
     이벤트 캘린더 — /calendar + econ_results.json
     ========================================================= */
  // 원본 econFmt: % 는 소수 최소 1자리(원래 자릿수 유지), K 는 천 단위 쉼표, 그 밖은 그대로
  function econFmt(v, unit) {
    if (v == null || !isFinite(v)) return '—';
    let s;
    if (unit === '%') s = `${Number(v).toFixed(Math.max(1, (String(v).split('.')[1] || '').length))}%`;
    else if (unit === 'K') s = `${Number(v).toLocaleString('en-US')}K`;
    else s = String(v);
    return fixMinus(s);
  }
  // 원본 ECON_SURPRISE — 상회·하회는 방향이라 색으로 좋고 나쁨을 말하지 않는다(파랑 정보색), 부합은 회색
  const SURPRISE = { above: ['예상 상회', 'blue'], below: ['예상 하회', 'blue'], inline: ['예상 부합', 'neu'] };

  function econResult(r) {
    const p = r && r.metrics && r.metrics[r.primary];
    if (!p) return null;                                   // 원본도 대표 지표가 없으면 아무것도 그리지 않음
    const rev = p.previous_revised != null;
    const sp = SURPRISE[r.surprise];
    const others = Object.entries(r.metrics).filter(([id, m]) => id !== r.primary && m && m.actual != null)
      .map(([, m]) => ({ label: m.label || '', actual: econFmt(m.actual, m.unit), fc: m.forecast != null ? econFmt(m.forecast, m.unit) : null }));
    return {
      label: p.label || '', actual: econFmt(p.actual, p.unit), fc: econFmt(p.forecast, p.unit),
      prev: econFmt(rev ? p.previous_revised : p.previous, p.unit), prevNote: rev ? `수정 전 ${econFmt(p.previous, p.unit)}` : '',
      verdict: sp ? sp[0] : '', lv: sp ? sp[1] : 'neu',
      note: r.interpretation || '', period: r.period || '',
      how: r.verified === 'fred' ? 'FRED 대조 확인' : '출처 기준',
      src: `${r.period ? r.period + ' 기준 · ' : ''}${r.verified === 'fred' ? 'FRED 대조 확인' : '출처 기준'}`,
      url: safeUrl(r.sources && r.sources[0]), others,
    };
  }

  /** 캘린더 전체 모델 — 시트와 홈이 같이 쓴다 */
  M.eventCal = function (src) {
    const C = src.calendar || {}, R = src.econResults || {};
    const res = R.results || {}, pend = R.pending || {};
    const today = todayKST();
    const raw = (Array.isArray(C.events) ? C.events : []).filter(e => e && YMD.test(String(e.date || '')));
    const view = e => {
      const key = `${e.date}|${e.name}`, r = res[key];
      return {
        date: e.date, endDate: YMD.test(String(e.endDate || '')) ? e.endDate : null, name: String(e.name || ''), tag: String(e.tag || ''),
        imp: e.imp || 'low', category: e.category || '', estimated: !!e.estimated,
        dday: ddayOf(e.date, today),
        // 원본: 결과 파일에 없을 때만 워커의 발표값(released.label)을 보여 줌
        val: !r && e.released && e.released.label != null && e.released.label !== '' ? fixMinus(e.released.label) : null,
        result: r ? econResult(r) : null,
        pending: !r && !!pend[key],
      };
    };
    const all = raw.map(view);
    // FOMC 블랙아웃은 기간 이벤트 → 목록 대신 따로 보여 준다
    const bos = all.filter(e => e.category === 'fed_blackout').map(e => ({ from: e.date, until: e.endDate || e.date, name: e.name, estimated: e.estimated }));
    const events = all.filter(e => e.category !== 'fed_blackout');
    const byDate = {};
    events.forEach(e => (byDate[e.date] = byDate[e.date] || []).push(e));
    const cur = bos.find(b => b.from <= today && today <= b.until);
    const nxt = bos.filter(b => b.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];
    const bo = cur || nxt;
    const blackout = bo ? {
      on: !!cur, from: bo.from, until: bo.until, name: bo.name,
      meeting: bo.until, meetingLabel: fKMD(bo.until),        // 원본 이름 'FOMC 블랙아웃 기간 (~12-09 회의)' — 끝나는 날 = 회의일
      days: cur ? dayDiff(today, bo.until) : dayDiff(today, bo.from),
      range: `${fMD(bo.from)} ~ ${fMD(bo.until)} 회의`,
    } : { on: false };
    return {
      today, events, byDate, blackouts: bos, blackout,
      savedAt: C._savedAt || null, fetchedAt: C.fetchedAt || null, resultsAt: R.updated || null,
      asOf: kstDate(C._savedAt) || (YMD.test(String(C.fetchedAt || '')) ? C.fetchedAt : null),
      partial: !src.econResults,
    };
  };
  M.eventCal.needs = ['calendar', 'econResults'];
  M.eventCal.required = ['calendar'];               // 이것만 있어도 그릴 수 있음 (나머지는 optional 로 넘겨도 됨)

  /** 홈 '이번 주 일정' — 어제·오늘·내일·모레 4일 (빈 날은 items:[]). 원본 renderCalWeek 처럼 날짜별로 묶고 원래 순서를 지킨다 */
  M.week = function (src) {
    const c = M.eventCal(src);
    const item = e => {
      const o = { t: e.name, cat: e.tag, imp: e.imp };
      if (e.val != null) o.val = e.val;
      if (e.estimated) o.estimated = true;
      if (e.pending) o.pending = true;
      if (e.result) o.result = e.result;
      return o;
    };
    const days = [-1, 0, 1, 2].map(k => {
      const ymd = addDays(c.today, k);
      return { date: ymd, label: dayLabel(ymd), rel: REL[k], today: k === 0, items: (c.byDate[ymd] || []).map(item) };
    });
    const nd = Object.keys(c.byDate).filter(d => d > addDays(c.today, 2)).sort()[0];
    return {
      days, blackout: c.blackout, asOf: c.asOf, savedAt: c.savedAt,
      count: days.reduce((a, d) => a + d.items.length, 0),
      next: nd ? { date: nd, label: dayLabel(nd), rel: relDay(nd, c.today), items: c.byDate[nd].map(item) } : null,
      partial: c.partial,
    };
  };
  M.week.needs = ['calendar', 'econResults'];      // econResults 가 비어도 일정은 그린다(partial)
  M.week.required = ['calendar'];

  /* =========================================================
     뉴스 — /news + /news-digest
     ========================================================= */
  // 원본 SOURCE_TAB_MAP — Fed·채권은 공식 소스 ID 기준
  const NEWS_TABS = [
    ['all', '전체', null],
    ['fed', 'Fed', ['fed_press', 'bis_speeches']],
    ['treasury', '채권·재정', ['us_treasury', 'bis_press', 'wsj_markets', 'ecb_press']],
    ['macro', '글로벌', ['zerohedge', 'wsj_economy']],
    ['tech', '기술·인프라', ['semianalysis', 'ars_science', 'ars_tech', 'utility_dive', 'fierce_biotech']],
    ['onchain', '온체인', ['blockworks', 'coindesk']],
  ];
  // 원본 CAT (소스 표에 없는 소스의 분류 이름)
  const NEWS_CAT = { fed: 'Fed', treasury: '국채', macro: '거시', hardtech: '기술', crypto: '온체인' };
  // 원본 시간 필터: '24h' · '3d' · 'all'(=7일)
  const NEWS_TIME = [['24h', '24h', 864e5], ['3d', '3일', 3 * 864e5], ['all', '7일', 7 * 864e5]];
  const newsKey = n => String((n && (n.link || n.title)) || '');
  const tabOf = n => { for (const [id, , ids] of NEWS_TABS) if (ids && ids.includes(n.sourceId)) return id; return null; };
  const tabLabel = n => { const t = tabOf(n); return t ? NEWS_TABS.find(x => x[0] === t)[1] : NEWS_CAT[n.cat] || ''; };
  /** 원본 시간 필터 — pubDate 가 없거나 못 읽으면 포함 */
  const inWindow = (n, ms, now = Date.now()) => { if (!n.pubDate) return true; const t = new Date(n.pubDate).getTime(); return !isFinite(t) || now - t <= ms; };
  M.xNewsMeta = { NEWS_TABS, NEWS_TIME, newsKey, tabOf, tabLabel, inWindow };

  /** 필터된 기사 목록 (원본 renderNews 1·2단계) */
  M.newsList = function (src, tab = 'all', time = '24h') {
    const items = Array.isArray(src.news && src.news.items) ? src.news.items.filter(Boolean) : [];
    const t = NEWS_TABS.find(x => x[0] === tab);
    let L = t && t[2] ? items.filter(n => t[2].includes(n.sourceId)) : items;
    const ms = (NEWS_TIME.find(x => x[0] === time) || NEWS_TIME[2])[2];
    const now = Date.now();
    L = L.filter(n => inWindow(n, ms, now));
    return L.map(n => ({
      key: newsKey(n), t: n.titleKo || n.title || '', orig: n.titleKo && n.title && n.titleKo !== n.title ? n.title : '',
      sum: n.summaryKo || n.summary || '', src: n.sourceName || '', pub: n.pubDate || null,
      ago: n.pubDate && isFinite(new Date(n.pubDate).getTime()) ? ago(n.pubDate) : '—',
      url: safeUrl(n.link), label: tabLabel(n),
    }));
  };
  M.newsList.needs = ['news'];

  /** 원본 renderNewsDigest 의 항목 */
  M.newsDigest = function (src) {
    const G = src.newsDigest || {};
    const items = (Array.isArray(G.items) ? G.items : []).filter(Boolean).map((it, i) => ({
      rank: it.rank != null ? it.rank : i + 1, t: it.title || it.headline || '', why: it.summary || it.why || '',
      label: it.category_name || '', src: it.source || '', url: safeUrl(it.link),
      keys: [it.link].concat(Array.isArray(it.keys) ? it.keys : []).filter(Boolean),
    }));
    return { items, at: G.generatedAt || null };
  };
  M.newsDigest.needs = ['newsDigest'];

  /** 홈 '핵심 뉴스' 카드 */
  M.newsTop = function (src) {
    const N = src.news || {};
    const items = Array.isArray(N.items) ? N.items.filter(Boolean) : [];
    const dg = M.newsDigest(src);
    const keySet = new Set(dg.items.flatMap(x => x.keys));
    const latest = items.filter(n => !keySet.has(n.link)).slice(0, 3).map(n => ({
      t: n.titleKo || n.title || '', src: n.sourceName || '',
      ago: n.pubDate && isFinite(new Date(n.pubDate).getTime()) ? ago(n.pubDate) : '', url: safeUrl(n.link), label: tabLabel(n),
    }));
    const now = Date.now();
    return {
      key: dg.items.map(({ keys, ...x }) => x), latest,
      total: items.filter(n => inWindow(n, 864e5, now)).length,   // 원본 기본 보기(전체 · 24h) 건수
      all: items.length, updatedAt: N.fetchedAt || null, digestAt: dg.at,
      asOf: kstDate(N.fetchedAt), partial: !src.newsDigest,
    };
  };
  M.newsTop.needs = ['news', 'newsDigest'];          // newsDigest 가 비면 key:[]
  M.newsTop.required = ['news'];

  /* =========================================================
     국채 경매 — /auction-results?limit=100 + auctions.json
     ========================================================= */
  const AUC_TYPES = ['Note', 'Bond', 'Bill', 'TIPS', 'FRN'];
  const TYPE_PREFIX = { Bill: 'T-Bill', Note: 'T-Note', Bond: 'T-Bond', TIPS: 'TIPS', FRN: 'FRN' };
  /** '17-Week' → '17주물', '9-Year 11-Month' → '9년 11개월물' */
  function termKo(t) {
    t = String(t || '').trim(); const parts = []; const re = /(\d+)-(Week|Year|Month|Day)/gi; let m;
    while ((m = re.exec(t))) parts.push(m[1] + { week: '주', year: '년', month: '개월', day: '일' }[m[2].toLowerCase()]);
    return parts.length ? parts.join(' ') + '물' : t;
  }
  const aucTitle = (type, term) => `${TYPE_PREFIX[type] || type || ''} ${termKo(term)}`.trim();
  // 원본: BTC 등급 색 strong 초록 · weak 빨강 · 그 밖 주황 / Tail 색 ≤0.5bp 초록 · ≤1.5bp 주황 · 그 이상 빨강
  const BTC_GRADE = { strong: ['강함', 'good'], neutral: ['보통', 'warn'], weak: ['약함', 'bad'] };
  const tailGrade = t => t == null ? null : t <= 0.5 ? ['양호', 'good'] : t <= 1.5 ? ['보통', 'warn'] : ['부진', 'bad'];
  const VERDICT_KO = { strong: '강함', average: '보통', weak: '약함', solid: '양호', sloppy: '부진' };

  function summaryLines(s, isBill) {
    if (!s) return { head: '', points: [], misc: [], none: isBill ? 'Bill 은 요약을 제공하지 않아요' : '요약을 준비하고 있어요' };
    const out = { head: '', points: [], misc: [], none: '' };
    String(s).split('\n').map(x => x.trim()).filter(Boolean).forEach(line => {
      if (line.startsWith('🎯')) {
        const h = line.replace(/^🎯\s*/, '');
        out.head = h.replace(/(총평\s*:\s*)([A-Za-z]+)/, (_, a, w) => a + (VERDICT_KO[w.toLowerCase()] || w));
      } else if (/^[1-4]\./.test(line)) out.points.push(line);
      else out.misc.push(line);
    });
    return out;
  }

  function resultView(r) {
    const a = r._analysis || {}, g = a.grade || {};
    const type = r.security_type || '';
    const btc = num(a.btc) || null;                        // 원본: a.btc 가 0·없음이면 '—'
    const tail = num(a.tail_bps);
    return {
      kind: 'result', type, term: r.security_term || '', title: aucTitle(type, r.security_term), termKo: termKo(r.security_term),
      cusip: r.cusip || '', date: String(r.auction_date).slice(0, 10), settle: r.issue_date ? String(r.issue_date).slice(0, 10) : null,
      maturity: r.maturity_date ? String(r.maturity_date).slice(0, 10) : null,
      amountB: num(r.offering_amt) ? num(r.offering_amt) / 1e9 : null,
      tenderedB: num(r.total_tendered) ? num(r.total_tendered) / 1e9 : null, acceptedB: num(r.total_accepted) ? num(r.total_accepted) / 1e9 : null,
      coupon: num(r.interest_rate), highYield: num(a.high_yield), wi: num(a.wi_rate),
      btc, btcAvg6: num(a.btc_avg6) || null, btcGrade: BTC_GRADE[g.btc] || null,
      tail, tailGrade: tailGrade(tail),
      pd: num(a.pd_pct), di: num(a.di_pct), ind: num(a.in_pct), pdAvg6: num(a.pd_avg6), inAvg6: num(a.in_avg6),
      score: num(a.score_pct),
      summary: summaryLines(r.summary, type === 'Bill'),
      press: safeUrl(r.press_release),
    };
  }
  function schedView(u) {
    const type = u.type || u.securityType || '', term = u.term || u.securityTerm || '';
    return {
      kind: 'upcoming', type, term, title: aucTitle(type, term), termKo: termKo(term), cusip: u.cusip || '',
      date: String(u.auctionDate).slice(0, 10), settle: u.issueDate ? String(u.issueDate).slice(0, 10) : null,
      amountB: num(u.offeringAmt) ? num(u.offeringAmt) / 1e9 : null,   // 원본: 0 이면 '—' (발행액 미발표)
      highRate: num(u.highRate),
    };
  }

  /** 경매 전체 모델 — 날짜별(결과 먼저, 결과 없는 일정 뒤) · 원본 buildAucDateMap / renderAucCards 와 같은 합치기 */
  M.auctionBook = function (src) {
    const R = src.auctionResults || {}, S = src.auctions || {};
    const today = todayKST();
    const results = (Array.isArray(R.results) ? R.results : []).filter(r => r && YMD.test(String(r.auction_date || '').slice(0, 10))).map(resultView);
    const seen = new Set();
    const sched = [...(Array.isArray(S.upcoming) ? S.upcoming : []), ...(Array.isArray(S.auctioned) ? S.auctioned : [])]
      .filter(u => u && YMD.test(String(u.auctionDate || '').slice(0, 10))).map(schedView)
      .filter(u => { const k = u.date + '|' + u.cusip + '|' + u.term; if (seen.has(k)) return false; seen.add(k); return true; });
    const byDate = {};
    results.forEach(r => (byDate[r.date] = byDate[r.date] || []).push(r));
    sched.forEach(u => {
      const L = byDate[u.date] || [];
      if (!L.some(x => x.kind === 'result' && x.cusip && x.cusip === u.cusip)) (byDate[u.date] = L).push(u);
    });
    // 원본 getLatestAuctionCusip: Bill 을 뺀 가장 최근 이표채
    const coupons = results.filter(r => r.type !== 'Bill').sort((a, b) => b.date.localeCompare(a.date) || b.cusip.localeCompare(a.cusip));
    return {
      today, byDate, results, sched, latestCoupon: coupons[0] || null,
      updated: R.updated || null, schedUpdated: S.updated || null,
      asOf: kstDate(S.updated) || kstDate(R.updated),
      partial: !src.auctionResults || !Array.isArray(R.results),
    };
  };
  M.auctionBook.needs = ['auctions', 'auctionResults'];
  M.auctionBook.required = ['auctions'];
  M.auctionBook.TYPES = AUC_TYPES;

  /** 한 경매의 상태 배지 */
  function aucStatus(x, today) {
    if (x.kind === 'result') return x.btcGrade ? [`응찰 ${x.btcGrade[0]}`, x.btcGrade[1]] : ['결과 발표', 'neu'];
    return x.date > today ? ['예정', 'neu'] : ['결과 대기 중', 'neu'];
  }
  M.auctionBook.status = aucStatus;

  /** 홈 '오늘 국채 경매' — 오늘 경매(없으면 다음 경매). 같은 날 여러 건이면 이표채 → 발행액 큰 순으로 대표 1건 */
  M.auctionToday = function (src) {
    const b = M.auctionBook(src), today = b.today;
    const d = Object.keys(b.byDate).filter(x => x >= today).sort()[0];
    if (!d) return null;
    const L = b.byDate[d].slice().sort((p, q) => ((p.type === 'Bill') - (q.type === 'Bill')) || ((q.amountB || 0) - (p.amountB || 0)));
    const x = L[0], [status, lv] = aucStatus(x, today);
    return {
      title: x.title, type: x.type, amount: x.amountB != null ? `$${x.amountB.toFixed(0)}B` : null, amountB: x.amountB,
      settle: x.settle, settleLabel: x.settle ? fKMD(x.settle) : null, status, lv,
      date: d, dateLabel: dayLabel(d), rel: relDay(d, today), isToday: d === today,
      when: d === today ? '오늘 국채 경매' : `다음 국채 경매 · ${relDay(d, today) === '내일' ? '내일' : dayLabel(d)}`,
      more: L.length - 1,
      items: L.map(y => { const [s, l] = aucStatus(y, today); return { title: y.title, type: y.type, amount: y.amountB != null ? `$${y.amountB.toFixed(0)}B` : null, status: s, lv: l }; }),
    };
  };
  M.auctionToday.needs = ['auctions', 'auctionResults'];
  M.auctionToday.required = ['auctions'];
})();
