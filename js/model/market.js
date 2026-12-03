/* =========================================================
   model/market.js — '오늘 시장' 탭: 주요 지수 · 금리·환율·원자재 · 오르고 내린 이유 (DOM 없음, 순수 함수)
   이 탭은 원본 사이트에 없는 우리 화면이다. 시세는 원본 워커의 Yahoo 경로(/yahoo, /yahoo-chart)로 받는다.
   '이유'는 같은 거래일에 함께 크게 움직인 숫자를 규칙으로 골라 문장으로 만든 것 — 원인을 단정하지 않는다.
   ========================================================= */
(function () {
  const M = MT.model;

  /* ---------- 종목 ---------- */
  const US = [['^GSPC', 'S&P 500'], ['^IXIC', '나스닥'], ['^DJI', '다우존스'], ['^RUT', '러셀 2000']];
  const KR = [['^KS11', '코스피'], ['^KQ11', '코스닥']];
  const FUT = [['ES=F', 'S&P 500 선물'], ['NQ=F', '나스닥100 선물']];
  const MACRO = [['^TNX', '미국 10년물 금리', 'yield'], ['KRW=X', '원/달러 환율', 'krw'], ['DX-Y.NYB', '달러 인덱스', 'idx'], ['^VIX', 'VIX 변동성', 'idx'],
    ['JPY=X', '엔/달러 환율', 'jpy'], ['CL=F', 'WTI 원유', 'usd'], ['GC=F', '금', 'usd'], ['BTC-USD', '비트코인', 'usd0']];
  const SECT = [['XLK', '기술'], ['XLC', '커뮤니케이션'], ['XLY', '임의소비재'], ['XLF', '금융'], ['XLI', '산업재'], ['XLV', '헬스케어'],
    ['XLE', '에너지'], ['XLB', '소재'], ['XLP', '필수소비재'], ['XLU', '유틸리티'], ['XLRE', '부동산']];
  const GROWTH = ['XLK', 'XLC', 'XLY'], OLD = ['XLF', 'XLI', 'XLE', 'XLV'];   // 나스닥 쪽 비중이 큰 업종 / 다우 쪽 비중이 큰 업종
  const SPARK = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^KS11', '^KQ11'];

  M.MK = {
    board: 'yq/' + US.concat(KR).map(x => x[0]).concat(MACRO.map(x => x[0])).join(','),            // 14개 (워커 한도 15)
    sect: 'yq/' + SECT.map(x => x[0]).concat(['^SOX'], FUT.map(x => x[0])).join(','),            // 14개 — 업종 · 반도체 · 선물
    spark: SPARK.map(t => `chart/${t}/1mo`),
  };

  /* ---------- 장 상태 ---------- */
  function tzNow(tz, now = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(now).map(x => [x.type, x.value]));
    return { ymd: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute, wk: !['Sat', 'Sun'].includes(p.weekday) };
  }
  /** 정규장 시간 안이고 시세 날짜가 오늘이면 '장중' — 공휴일은 시세 날짜가 오늘이 아니라서 자연히 '마감'으로 나온다 */
  function session(market, date, now) {
    const z = market === 'us' ? tzNow('America/New_York', now) : tzNow('Asia/Seoul', now);
    const [o, c] = market === 'us' ? [570, 960] : [540, 930];
    const live = z.wk && z.min >= o && z.min < c && date === z.ymd;
    return { live, date, label: !date ? '' : live ? '장중' : `${fMD(date)}(${DOW[pd(date).getDay()]}) 마감` };
  }
  M.mkSession = session;

  /* ---------- 시세 한 개 ---------- */
  function quote(Q, t, name, kind) {
    const q = Q && Q[t];
    if (!q || !isNum(q.price)) return { t, name, kind, fail: true };
    const pct = isNum(q.pctChange) ? q.pctChange : null;
    const prev = isNum(pct) ? q.price / (1 + pct / 100) : null;
    const pt = isNum(prev) ? q.price - prev : null;
    return { t, name, kind, v: q.price, pct, pt, bp: kind === 'yield' && isNum(pt) ? pt * 100 : null, date: q.date || null };
  }
  const sparkOf = (src, t) => { const c = src[`chart/${t}/1mo`]; return c && Array.isArray(c.closes) ? c.closes.filter(isNum) : null; };
  /** 포인트 등락: 차트의 전일 종가가 등락률과 맞으면 그 값으로 정확히, 아니면 등락률에서 역산(반올림 오차가 있어 정수로만 보여 줌) */
  function exactPt(src, x) {
    const c = src[`chart/${x.t}/1mo`];
    if (!c || !Array.isArray(c.closes) || !isNum(x.pct)) return;
    const n = c.closes.length, ds = c.dates || [];
    if (n < 2 || ds[n - 1] !== x.date || !isNum(c.closes[n - 2])) return;
    const prev = c.closes[n - 2];
    if (Math.abs((x.v / prev - 1) * 100 - x.pct) < 0.02) { x.pt = x.v - prev; x.ptExact = true; }
  }
  const addD = (d, k) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
  /** 미국 장을 가리키는 말: 장중이면 '지금', KST 기준 어젯밤이면 '간밤', 아니면 '지난 금요일(12/4)' */
  function usWhen(usS, now) {
    if (usS.live) return '지금';
    if (!usS.date) return '최근';
    const today = tzNow('Asia/Seoul', now).ymd;
    return today && addD(usS.date, 1) >= today ? '간밤' : `지난 ${DOW[pd(usS.date).getDay()]}요일(${fMD(usS.date)})`;
  }
  M.mkUsWhen = usWhen;

  /** 지수 보드 */
  M.mkBoard = function (src, now) {
    const Q = Object.assign({}, (src[M.MK.sect] || {}).quotes, (src[M.MK.board] || {}).quotes);
    const mk = (arr) => arr.map(([t, n, k]) => { const x = Object.assign(quote(Q, t, n, k), { spark: sparkOf(src, t) }); if (!x.fail) exactPt(src, x); return x; });
    const us = mk(US), kr = mk(KR), fut = src[M.MK.sect] ? mk(FUT) : [], macro = mk(MACRO);
    const usDate = mode(us.map(x => x.date)), krDate = mode(kr.map(x => x.date));
    const usS = session('us', usDate, now), krS = session('kr', krDate, now);
    return { us, kr, fut, macro, usS, krS, when: usWhen(usS, now), asOf: usDate, fetchedAt: (src[M.MK.board] || {}).fetchedAt || null,
      partial: us.concat(kr, fut, macro).some(x => x.fail) };
  };
  M.mkBoard.needs = [M.MK.board];
  function mode(a) { const c = {}; a.filter(Boolean).forEach(d => c[d] = (c[d] || 0) + 1); return Object.keys(c).sort((x, y) => c[y] - c[x] || y.localeCompare(x))[0] || null; }

  /* ---------- 요약 한 줄 ---------- */
  const pctTxt = v => signed(v, 2);
  /** 받침 유무로 조사 고르기 — 끝 글자가 한글이 아니면(숫자 등) 이름표에서 */
  const BAT = { 'S&P 500': true, '러셀 2000': true };
  const hasBat = w => { if (w in BAT) return BAT[w]; const c = w.trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 !== 0 : true; };
  const jo = (w, a, b) => hasBat(w) ? a : b;        // jo(이름, '이', '가')
  const josa = n => n + jo(n, '이', '가');
  M.mkJo = jo;
  M.mkSummary = function (b) {
    const ok = b.us.filter(x => isNum(x.pct)), bits = [];
    if (ok.length) {
      const up = ok.filter(x => x.pct > 0).length, dn = ok.filter(x => x.pct < 0).length;
      const when = b.usS.live ? '미국 증시는 지금' : `${b.when} 미국 증시는`;
      const verb = b.usS.live ? ['오르는 중이에요', '내리는 중이에요', '엇갈리고 있어요'] : ['모두 올랐어요', '모두 내렸어요', '엇갈렸어요'];
      const hi = ok.reduce((a, x) => x.pct > a.pct ? x : a), lo = ok.reduce((a, x) => x.pct < a.pct ? x : a);
      if (up === ok.length) bits.push(`${when} <b>${verb[0]}</b>. ${josa(hi.name)} ${pctTxt(hi.pct)}로 가장 많이 ${b.usS.live ? '올라 있어요' : '올랐어요'}.`);
      else if (dn === ok.length) bits.push(`${when} <b>${verb[1]}</b>. ${josa(lo.name)} ${pctTxt(lo.pct)}로 가장 많이 ${b.usS.live ? '내려 있어요' : '내렸어요'}.`);
      else bits.push(`${when} <b>${verb[2]}</b>. ${hi.name} ${pctTxt(hi.pct)}, ${lo.name} ${pctTxt(lo.pct)}.`);
    }
    const ks = b.kr[0];
    if (ks && isNum(ks.pct)) bits.push(`코스피는 ${b.krS.live ? '지금' : b.krS.date ? fMD(b.krS.date) + '에' : ''} ${pctTxt(ks.pct)}${b.krS.live ? '예요' : '로 마감했어요'}.`);
    return bits.join(' ');
  };

  /* ---------- 오르고 내린 이유 ----------
     같은 미국 거래일 숫자만 쓴다 (선물·유가·달러는 지금 아시아 시간 값이라 간밤 움직임의 이유로 쓰지 않음) */
  M.mkWhy = function (src, now) {
    const b = M.mkBoard(src, now), S = (src[M.MK.sect] || {}).quotes || {};
    const day = b.usS.date;
    const same = x => x && !x.fail && isNum(x.pct) && (!day || x.date === day);
    const by = Object.fromEntries(b.us.concat(b.kr, b.macro).map(x => [x.t, x]));
    const sect = SECT.map(([t, n]) => quote(S, t, n)).filter(same).sort((a, c) => c.pct - a.pct);
    const sbt = Object.fromEntries(sect.map(x => [x.t, x]));
    const sox = quote(S, '^SOX', '필라델피아 반도체');
    const sp = by['^GSPC'], nq = by['^IXIC'], dj = by['^DJI'], ru = by['^RUT'];
    const lines = [];   // { k: 분류, t: 문장(HTML), w: 무게 — 클수록 위로 }
    const s = (x, d = 2) => `${x.name} ${signed(x.pct, d)}`;
    const list = (arr) => arr.map(x => `${x.name}(${signed(x.pct, 2)})`).join('·');
    const lastNm = arr => arr[arr.length - 1].name;

    // 1) 기술주 쪽과 전통 업종 쪽이 갈렸나 (나스닥 − 다우)
    if (same(nq) && same(dj) && Math.abs(nq.pct - dj.pct) >= 0.4) {
      const weakNq = nq.pct < dj.pct, gap = Math.abs(nq.pct - dj.pct);
      const g = GROWTH.map(t => sbt[t]).filter(x => x && Math.abs(x.pct) >= 0.2 && (weakNq ? x.pct < 0 : x.pct > 0));
      const o = OLD.map(t => sbt[t]).filter(x => x && Math.abs(x.pct) >= 0.2 && (weakNq ? x.pct > 0 : x.pct < 0));
      lines.push({ k: '업종', w: gap * 2, t: `나스닥이 다우보다 <b>${nf(gap, 2)}%p ${weakNq ? '약했어요' : '강했어요'}</b>. 나스닥은 기술·플랫폼 기업 비중이 크고, 다우는 금융·산업재 같은 전통 업종 비중이 커서 두 쪽이 다르게 움직인 날이에요.`
        + (g.length || o.length ? ` ${g.length ? `${list(g)}${jo(lastNm(g), '이', '가')} ${weakNq ? '약했고' : '강했고'}` : ''}${g.length && o.length ? ', ' : ''}${o.length ? `${list(o)}${jo(lastNm(o), '은', '는')} ${weakNq ? '올랐어요' : '내렸어요'}` : (g.length ? '어요' : '')}.`.replace('했고어요', '했어요') : '') });
    }
    // 2) 반도체
    if (same(sox) && same(sp) && Math.abs(sox.pct) >= 1.5 && Math.abs(sox.pct) - Math.abs(sp.pct) >= 1) {
      lines.push({ k: '반도체', w: Math.abs(sox.pct), t: `반도체 지수(SOX)가 <b>${signed(sox.pct, 2)}</b>로 S&P 500(${signed(sp.pct, 2)})보다 크게 움직였어요. 반도체는 나스닥과 코스피 모두에서 비중이 큰 업종이에요.` });
    }
    // 3) 중소형주
    if (same(ru) && same(sp) && Math.abs(ru.pct - sp.pct) >= 0.7) {
      const up = ru.pct > sp.pct;
      lines.push({ k: '중소형주', w: Math.abs(ru.pct - sp.pct), t: `중소형주(러셀 2000 ${signed(ru.pct, 2)})가 대형주(S&P 500 ${signed(sp.pct, 2)})보다 <b>${up ? '강했어요' : '약했어요'}</b>. 중소형주는 빌린 돈 비중이 커서 금리와 경기 전망에 더 예민한 편이에요.` });
    }
    // 4) 금리
    const y = by['^TNX'];
    if (same(y) && isNum(y.bp)) {
      if (Math.abs(y.bp) >= 5) {
        const head = `미국 10년물 금리가 <b>${signed(y.bp, 1, 'bp')}</b> ${y.bp > 0 ? '올랐어요' : '내렸어요'}(${nf(y.v, 2)}%).`;
        const usual = `보통 금리가 ${y.bp > 0 ? '오르면 성장주 값이 눌리기' : '내리면 성장주 값이 오르기'} 쉬워요(먼 미래 이익을 지금 값으로 바꿀 때 ${y.bp > 0 ? '더' : '덜'} 깎이므로)`;
        const fit = same(nq) && Math.sign(nq.pct) === -Math.sign(y.bp) && Math.abs(nq.pct) >= 0.3;
        const against = same(nq) && Math.sign(nq.pct) === Math.sign(y.bp) && Math.abs(nq.pct) >= 0.3;
        lines.push({ k: '금리', w: Math.abs(y.bp) / 4, t: `${head} ${usual}${fit ? `. 이날 나스닥(${signed(nq.pct, 2)})도 그 방향이었어요.` : against ? `. 그런데 이날 나스닥은 오히려 ${signed(nq.pct, 2)} ${nq.pct > 0 ? '올랐어요' : '내렸어요'}.` : '.'}` });
      }
      else lines.push({ k: '금리', w: 0, t: `미국 10년물 금리는 ${signed(y.bp, 1, 'bp')}로 큰 변화가 없었어요(${nf(y.v, 2)}%).` });
    }
    // 5) 변동성
    const vx = by['^VIX'];
    if (same(vx) && Math.abs(vx.pct) >= 8) lines.push({ k: '심리', w: Math.abs(vx.pct) / 4, t: `VIX가 <b>${signed(vx.pct, 1)}</b> ${vx.pct > 0 ? '뛰어' : '내려'} ${nf(vx.v, 2)}가 됐어요. 옵션 시장이 앞으로의 흔들림을 ${vx.pct > 0 ? '더 크게' : '덜'} 보고 있다는 뜻이에요.` });
    // 6) 가장 강한·약한 업종
    if (sect.length >= 4) {
      const top = sect.slice(0, 2), bot = sect.slice(-2).reverse();
      lines.push({ k: '업종', w: 0.5, t: `가장 강한 업종은 ${list(top)}, 가장 약한 업종은 ${list(bot)}${jo(lastNm(bot), '이었어요', '였어요')}.` });
      const upN = sect.filter(x => x.pct > 0).length;
      if (sect.length === SECT.length && (upN >= 9 || upN <= 2)) lines.push({ k: '폭', w: 1, t: `11개 업종 중 <b>${upN}개가 올랐어요</b>. ${upN >= 9 ? '특정 업종이 아니라 시장 전반이 함께 오른 날이에요.' : '특정 업종이 아니라 시장 전반이 함께 내린 날이에요.'}` });
    }
    // 7) 한국: 간밤 미국 대비 · 환율 (환율은 한국 장과 같은 날짜 값)
    const ks = by['^KS11'], fx = by['KRW=X'], kr = [];
    if (ks && isNum(ks.pct)) {
      const ref = same(sox) ? sox : same(nq) ? nq : null;
      // 코스피 거래일이 미국 거래일보다 뒤일 때만 비교 (미국 장이 코스피보다 먼저 끝났을 때)
      if (ref && day && ks.date > day) { const sameDir = Math.sign(ks.pct) === Math.sign(ref.pct);
        kr.push({ k: '한국', w: 1, t: `코스피는 ${b.krS.live ? '지금 ' : ''}<b>${signed(ks.pct, 2)}</b>${b.krS.live ? '예요' : '로 마감했어요'}. ${b.when === '간밤' ? '간밤' : '직전'} 미국 ${ref === sox ? '반도체 지수' : '나스닥'}(${signed(ref.pct, 2)})와 ${sameDir ? '같은 방향이에요' : '반대로 움직였어요. 미국 장 말고 국내 쪽 소식도 함께 확인해 보세요'}.` }); }
      if (fx && isNum(fx.pct) && fx.date === ks.date && Math.abs(fx.pct) >= 0.3)
        kr.push({ k: '환율', w: 0.8, t: `원/달러 환율이 <b>${signed(fx.pct, 2)}</b>(${nf(fx.v, 1)}원) ${fx.pct < 0 ? '내려 원화가 강해졌어요. 원화 강세와 외국인 순매수는 함께 나타나는 일이 많아요.' : '올라 원화가 약해졌어요. 원화 약세와 외국인 순매도는 함께 나타나는 일이 많아요.'}` });
    }
    lines.sort((a, c) => c.w - a.w);
    return { day, when: b.when, lines, kr, sect, sox: same(sox) ? sox : null, usS: b.usS, krS: b.krS, partial: !sect.length };
  };
  M.mkWhy.needs = [M.MK.board, M.MK.sect];

  /* ---------- 이유가 될 만한 소식: 최근 발표된 지표 + 원본 서버 AI 핵심 뉴스 ---------- */
  M.mkNews = function (src) {
    const rel = [];
    const Q = (src[M.MK.board] || {}).quotes || {};
    const day = mode(US.map(([t]) => Q[t] && Q[t].date)) || (MT.fresh ? MT.fresh.todayKST() : null);
    if (src.calendar && M.eventCal && day) {
      try {   // 설명하려는 미국 거래일과 그다음 날(장 마감 뒤·다음 날 아침 발표) 중 결과가 나온 것만
        const c = M.eventCal(src);
        [day, addD(day, 1)].forEach(d => (c.byDate[d] || []).filter(e => e.result).forEach(e => rel.push({ date: d, t: e.name, result: e.result, after: d > day })));
      } catch (e) {}
    }
    const dg = src.newsDigest && M.newsDigest ? M.newsDigest(src) : { items: [] };
    return { rel, news: dg.items.slice(0, 5).map(({ keys, ...x }) => x), at: dg.at, partial: !src.newsDigest || !src.calendar };
  };
  M.mkNews.needs = ['newsDigest', 'calendar', 'econResults', M.MK.board];
})();
