/* =========================================================
   tabs/global.js — 글로벌 탭 화면
   섹션 계약은 js/app.js 머리말 참고. 계산은 MT.model.gdiv · gcards · sync 에서만 한다.
   ========================================================= */
(function () {
  const sections = [];
  MT.actions = MT.actions || {};
  const SPY = 'gl-liq-dxy.spy';   // 'S&P 500 함께 보기' 켜짐 상태 (원본 window._t3SpyOn 처럼 기간을 바꿔도 유지)

  /** 일별로 계산한 음영 구간(일 index, 끝 포함)을 줄인 차트 좌표로 옮긴다 — 원본처럼 구간 끝 다음 날까지 칠한다 */
  function thinned(labels, arrs, bands, max = 120) {
    const n = labels.length, m = Math.min(n, max);
    const step = n > max ? (n - 1) / (max - 1) : 1;
    const pos = i => Math.min(i / step, m - 1);
    return { labels: thin(labels, max), arrs: arrs.map(a => thin(a, max)), bands: bands.map(b => ({ lv: b.lv, from: pos(b.from), to: pos(b.to + 1) })), sampled: n > max };
  }
  const allNull = a => !a || !a.some(isNum);
  const mdShort = d => (d ? fMD(d) : '');

  /* ---------- 글로벌 유동성과 위험 선호 ---------- */
  sections.push({
    id: 'gl-liq', nav: '유동성·위험 선호', title: '글로벌 유동성과 위험 선호',
    needs: ['t3'], freq: 'daily',
    build(src) {
      const g = MT.model.gdiv(src), c = MT.model.gcards(src);
      MT.vm = MT.vm || {}; MT.vm.gdiv = g; MT.vm.gcards = c;

      const s1 = !g.ok ? '달러 지수 데이터를 받지 못했어요.'
        : g.state === 'div' ? `DXY는 제자리·하락인데 Broad Dollar만 오르는 <b>악성 다이버전스</b>가 <b>${g.run}거래일째</b>예요.`
        : g.state === 'rev' ? `DXY는 제자리·상승인데 Broad Dollar는 내리는 <b>역방향 다이버전스</b>가 <b>${g.run}거래일째</b>예요.`
        : '두 달러 지수 사이에 <b>다이버전스 신호는 없어요</b>.';
      const s2 = !c.nOk ? '' : c.nRisk === 0 ? ` 위험 선호 4대 지표는 <b>모두 안정 쪽</b>이에요.`
        : ` 위험 선호 4대 지표 중 <b>${c.nRisk}개</b>가 경계 쪽이에요.`;

      let dxyCard = `<div class="card"><div class="empty">달러 지수 데이터를 받지 못했어요</div></div>`;
      if (g.ok) {
        CH['gl-liq-dxy'] = () => {
          const r = chartState['gl-liq-dxy'] || '1Y', w = g.win[r];
          if (!w || w.labels.length < 2) return null;
          const on = !!chartState[SPY] && !allNull(w.spy);
          const arrs = [indexed(w.dxy), indexed(w.broad)].concat(on ? [indexed(w.spy)] : []);
          const raw = [w.dxy, w.broad].concat(on ? [w.spy] : []);
          const t = thinned(w.labels, arrs.concat(raw), w.bands);
          const nS = arrs.length;
          const names = ['DXY', 'Broad Dollar', 'S&P 500'];
          const lb = [];
          if (w.nDiv) lb.push({ lv: 'bad', name: '악성: 표면적 달러 안정 속 신흥국 실질 통화 압박 심화' });
          if (w.nRev) lb.push({ lv: 'good', name: '역방향: 신흥국 통화 강세, EM 자본 유입·위험 선호 랠리' });
          const notes = ['음영은 원본 판정(10일 이동평균을 3거래일 전과 비교)을 일별 데이터로 계산했어요.'];
          if (!w.nDiv && !w.nRev) notes.push('이 기간에는 다이버전스 구간이 없어요.');
          if (g.broadLag) notes.push(`Broad Dollar는 ${fKMD(g.broadLag)}까지 발표돼 그 뒤는 직전 값으로 이었어요.`);
          if (on) notes.push('S&P 500도 시작일=100으로 맞췄어요.');
          if (t.sampled) notes.push(SAMPLED);
          return { aria: `DXY와 Broad Dollar${on ? ', S&P 500' : ''}, 시작일 100 기준, ${r}`, labels: t.labels, xFmt: r === '3M' ? fMD : fShort, tipFmt: fD,
            fmt: v => v.toFixed(1), height: 220, series: t.arrs.slice(0, nS).map((d, i) => ({ name: names[i] + ' (지수)', color: SER[i], data: d })),
            extraRows: t.arrs.slice(nS).map((d, i) => ({ name: names[i] + ' 실제 값', data: d, fmt: v => nf(v, 2) })),
            bands: t.bands, legendBands: lb, note: notes.join(' ') };
        };
        const kp = (nm, p, chg) => `<div class="inbox"><div class="label">${nm}</div><div class="strong" style="font-size:18px">${p && isNum(p.value) ? nf(p.value, 2) : '—'}</div>
          <div class="xs muted">${p ? esc(fMD(p.date)) : ''}${isNum(chg) ? ` · 1년 ${signed(chg, 1)}` : ''}</div></div>`;
        dxyCard = `<div class="card"><div class="card-hd"><div><h3>DXY vs Broad Dollar</h3><div class="sub">시작일 = 100 기준 · 음영 = 다이버전스</div></div><div class="r">${badge(g.stateLabel, g.lv)}${infoBtn('gdiv')}</div></div>
          <div class="grid g2">${kp('DXY', g.dxyLast, g.chg1y.dxy)}${kp('Broad Dollar', g.broadLast, g.chg1y.broad)}</div>
          <div class="chips on-card mt12" style="margin-bottom:4px"><button class="chip" data-act="gl-spy" aria-pressed="${chartState[SPY] ? 'true' : 'false'}">S&amp;P 500 함께 보기</button></div>
          ${chartBox('gl-liq-dxy', { periods: g.ranges, def: '1Y' })}</div>`;
      }

      const cardHtml = k => `<div class="card tight"><div class="strong">${esc(k.name)}</div><div class="xs muted">${esc(k.role)}</div>
        <div class="value mt8" style="font-size:22px">${esc(k.vTxt)}</div>${isNum(k.spread) ? delta(k.spread, 2, '%', '') : ''}
        <div class="xs muted">${k.baseTxt ? `${esc(k.baseLabel)} ${esc(k.baseTxt)} 대비` : `${esc(k.baseLabel)} 없음`}</div>
        <div class="mt8">${badge(k.state, k.lv)}</div></div>`;
      const body = `${dxyCard}
        <div class="row between mt20" style="padding:0 4px 10px"><h3 style="font-size:17px">위험 선호 4대 지표</h3>${infoBtn('gcards')}</div>
        <div class="grid g2 g4">${c.cards.map(cardHtml).join('')}</div>`;
      return { sum: s1 + s2, body, asOf: g.asOf || c.asOf, partial: !g.ok || c.cards.some(k => k.sig === 'n') };
    },
  });

  /* ---------- 글로벌 실물 경기와 자본 동조화 ---------- */
  sections.push({
    id: 'gl-sync', nav: '실물·자본 동조화', title: '글로벌 실물 경기와 자본 동조화',
    needs: ['t3'], freq: 'daily',
    build(src) {
      const m = MT.model.sync(src);
      MT.vm = MT.vm || {}; MT.vm.sync = m;
      const f = m.factory, d = m.demand;
      const sum = f.badge === d.badge
        ? (f.badge === '혼조' ? '공급망과 비미국 자본 사이클 모두 방향이 엇갈리는 <b>혼조</b>예요.' : `공급망과 비미국 자본 사이클 모두 <b>${f.badge}</b> 신호예요.`)
        : `글로벌 팩토리는 <b>${f.badge}</b>, 글로벌 수요는 <b>${d.badge}</b> 신호예요.`;

      const kpi = k => `<div class="inbox"><div class="label">${esc(k.name)}${k.date ? ` <span class="xs muted" style="font-weight:500">${esc(mdShort(k.date))}</span>` : ''}</div>
        <div class="strong" style="font-size:18px">${isNum(k.cur) ? nf(k.cur, k.dp) : '—'}</div>${isNum(k.delta) ? delta(k.delta, k.dp, '') : ''}
        <div class="xs muted">${isNum(k.mma3) ? `3일 평균 ${nf(k.mma3, k.dp)} 대비` : '3일 평균 없음'}</div></div>`;
      const eng = (e, key, sub, withInfo) => {
        CH[key] = () => {
          const r = chartState[key] || '3Y', w = e.win[r];
          if (!w || w.labels.length < 2) return null;
          const t = thinned(w.labels, [indexed(w.a), indexed(w.b), w.a, w.b], w.bands);
          const notes = ['음영은 원본 판정(10일 이동평균을 3거래일 전과 비교)을 일별 데이터로 계산했어요. 음영이 없으면 혼조예요.'];
          if (e.bBehind) notes.push(`${e.b.name}는 ${fKMD(e.bBehind)}까지라 그 뒤는 직전 값으로 이었어요.`);
          if (e.bAhead) notes.push(`${e.b.name}의 ${fKMD(e.bAhead)} 값은 ${e.a.name} 날짜에 맞춰 그려 차트에는 아직 없어요.`);
          for (const k of [e.a, e.b]) {
            if (k.fixed === 'append' || k.fixed === 'replace') notes.push(`${k.name}는 서버의 최신 값(${fKMD(k.date)})을 시계열 끝에 반영했어요.`);
            else if (k.fixed === 'series-newer') notes.push(`${k.name} 카드는 원본 카드 값(${fKMD(k.latestDate)})보다 최신인 시계열 끝 값이에요.`);
          }
          if (t.sampled) notes.push(SAMPLED);
          return { aria: `${e.a.name}와 ${e.b.name} 동조화, 시작일 100 기준, ${r}`, labels: t.labels, xFmt: r === '3M' ? fMD : fShort, tipFmt: fD, fmt: v => v.toFixed(1), height: 200,
            series: [{ name: e.a.name + ' (지수)', color: SER[0], data: t.arrs[0] }, { name: e.b.name + ' (지수)', color: SER[1], data: t.arrs[1] }],
            extraRows: [{ name: e.a.name + ' 실제 값', data: t.arrs[2], fmt: v => nf(v, e.a.dp) }, { name: e.b.name + ' 실제 값', data: t.arrs[3], fmt: v => nf(v, e.b.dp) }], bands: t.bands,
            legendBands: [{ lv: 'good', name: '성장 확증 (동반 상승)' }, { lv: 'bad', name: '침체 확증 (동반 하락)' }], note: notes.join(' ') };
        };
        return `<div class="card"><div class="card-hd"><div><h3>${esc(e.name)}</h3><div class="sub">${sub}</div></div><div class="r">${badge(e.badge, e.lv)}${withInfo ? infoBtn('sync') : ''}</div></div>
          <div class="grid g2">${kpi(e.a)}${kpi(e.b)}</div>
          ${e.asOf ? chartBox(key, { periods: e.ranges, def: '3Y' }) : '<div class="empty">차트 데이터를 받지 못했어요</div>'}</div>`;
      };
      const body = `<div class="grid g2 stack-m">
        ${eng(f, 'gl-sync-factory', '아시아 원자재·중간재 사이클 · 실물 실적 3~6개월 선행', true)}
        ${eng(d, 'gl-sync-demand', '비미국 실물·자본 동조화 · 글로벌 유동성 1~3개월 선행', false)}
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !f.asOf || !d.asOf };
    },
  });

  MT.actions['gl-spy'] = el => {
    chartState[SPY] = !chartState[SPY];
    el.setAttribute('aria-pressed', chartState[SPY] ? 'true' : 'false');
    renderChart('gl-liq-dxy');
  };

  MT.info.gdiv = { t: '글로벌 유동성 다이버전스', b: `<p><b>DXY</b>는 유로·엔·파운드 같은 선진국(G10) 통화만 반영한 좁은 달러예요. <b>Broad Dollar</b>는 신흥국 통화까지 넣은 연준의 넓은 달러예요. 둘이 벌어지면 겉으로 보이는 달러와 신흥국이 실제로 느끼는 달러 압박이 다르다는 뜻이에요.</p>
    <div class="guide mt12"><b>판정</b><span>하루짜리 출렁임을 걸러 내려고 10일 이동평균을 3거래일 전과 비교해요. 선은 일별 값 그대로예요.</span></div>
    <div class="guide"><b>악성 (빨강)</b><span>DXY 10일선은 제자리·하락, Broad는 상승. 자본이 미국 국채·달러 현금으로 피하는 국면이에요. 원본은 신흥국 붕괴와 강달러에 의한 기업 이익 훼손으로 미국 증시도 함께 빠질 수 있다고 보고, 비중 축소·달러 현금·단기채 대피로 해석해요.</span></div>
    <div class="guide"><b>역방향 (초록)</b><span>DXY 10일선은 제자리·상승, Broad는 하락. 글로벌 신용 조건이 풀리는 동기화 성장 국면이에요. 원본은 미국·신흥국 동반 상승(신흥국 베타가 더 큼)으로 해석해요.</span></div>
    <div class="guide"><b>S&amp;P 500</b><span>‘S&amp;P 500 함께 보기’를 켜면 음영 구간과 주가 흐름을 직접 대조할 수 있어요.</span></div>
    <p class="mt12 small muted">원본은 세로축 두 개를 썼지만, 축 배율에 따라 상관관계가 꾸며져 보일 수 있어 시작일=100 한 축으로 바꿨어요. Broad Dollar는 연준이 주 단위로 발표해 DXY보다 며칠 늦어요. 위 배지는 가장 최근 거래일의 판정이에요.</p>` };
  MT.info.gcards = { t: '위험 선호 4대 지표', b: `<div class="guide"><b>금/은 비율</b><span>금 1온스로 살 수 있는 은의 온스 수예요. 금은 순수 안전자산, 은은 산업재 성격도 있어 위험 회피 강도를 보여 줘요. 200일 평균보다 높으면 ‘안전자산 도피’, 낮으면 ‘안정’. 80 이상은 역사적 위험 수준(2008·2020)이고, 급등은 주가 하락을 3~6개월 앞서요.</span></div>
    <div class="guide"><b>구리/금 비율</b><span>경기에 민감한 구리와 안전자산 금의 비율이에요. 글로벌 성장 기대와 장기금리 방향을 6~12개월 앞서요. 3일 평균보다 높으면 ‘성장 팽창’(금리 상승 압력), 낮으면 ‘수축 압력’. 값은 비율×1000이에요.</span></div>
    <div class="guide"><b>USD/CNH</b><span>홍콩 역외 위안화 실세 환율로, 신흥국 달러 유동성의 밸브예요. 3일 평균보다 높으면 ‘위안화 약세’(신흥국 달러 부채 부담↑), 낮으면 ‘위안화 강세’. 7.35 이상은 역사적 긴장 임계점이에요.</span></div>
    <div class="guide"><b>SPY/EEM</b><span>미국 주식 대 신흥국 주식의 상대 강도예요. 3일 평균보다 높으면 ‘미국 쏠림’(달러 강세 동반), 낮으면 ‘자본 확산’. 다이버전스 차트의 역방향(초록) 구간과 SPY/EEM 하락 전환이 겹칠 때 신흥국 신호의 신뢰도가 가장 높다고 봐요.</span></div>
    <p class="mt12 small muted">원본은 비교 기준을 ‘3MMA’라고 적지만 실제 계산은 최근 3개 관측값(3거래일) 평균이라 ‘3일 평균’으로 적었어요. 원본처럼 이 평균을 소수 4자리로 반올림해 비교해서, 값이 작은 구리/금은 평균이 0.0015(×1000 = 1.50)처럼 거칠게 잡혀요.</p>` };
  MT.info.sync = { t: '동조화 차트 읽는 법', b: `<p>두 지표를 시작일=100으로 맞춰 겹쳤어요. 두 지표의 10일 이동평균이 3거래일 전보다 <b>함께 오르면 초록(성장 확증)</b>, <b>함께 내리면 빨강(침체 확증)</b>, 엇갈리면 음영 없이 혼조예요. 배지는 가장 최근 거래일 판정이에요.</p>
    <div class="guide mt12"><b>글로벌 팩토리</b><span>실물 실적을 3~6개월 앞서요. AUD/USD는 중국·신흥국의 철광석·구리 수요 체온계, KOSPI는 반도체·디스플레이 같은 IT·중간재 수요를 보여 줘요. 동반 하락은 3~6개월 뒤 S&amp;P 500 기업 이익 하향 경고, 동반 상승은 실적 상향 사이클 예고로 읽어요.</span></div>
    <div class="guide"><b>글로벌 수요</b><span>글로벌 유동성을 1~3개월 앞서요. EUR/USD 상승은 달러 독주가 끝나고 자본이 비미국 자산으로 옮겨 가는 신호, FEZ(유로스톡스 50)는 유럽 대형주 실적이에요. 동반 상승은 신흥국·위험자산 유동성 랠리 예고, 동반 하락은 자본의 미국 회귀로 읽어요.</span></div>
    <p class="mt12 small muted">카드의 차이는 최근 3개 관측값(3거래일) 평균 대비예요. 원본은 이를 ‘3MMA’라고 적어요. 카드 값은 차트와 같은 데이터의 마지막 값이에요.</p>` };

  MT.tabs.global = { sections };
})();
