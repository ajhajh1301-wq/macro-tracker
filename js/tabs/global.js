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

  /* ---------- 달러 지수 비교와 위험 심리 ---------- */
  sections.push({
    id: 'gl-liq', nav: '유동성·위험 선호', title: '달러 지수 비교와 위험 심리',
    needs: ['t3'], freq: 'daily',
    build(src) {
      const g = MT.model.gdiv(src), c = MT.model.gcards(src);
      MT.vm = MT.vm || {}; MT.vm.gdiv = g; MT.vm.gcards = c;

      const s1 = !g.ok ? '달러 지수 데이터를 받지 못했어요.'
        : g.state === 'div' ? `주요국 통화로 잰 달러는 잠잠한데 신흥국까지 넣은 달러만 강해지는 중이에요. <b>악성 다이버전스</b> <b>${g.run}거래일째</b>예요.`
        : g.state === 'rev' ? `주요국 통화로 잰 달러는 버티는데 신흥국까지 넣은 달러는 약해지는 중이에요. <b>역방향 다이버전스</b> <b>${g.run}거래일째</b>예요.`
        : '두 달러 지수가 지금은 <b>엇갈리지 않아요</b>.';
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
          if (w.nDiv) lb.push({ lv: 'bad', name: '악성: 신흥국 통화만 약해지는 구간' });
          if (w.nRev) lb.push({ lv: 'good', name: '역방향: 신흥국 통화가 힘을 받는 구간' });
          const notes = ['음영은 원본 판정(10일 이동평균을 3거래일 전과 비교)을 일별 데이터로 계산했어요.'];
          if (!w.nDiv && !w.nRev) notes.push('이 기간에는 다이버전스 구간이 없어요.');
          if (g.broadLag) notes.push(`Broad Dollar는 ${fKMD(g.broadLag)} 뒤로 연준 발표가 아직 없어 마지막 값을 옆으로 이어 그렸어요.`);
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

  /* ---------- 아시아·유럽 경기 동조화 ---------- */
  sections.push({
    id: 'gl-sync', nav: '실물·자본 동조화', title: '아시아·유럽 경기 동조화',
    needs: ['t3'], freq: 'daily',
    build(src) {
      const m = MT.model.sync(src);
      MT.vm = MT.vm || {}; MT.vm.sync = m;
      const f = m.factory, d = m.demand;
      const sum = f.badge === d.badge
        ? (f.badge === '혼조' ? '아시아와 유럽 둘 다 두 지표가 따로 놀아 <b>혼조</b>예요.' : `아시아와 유럽이 나란히 <b>${f.badge}</b> 쪽이에요.`)
        : `아시아 제조는 <b>${f.badge}</b>, 유럽은 <b>${d.badge}</b> 쪽이에요.`;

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
            legendBands: [{ lv: 'good', name: '성장 확증 · 둘 다 오름' }, { lv: 'bad', name: '침체 확증 · 둘 다 내림' }], note: notes.join(' ') };
        };
        return `<div class="card"><div class="card-hd"><div><h3>${esc(e.name)}</h3><div class="sub">${sub}</div></div><div class="r">${badge(e.badge, e.lv)}${withInfo ? infoBtn('sync') : ''}</div></div>
          <div class="grid g2">${kpi(e.a)}${kpi(e.b)}</div>
          ${e.asOf ? chartBox(key, { periods: e.ranges, def: '3Y' }) : '<div class="empty">차트를 그릴 값이 없어요</div>'}</div>`;
      };
      const body = `<div class="grid g2 stack-m">
        ${eng(f, 'gl-sync-factory', 'AUD/USD × KOSPI · 원본은 실적보다 3~6개월 앞선다고 봐요', true)}
        ${eng(d, 'gl-sync-demand', 'EUR/USD × FEZ · 원본은 유동성보다 1~3개월 앞선다고 봐요', false)}
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !f.asOf || !d.asOf };
    },
  });

  MT.actions['gl-spy'] = el => {
    chartState[SPY] = !chartState[SPY];
    el.setAttribute('aria-pressed', chartState[SPY] ? 'true' : 'false');
    renderChart('gl-liq-dxy');
  };

  MT.info.gdiv = { t: 'DXY와 Broad Dollar가 갈릴 때', b: `<p><b>DXY</b>는 유로·엔·파운드 등 선진국 통화 6개로 잰 달러 값이에요. <b>Broad Dollar</b>는 연준이 중국·멕시코 같은 신흥국 통화까지 교역 비중대로 섞어 만든 달러 값이고요. 평소엔 함께 움직여서, 둘이 갈라지면 그 차이는 대개 신흥국 통화에서 나와요.</p>
    <div class="guide mt12"><b>판정</b><span>두 지수의 10일 이동평균을 각각 3거래일 전 값과 견줘 방향을 정해요. 차트의 선은 평균이 아니라 매일의 실제 값이에요.</span></div>
    <div class="guide"><b>악성 (빨강)</b><span>DXY 평균은 그대로거나 내렸는데 Broad 평균은 올랐어요. 선진국 통화만 보면 조용하지만 신흥국 통화는 약해지고 있다는 뜻이에요. 원본 사이트는 이 구간을 신흥국의 달러 부담이 커지고 위험자산 전반이 흔들릴 수 있는 신호로 봐요.</span></div>
    <div class="guide"><b>역방향 (초록)</b><span>DXY 평균은 그대로거나 올랐는데 Broad 평균은 내렸어요. 신흥국 통화가 상대적으로 강해지는 중이라, 원본 사이트는 신흥국으로 돈이 흘러드는 위험 선호 신호로 봐요.</span></div>
    <div class="guide"><b>S&amp;P 500</b><span>버튼을 켜면 S&amp;P 500도 시작일=100으로 겹쳐 그려요. 음영 구간 뒤에 주가가 어떻게 움직였는지 눈으로 비교해 볼 수 있어요.</span></div>
    <p class="mt12 small muted">원본 차트는 세로축이 두 개였어요. 축 눈금을 잡는 방식에 따라 두 선이 붙어 보이기도, 멀어 보이기도 해서 여기선 시작일=100 한 축으로 그렸어요. Broad Dollar는 연준이 일주일에 한 번 몰아서 공개해 DXY보다 며칠 늦게 따라와요. 배지는 마지막 거래일 기준이에요.</p>` };
  MT.info.gcards = { t: '위험 선호 4대 지표', b: `<div class="guide"><b>금/은 비율</b><span>금 값을 은 값으로 나눈 숫자예요. 은은 공업용 수요가 커서 경기가 식으면 금보다 더 약해지는 편이라, 이 비율이 오르면 시장이 몸을 사린다는 뜻으로 읽어요. 200일 평균보다 위면 ‘안전자산 도피’, 아래면 ‘안정’이에요(판정은 원본 서버가 매긴 값 그대로). 2008년과 2020년 급락장 때는 80을 넘었어요.</span></div>
    <div class="guide"><b>구리/금 비율</b><span>경기를 타는 구리를 안전자산인 금으로 나눈 숫자예요. 경기 기대가 커질 때 오르는 경향이 있어 장기 금리와 비슷한 방향으로 가요. 최근 3일 평균보다 높으면 ‘성장 팽창’, 낮으면 ‘수축 압력’이에요. 값이 아주 작아서 1000을 곱해 보여 줘요.</span></div>
    <div class="guide"><b>USD/CNH</b><span>중국 본토 밖(주로 홍콩)에서 거래되는 위안화 환율이에요. 본토 환율보다 당국 개입이 적어 시장 분위기가 먼저 드러나요. 숫자가 오르면 위안화가 약해진 거예요. 최근 3일 평균보다 높으면 ‘위안화 약세’, 낮으면 ‘위안화 강세’예요. 위안화가 약해지면 달러 빚이 있는 신흥국의 부담이 커지는 쪽으로 봐요. 원본은 7.35를 경계선으로 둬요.</span></div>
    <div class="guide"><b>SPY/EEM</b><span>미국 주식 ETF(SPY)를 신흥국 주식 ETF(EEM)로 나눈 숫자예요. 오르면 돈이 미국으로 몰리는 중이고, 내리면 신흥국까지 퍼지는 중이에요. 최근 3일 평균보다 높으면 ‘미국 쏠림’, 낮으면 ‘자본 확산’이에요. 위 차트가 초록(역방향)일 때 이 비율까지 꺾이면 두 신호가 같은 쪽을 가리키는 셈이에요.</span></div>
    <p class="mt12 small muted">원본 화면엔 ‘3MMA’라고 쓰여 있지만 실제로는 최근 3거래일 값의 평균이라 여기선 ‘3일 평균’이라고 불러요. 평균을 소수 넷째 자리까지 반올림한 뒤 비교하는 방식도 원본과 같아서, 값이 작은 구리/금은 평균이 0.0015(화면엔 1.50)처럼 뭉툭하게 잡혀요.</p>` };
  MT.info.sync = { t: '동조화 차트 읽는 법', b: `<p>두 지표를 시작일=100으로 맞춰 한 차트에 그렸어요. 각자 10일 이동평균을 3거래일 전 값과 견줘서 <b>둘 다 올랐으면 초록(성장 확증)</b>, <b>둘 다 내렸으면 빨강(침체 확증)</b>으로 칠하고, 방향이 갈리면 칠하지 않아요(혼조). 배지는 마지막 거래일 판정이에요.</p>
    <div class="guide mt12"><b>아시아 제조</b><span>호주 달러는 철광석·석탄 수출 비중이 커서 중국 경기를 따라가는 편이고, KOSPI는 반도체 같은 수출 제조업 비중이 커요. 둘이 같이 오르면 세계 제조 경기가 살아나는 쪽, 같이 내리면 식는 쪽으로 읽어요. 원본은 이 조합이 기업 실적보다 3~6개월 먼저 움직인다고 봐요.</span></div>
    <div class="guide"><b>유럽 경기·자본</b><span>EUR/USD가 오르면 유로 대비 달러가 약해진 거예요. FEZ는 유로존 대형주 50개(유로스톡스 50)를 담은 ETF예요. 둘이 같이 오르면 돈이 미국 밖으로 퍼지는 쪽, 같이 내리면 다시 미국으로 모이는 쪽으로 읽어요. 원본은 이 조합이 글로벌 유동성보다 1~3개월 앞선다고 봐요.</span></div>
    <p class="mt12 small muted">카드의 차이는 최근 3거래일 평균과 비교한 값이에요(원본 표기는 ‘3MMA’). 카드 숫자와 차트 마지막 점은 같은 데이터에서 나와요.</p>` };

  MT.tabs.global = { sections };
})();
