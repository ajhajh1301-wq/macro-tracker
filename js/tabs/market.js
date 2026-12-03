/* =========================================================
   tabs/market.js — '오늘 시장' (맨 앞 탭): 주요 지수 한눈에 → 금리·환율·원자재 → 오르고 내린 이유 → 이유가 될 만한 소식
   ========================================================= */
(function () {
  const M = MT.model;
  const fmtV = x => !isNum(x.v) ? '—' : x.kind === 'yield' ? nf(x.v, 2) + '%' : x.kind === 'krw' ? nf(x.v, 1) + '원' : x.kind === 'jpy' ? nf(x.v, 2) + '엔'
    : x.kind === 'usd' ? '$' + nf(x.v, 2) : x.kind === 'usd0' ? '$' + nf(x.v, 0) : nf(x.v, 2);
  const chg = x => x.kind === 'yield' ? (isNum(x.bp) ? delta(x.bp, 1, 'bp') : '') : `${isNum(x.pt) && x.kind !== 'krw' && x.kind !== 'jpy' ? `<span class="small muted" style="margin-right:6px">${signed(x.pt, x.kind === 'usd0' || (!x.ptExact && Math.abs(x.v) >= 1000) ? 0 : 2, '')}</span>` : ''}${delta(x.pct, 2)}`;

  /** 지수 카드 */
  const idxCard = x => `<div class="card tight mk-idx">
      <span class="label">${esc(x.name)}</span>
      ${x.fail ? `<div class="value num muted mt4">—</div><div class="small muted">받지 못했어요</div>`
        : `<div class="value num mt4">${nf(x.v, 2)}</div><div class="mk-chg">${chg(x)}</div>${x.spark && x.spark.length > 2 ? sparkline(x.spark) : ''}`}
    </div>`;

  const sections = [];
  sections.push({
    id: 'mk-board', title: '오늘의 시장', info: 'market', cls: 'mk-hero',
    needs: [M.MK.board], optional: [M.MK.sect].concat(M.MK.spark), freq: 'market',
    build(src) {
      const b = M.mkBoard(src);
      const ses = s => `<span class="badge ${s.live ? 'blue' : 'neu'}"><i aria-hidden="true"></i>${esc(s.label || '—')}</span>`;
      const body = `
        <div class="mk-grp-hd"><span class="strong">미국</span>${ses(b.usS)}</div>
        <div class="grid g2 g4">${b.us.map(idxCard).join('')}</div>
        <div class="mk-grp-hd mt16"><span class="strong">한국</span>${ses(b.krS)}</div>
        <div class="grid g2">${b.kr.map(idxCard).join('')}</div>
        ${b.fut.length ? `<div class="card tight mt12"><div class="row between"><span class="strong small">지금 미국 선물</span><span class="xs muted">${b.fetchedAt ? esc(fTime(b.fetchedAt)) + ' 기준' : ''}</span></div>
          <div class="list mt4">${b.fut.map(x => `<div class="li" style="min-height:44px;padding:8px 0"><div class="main"><div class="ttl" style="font-size:15px">${esc(x.name)}</div></div><div class="end"><div class="strong num">${x.fail ? '—' : nf(x.v, 2)}</div>${x.fail ? '' : delta(x.pct, 2)}</div></div>`).join('')}</div>
          <p class="xs muted mt4">${b.usS.live ? '정규장 중에는 지수와 거의 같이 움직여요.' : '미국 정규장이 닫힌 동안에도 거래돼서, 다음 장의 분위기를 미리 보여 줘요.'}</p></div>` : ''}
        <button class="more" data-act="go" data-target="mk-why">오르고 내린 이유 보기 ${ICON.chev}</button>`;
      return { sum: M.mkSummary(b), body, asOf: b.asOf, partial: b.partial };
    },
  });

  sections.push({
    id: 'mk-macro', title: '금리·환율·원자재', cls: 'mk-sub',
    needs: [M.MK.board], freq: 'market',
    build(src) {
      const b = M.mkBoard(src);
      const body = `<div class="grid g2 g4">${b.macro.map(x => `<div class="card tight mk-mini">
          <div class="row between"><span class="label">${esc(x.name)}</span>${x.date ? `<span class="xs muted">${esc(fMD(x.date))}</span>` : ''}</div>
          <div class="strong num mk-mv">${x.fail ? '—' : esc(fmtV(x))}</div><div>${x.fail ? '<span class="small muted">받지 못했어요</span>' : chg(x)}</div></div>`).join('')}</div>
        <p class="xs muted mt8" style="padding:0 4px">날짜가 다른 건 거래 시간이 달라서예요. 원유·금·환율·비트코인은 지금도 거래되고 있는 값이에요.</p>`;
      return { body, asOf: b.asOf, partial: b.macro.some(x => x.fail) };
    },
  });

  sections.push({
    id: 'mk-why', title: '오르고 내린 이유', info: 'mkwhy', cls: 'mk-sub',
    needs: [M.MK.board, M.MK.sect], freq: 'market',
    build(src) {
      const w = M.mkWhy(src);
      const when = w.day ? `${fMD(w.day)}(${DOW[pd(w.day).getDay()]}) 미국 ${w.usS.live ? '장중' : '장'}` : '미국 장';   // 날짜를 늘 밝혀 '간밤'이 아닐 때도 헷갈리지 않게
      const li = l => `<li><span class="tag">${esc(l.k)}</span><span>${l.t}</span></li>`;
      const max = Math.max(1, ...w.sect.concat(w.sox ? [w.sox] : []).map(x => Math.abs(x.pct)));
      const bar = x => { const pct = Math.abs(x.pct) / max * 50;
        return `<div class="mk-bar"><span class="nm">${esc(x.name)}</span><span class="trk" aria-hidden="true"><span class="mid"></span><span class="fill ${x.pct >= 0 ? 'pos' : 'neg'}" style="${x.pct >= 0 ? 'left:50%' : `left:${50 - pct}%`};width:${pct}%"></span></span><span class="v">${delta(x.pct, 2)}</span></div>`; };
      const body = `<div class="card">
          <div class="label">${esc(when)}에서 눈에 띈 움직임</div>
          ${w.usS.live ? '<p class="xs muted mt4">미국 장이 열려 있는 동안의 값이라 마감 때 달라질 수 있어요.</p>' : ''}
          ${w.lines.length ? `<ul class="mk-why mt8">${w.lines.map(li).join('')}</ul>` : '<div class="empty">크게 튄 움직임이 없었어요</div>'}
          ${w.kr.length ? `<div class="label mt16">${w.krS.live ? '오늘' : esc(fMD(w.krS.date || ''))} 한국 시장</div><ul class="mk-why mt8">${w.kr.map(li).join('')}</ul>` : ''}
        </div>
        ${w.sect.length ? `<div class="card mt12"><div class="row between"><span class="strong">업종별 등락</span><span class="xs muted">미국 업종 ETF · ${esc(when)}</span></div>
          <div class="mt12" role="list">${w.sect.map(x => `<div role="listitem">${bar(x)}</div>`).join('')}</div>
          ${w.sox ? `<div class="divider" style="margin:12px 0"></div>${bar(Object.assign({}, w.sox, { name: '반도체(SOX)' }))}` : ''}</div>` : ''}
        <p class="xs muted mt8" style="padding:0 4px">같은 날 함께 크게 움직인 숫자를 정해 둔 기준으로 골라 정리한 거예요. 원인을 단정하는 건 아니에요.</p>`;
      return { body, asOf: w.day, partial: w.partial };
    },
  });

  sections.push({
    id: 'mk-news', title: '이유가 될 만한 소식', cls: 'mk-sub',
    needs: [], optional: M.mkNews.needs, freq: 'live',
    build(src) {
      const n = M.mkNews(src);
      const link = (u, t) => safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
      const body = `
        ${n.rel.length ? `<div class="card"><div class="strong">최근 발표된 미국 지표</div><div class="list mt4">${n.rel.map(it => `<div class="li" style="min-height:48px;padding:10px 0"><div class="main"><div class="ttl" style="font-size:15px">${esc(it.t)}</div>
            <div class="desc">${esc(fMD(it.date))}(${DOW[pd(it.date).getDay()]})${it.after ? ' · 설명하는 장이 끝난 뒤 발표' : ''} · 실제 ${esc(it.result.actual ?? '—')} · 예상 ${esc(it.result.fc ?? '—')} · 이전 ${esc(it.result.prev ?? '—')}</div></div>
            <div class="end">${it.result.verdict ? badge(it.result.verdict, it.result.lv || 'blue') : ''}</div></div>`).join('')}</div></div>` : ''}
        <div class="card${n.rel.length ? ' mt12' : ''}"><div class="row between"><span class="strong">핵심 뉴스</span><span class="xs muted">${n.at ? esc(fTime(n.at)) + ' 정리' : ''}</span></div>
          ${n.news.length ? n.news.map((x, i) => `<div class="news-it"><span class="rank">${i + 1}</span><div>${x.label ? `<span class="tag">${esc(x.label)}</span>` : ''}<div class="ttl mt4">${link(x.url, x.t)}</div>${x.why ? `<div class="why">${esc(x.why)}</div>` : ''}<div class="meta">${esc(x.src || '')}</div></div></div>`).join('') : '<div class="empty">핵심 뉴스를 받지 못했어요</div>'}
          <p class="xs muted mt8">원본 서버가 AI로 골라 요약한 뉴스예요.</p>
          <button class="more" data-act="sheet" data-key="news">뉴스 전체 보기 ${ICON.chev}</button></div>`;
      return { body, partial: n.partial };
    },
  });

  MT.info.market = { t: '오늘의 시장', b: `<p>미국과 한국의 대표 주가지수를 한곳에 모았어요. 숫자는 Yahoo Finance 시세를 원본 사이트의 데이터 서버를 거쳐 받아요. 몇 분 늦을 수 있어요.</p>
    <div class="mt12"><div class="guide"><b>장중 / 마감</b><span>정규장이 열려 있고 오늘 날짜 시세면 ‘장중’, 아니면 마지막 거래일의 마감 값이에요. 미국 정규장은 한국 시간으로 밤 11시 30분~새벽 6시(서머타임엔 한 시간 빨라요)예요. 미국 조기 폐장일, 수능일처럼 장 시간이 바뀌는 날은 ‘장중’ 표시가 틀릴 수 있어요</span></div>
    <div class="guide"><b>등락</b><span>전 거래일 종가 대비예요. 작은 선은 최근 한 달 흐름이에요</span></div>
    <div class="guide"><b>선물</b><span>미국 장이 닫힌 낮 시간에도 거래돼서, 그날 밤 미국 장이 어떻게 시작할지 가늠할 때 봐요</span></div></div>` };
  MT.info.mkwhy = { t: '오르고 내린 이유 읽는 법', b: `<p>뉴스 해설을 쓰는 대신, 같은 거래일에 함께 크게 움직인 숫자를 정해 둔 기준으로 골라 문장으로 만들어요. 그래서 ‘무엇이 같이 움직였나’를 보여 줄 뿐, 원인을 단정하지는 않아요. 원인에 가까운 소식은 아래 ‘이유가 될 만한 소식’에서 함께 보세요.</p>
    <div class="mt12"><div class="guide"><b>업종</b><span>나스닥과 다우의 등락 차이가 0.4%p 이상이면, 기술·커뮤니케이션·임의소비재와 금융·산업재·에너지·헬스케어 중 어느 쪽이 갈렸는지 보여 줘요</span></div>
    <div class="guide"><b>반도체</b><span>SOX가 ±1.5% 넘게 움직였고, 움직인 크기가 S&P 500보다 1%p 이상 클 때</span></div>
    <div class="guide"><b>중소형주</b><span>러셀 2000과 S&P 500의 차이가 0.7%p 이상일 때</span></div>
    <div class="guide"><b>금리</b><span>미국 10년물 금리가 하루 5bp 이상 움직였을 때 크게 다뤄요</span></div>
    <div class="guide"><b>심리</b><span>VIX가 하루 8% 이상 움직였을 때</span></div>
    <div class="guide"><b>폭</b><span>11개 업종 중 9개 이상이 오르거나, 2개 이하만 올랐을 때</span></div>
    <div class="guide"><b>한국</b><span>코스피 거래일이 미국 장보다 뒤일 때만(미국 장이 먼저 끝났을 때) 직전 미국 반도체 지수(없으면 나스닥)와 방향을 비교해요. 같은 날 원/달러 환율이 0.3% 이상 움직였으면 함께 적어요. 환율은 24시간 거래라 등락 기준 시간이 코스피 정규장과 조금 달라요</span></div></div>
    <p class="mt12 small muted">유가·달러·선물은 지금 아시아 시간 값이라, 간밤 미국 장의 이유로는 쓰지 않아요. 휴장 달력이 없어서, 미국이나 한국이 쉰 다음 날에는 이틀 전 장과 비교될 수 있어요.</p>` };

  MT.tabs.market = { sections, noChips: true };
})();
