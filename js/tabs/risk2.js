/* =========================================================
   tabs/risk2.js — 시장 위험 탭 2부 화면
   현금 대피 압력 · 자본 이동 비율 · 섹터 자금 흐름 · 레버리지 심리 (risk.js 섹션 뒤에 붙는다)
   계산은 js/model/risk2.js 에서만 한다.
   ========================================================= */
(function () {
  MT.tabs.risk = MT.tabs.risk || { sections: [] };
  MT.vm = MT.vm || {};
  const add = s => MT.tabs.risk.sections.push(s);
  const lvColor = lv => `var(--${lv === 'neu' ? 'neu' : lv})`;

  /* ---------- 현금 대피 압력 ---------- */
  add({
    id: 'risk-cash', nav: '현금 대피', title: '현금 대피 압력', info: 'cash',
    needs: MT.model.cash.needs, freq: 'daily',
    build(src) {
      const m = MT.model.cash(src);
      MT.vm.cash = m;
      const sc = m.score;
      const sum = m.missing ? `${esc(m.desc)}.`
        : `현금을 들고 있으려는 압력이 <b>10점 중 ${sc.toFixed(1)}점</b>으로 ${m.state === '고압' ? '높아요' : m.state === '중간' ? '중간 수준이에요' : '낮아요'}.`;

      if (m.tipsSeries.length >= 2) {
        CH['risk-cash-tips'] = () => ({ aria: `최근 ${m.tipsSeries.length}거래일 TIPS 10년물 실질금리 추이`, labels: m.tipsSeries.map(d => d.date), xFmt: fMD, tipFmt: fD,
          fmt: v => v.toFixed(2) + '%', axisFmt: v => v.toFixed(1), height: 110, xTicks: 3,
          series: [{ name: 'TIPS 10년 실질금리', color: SER[0], data: m.tipsSeries.map(d => d.v) }] });
      }
      const mmf = m.mmfSeries.slice(-12);
      if (mmf.length >= 2) {
        CH['risk-cash-mmf'] = () => ({ aria: `MMF 총자산 최근 ${mmf.length}주`, labels: mmf.map(d => d.date), xFmt: fMD, tipFmt: d => fD(d) + ' 주간',
          fmt: v => '$' + v.toFixed(3) + 'T', axisFmt: v => v.toFixed(2), height: 110, xTicks: 3,
          series: [{ name: 'MMF 총자산', color: SER[1], data: mmf.map(d => d.v) }] });
      }
      const body = `
        <div class="card">
          <div class="row between wrap" style="gap:12px"><div><div class="label">압력 강도</div>
            <div class="row" style="gap:10px;align-items:baseline;margin-top:4px"><span class="hero-num">${sc == null ? '—' : sc.toFixed(1)}</span><span class="muted strong">/ 10</span></div></div>${badge(m.state, m.lv)}</div>
          <div class="meter mt12" style="height:10px" role="img" aria-label="${sc == null ? '점수 없음' : `10점 중 ${sc.toFixed(1)}점`}"><b style="width:${sc == null ? 0 : sc * 10}%;background:${lvColor(m.lv)}"></b></div>
          <p class="small mt8" style="color:var(--t2)">${esc(m.state)} — ${esc(m.desc)}</p>
          ${m.missing ? '' : `<p class="xs muted mt4">TIPS ${m.tipsScore}점 + MMF ${m.mmfScore}점</p>`}
          <div class="mini2 mt16">
            <div class="inbox"><div class="label">TIPS 10년 실질금리</div>
              <div class="strong" style="font-size:18px">${m.tips == null ? '—' : m.tips.toFixed(2) + '%'}</div>
              <div class="xs muted mt4">${m.tipsDate ? esc(fMD(m.tipsDate)) + ' · ' : ''}${m.tipsDesc ? esc(m.tipsDesc) : missing('TIPS 데이터')}</div>
              <div class="mini-h mt8">최근 ${m.tipsSeries.length}거래일</div>${m.tipsSeries.length >= 2 ? chartBox('risk-cash-tips') : `<p class="xs muted">${missing('추이 데이터')}</p>`}</div>
            <div class="inbox"><div class="label">MMF 총자산 (ICI)</div>
              <div class="row" style="gap:6px;align-items:baseline;flex-wrap:wrap"><span class="strong" style="font-size:18px">${usdT(m.mmfTotal)}</span>${delta(m.mmfChgB, 1, 'B', '주간')}</div>
              <div class="xs muted mt4">${m.mmfAsOf ? esc(fMD(m.mmfAsOf)) + ' 주간 · ' : ''}${m.mmfDesc ? esc(m.mmfDesc) : missing('주간 변화')}</div>
              <div class="mini-h mt8">최근 ${mmf.length}주</div>${mmf.length >= 2 ? chartBox('risk-cash-mmf') : `<p class="xs muted">${missing('추이 데이터')}</p>`}</div>
          </div>
          <p class="xs muted mt8">실질금리가 높고 MMF가 불어날수록 현금을 들고 있으려는 압력이 커져요. 두 지표는 단위가 달라 따로 그렸어요.</p>
        </div>`;
      return { sum, body, asOf: m.asOf, partial: m.missing };
    },
  });

  /* ---------- 자본 이동 비율 ---------- */
  add({
    id: 'risk-ratio', nav: '자본 이동', title: '자본 이동 비율', info: 'ratios',
    needs: [MT.model.ratios.quoteKey], get optional() { return MT.model.ratios.needs.slice(1).concat(MT.model.ratios.optional); }, freq: 'market',
    build(src) {
      const m = MT.model.ratios(src);
      MT.vm.ratios = m;
      const sum = m.missing === m.pairs.length ? '네 비율의 시세를 받지 못했어요.'
        : !m.sides.length ? '네 비율 모두 뚜렷한 쏠림 없이 <b>중립</b>이에요.'
        : `전일 대비 <b>${m.sides.map(esc).join('·')}</b> 쪽으로 돈이 기울었어요.${m.on && m.off ? ` 위험 선호 ${m.on}개 · 회피 ${m.off}개로 엇갈려요.` : ''}`;
      const hv = m.hvm && m.hvm.active ? `<div class="card banner" style="margin-bottom:12px"><span class="em" style="background:var(--${m.hvm.lv}-bg);color:var(--${m.hvm.lv}-t)">${ICON.warn}</span>
        <div style="flex:1;min-width:0"><div class="row" style="gap:8px;flex-wrap:wrap"><span class="strong">고변동성 모드</span>${badge(m.hvm.label, m.hvm.lv)}</div>
        <div class="small muted mt4">${esc(m.hvm.msg)} (VIX Z ${nf(m.hvm.vixZ, 2)} · MOVE Z ${nf(m.hvm.moveZ, 2)})</div></div></div>` : '';
      // 등락 기준일: 두 자산이 같으면 하나만, 다르면 각각
      const basis = p => {
        if (!p.prevA && !p.prevB) return '';
        const t = p.prevA === p.prevB ? `${fMD(p.prevA)} 종가 대비` : `${esc(p.an)} ${p.prevA ? fMD(p.prevA) : '—'} · ${esc(p.bn)} ${p.prevB ? fMD(p.prevB) : '—'} 종가 대비`;
        return `<div class="xs muted">${t}${p.adjusted && p.origChg != null ? ` · 시세 원값 ${signed(p.origChg)}은 기준일이 어긋나 다시 계산했어요` : ''}</div>`;
      };
      const card = p => p.miss
        ? `<div class="card tight"><div class="strong">${esc(p.an)} <span class="muted" style="font-weight:500">/</span> ${esc(p.bn)}</div><div class="small muted">${esc(p.sub)}</div><p class="small mt8">${missing('시세')}</p></div>`
        : `<div class="card tight">
          <div class="row between"><span class="strong">${esc(p.an)} <span class="muted" style="font-weight:500">/</span> ${esc(p.bn)}</span></div>
          <div class="small muted">${esc(p.sub)}</div>
          <div class="value mt8" style="font-size:22px">${p.ratio.toFixed(4)}</div>${p.ratioChg == null ? '<span class="delta flat">—</span>' : delta(p.ratioChg)}
          ${p.spark ? sparkline(p.spark.map(d => d.v)) : ''}
          <div class="row between xs muted mt4"><span>${esc(p.an)} ${signed(p.chgA)}</span><span>${esc(p.bn)} ${signed(p.chgB)}</span></div>
          ${basis(p)}
          <div class="mt8">${badge(p.label, p.lv)}</div></div>`;
      const body = `${hv}<div class="grid g2 g4">${m.pairs.map(card).join('')}</div>
        <p class="xs muted mt8" style="padding:0 4px">큰 숫자 아래 등락은 두 자산의 전일 대비 등락률 차이예요. 작은 선은 최근 한 달 같은 날짜 종가끼리 나눈 비율이고, 마지막 점은 큰 숫자와 같은 시세예요.</p>`;
      return { sum, body, asOf: m.asOf, partial: m.missing > 0 };
    },
  });

  /* ---------- 섹터 자금 흐름 ---------- */
  const SIGN_BAR = (v, maxAbs, oneSign) => oneSign
    ? `<b style="left:0;width:${Math.abs(v) / maxAbs * 100}%;background:${v < 0 ? 'var(--neg)' : 'var(--pos)'};border-radius:0 4px 4px 0"></b>`
    : `<span class="mid"></span><b style="${v < 0 ? `right:50%;width:${Math.abs(v) / maxAbs * 50}%;background:var(--neg);border-radius:4px 0 0 4px` : `left:50%;width:${v / maxAbs * 50}%;background:var(--pos);border-radius:0 4px 4px 0`}"></b>`;
  add({
    id: 'risk-sector', nav: '섹터 자금', title: '섹터 자금 흐름', info: 'sector',
    needs: ['market'], optional: MT.model.sectors.needs.concat(MT.model.sectors.optional), freq: 'market',   // 원본처럼 일부 종목이 빠져도 나머지는 그린다
    build(src) {
      const m = MT.model.sectors(src);
      MT.vm.sectors = m;
      const G = m.groups, D = m.DIV;
      const phases = ['accumulation', 'distribution', 'momentum', 'capitulation'];
      const top = phases.map(k => [k, G[k].length]).sort((a, b) => b[1] - a[1])[0];
      let sum;
      if (!m.n) sum = '섹터 가격 기록을 받지 못해 흐름을 계산하지 못했어요.';
      else {
        sum = m.outflow === m.n ? `${m.n}개 섹터 모두에서 <b>돈이 빠지고</b> 있어요` : m.inflow === m.n ? `${m.n}개 섹터 모두로 <b>돈이 들어오고</b> 있어요`
          : `<b>${m.inflow}곳</b>은 돈이 들어오고 <b>${m.outflow}곳</b>은 빠지고 있어요`;
        sum += top && top[1] ? `. ${top[1] === m.n ? '모두' : `${top[1]}곳은`} ‘${D[top[0]].name}’ 단계예요.` : '.';
      }
      const oneSign = m.sorted.every(x => x.flowChg5 <= 0) || m.sorted.every(x => x.flowChg5 >= 0);
      const nm = t => { const x = m.by[t]; return `${esc(t)} ${esc(x ? x.name : '')}`; };
      const bad = m.list.filter(x => !x.ok);
      const body = `
        <div class="card">
          <div class="grid g4" style="grid-template-columns:repeat(4,1fr)">${phases.map(k => `<div class="inbox" style="text-align:center;padding:12px 6px"><div class="label">${D[k].name}</div><div class="strong" style="font-size:22px;${G[k].length ? '' : 'color:var(--t3)'}">${G[k].length}</div></div>`).join('')}</div>
          ${G.unknown.length ? `<p class="xs muted mt8">판정 불명 ${G.unknown.length}곳(${G.unknown.map(esc).join('·')}) — ${esc(D.unknown.short)}.</p>` : ''}
          <details class="more-d"><summary>단계별 섹터 보기</summary><div class="d-body">${phases.concat(G.unknown.length ? ['unknown'] : []).map(k => `<div class="guide">${badge(D[k].badge, D[k].lv)}<span>${G[k].length ? G[k].map(nm).join(', ') : '해당 없음'}<br><span class="xs muted">${esc(D[k].short)}</span></span></div>`).join('')}</div></details>
          <div class="card-hd mt20" style="margin-bottom:4px"><div><h3 style="font-size:16px">AUM 자금 흐름 · 5일</h3><div class="sub">직전 5일 대비 최근 5일 평균 거래대금 변화 · 섹터를 누르면 자세히</div></div></div>
          <div>${m.sorted.map(x => `<div class="hb tap" role="button" tabindex="0" data-act="sheet" data-key="sector" data-arg="${esc(x.ticker)}" aria-label="${esc(x.ticker)} ${esc(x.name)} 5일 자금 흐름 ${esc(signed(x.flowChg5))}, ${esc(x.divMeta.badge)}">
            <span class="nm">${esc(x.ticker)}<small>${esc(x.name)}</small></span>
            <span class="bar" aria-hidden="true">${SIGN_BAR(x.flowChg5, m.maxAbs, oneSign)}</span>
            <span class="v ${x.flowChg5 < 0 ? 'down' : 'up'}">${signed(x.flowChg5)}</span></div>`).join('')}</div>
          ${bad.filter(x => x.reason === 'missing').length ? `<p class="xs muted mt8">${bad.filter(x => x.reason === 'missing').map(x => esc(x.ticker)).join('·')}는 가격 기록을 받지 못해 계산에서 뺐어요.</p>` : ''}
          ${bad.filter(x => x.reason === 'short').length ? `<p class="xs muted mt8">${bad.filter(x => x.reason === 'short').map(x => esc(x.ticker)).join('·')}는 기록이 42거래일보다 짧아 계산에서 뺐어요.</p>` : ''}
        </div>`;
      return { sum, body, asOf: m.asOf, partial: bad.length > 0 };
    },
  });

  /* 섹터 상세 시트 — 원본 selectSector (모든 섹터) */
  async function sectorModel() {
    const M = MT.model.sectors, keys = M.needs.concat(M.optional || []);
    const r = await Promise.allSettled(keys.map(k => MT.api.get(k)));
    const src = {}; r.forEach((x, i) => { if (x.status === 'fulfilled') src[keys[i]] = x.value.data; });
    const m = M(src);
    if (m.n) MT.vm.sectors = m;   // 받기에 실패한 결과는 저장하지 않는다 (다음에 다시 받기)
    return m;
  }
  const dirTxt = d => d === 'inflow' ? '<span class="up">▲ 유입</span>' : d === 'outflow' ? '<span class="down">▼ 유출</span>' : '<span class="muted">—</span>';
  const pct = v => isNum(v) ? signed(v) : '—';
  MT.sheets.sector = t => (MT.vm.sectors ? sectorSheet(MT.vm.sectors, t) : sectorModel().then(m => sectorSheet(m, t)));
  function sectorSheet(m, t) {
    const x = m.by[t];
    if (!x) return ['섹터', '<div class="empty">알 수 없는 섹터예요</div>'];
    const title = `${x.ticker} · ${x.name}`;
    const head = `<div class="row" style="gap:10px;align-items:baseline;flex-wrap:wrap"><span class="value">${x.price == null ? '—' : '$' + nf(x.price, 2)}</span>${delta(x.pctChange, 2, '%', x.prevDate ? fMD(x.prevDate) + ' 대비' : '전일')}</div>
      <div class="small muted">${esc(x.label)}${x.priceDate ? ' · ' + esc(fKMD(x.priceDate)) + ' 시세' : ''}</div>`;
    if (!x.ok) return [title, `${head}<p class="small muted mt16">${x.reason === 'short' ? '가격 기록이 42거래일보다 짧아' : '가격 기록을 받지 못해'} 자금 흐름을 분석하지 못했어요.</p>`];
    const key = 'risk-sector-' + x.ticker.toLowerCase();
    CH[key] = () => {
      const n = chartState[key] === '3개월' ? x.hist.length : 20;
      const h = x.hist.slice(-n);
      return { aria: `${x.ticker} 종가 ${chartState[key] || '20일'}`, labels: h.map(d => d.date), xFmt: fMD, tipFmt: fD, fmt: v => '$' + v.toFixed(2), height: 140, xTicks: 3,
        series: [{ name: `${x.ticker} 종가`, color: SER[0], data: h.map(d => d.close) }] };
    };
    const dm = x.divMeta, sm = x.statusMeta;
    const html = `${head}
      <div class="inbox mt12 row between"><span class="label">5일 AUM 흐름</span><span class="strong ${x.flowChg5 < 0 ? 'down' : 'up'}">${signed(x.flowChg5)}</span></div>
      <div class="mini-h mt16">종가 추이</div>${chartBox(key, { periods: ['20일', '3개월'], def: '20일' })}
      <h4 class="mt20 strong">① 가격과 자금의 엇갈림</h4>
      <div class="grid g2 mt8"><div class="inbox"><div class="label">5일 가격</div><div class="strong">${pct(x.priceChg5)}</div></div><div class="inbox"><div class="label">5일 AUM 흐름</div><div class="strong">${dirTxt(x.dir5)}</div></div></div>
      <div class="mt12">${badge(dm.badge, dm.lv)}</div><p class="small mt8" style="color:var(--t2)">${esc(dm.desc)}</p>
      <h4 class="mt20 strong">② 단기(5일)·중기(20일) 방향 견주기</h4>
      <div class="grid g2 mt8"><div class="inbox"><div class="label">5일 흐름</div><div class="strong">${dirTxt(x.dir5)}</div></div><div class="inbox"><div class="label">20일 흐름</div><div class="strong">${dirTxt(x.dir20)}</div></div></div>
      <div class="mt12 row" style="gap:6px;flex-wrap:wrap">${badge(sm.label, sm.lv)}${x.aligned == null ? '' : x.aligned ? badge('단기·중기 추세 일치', 'good') : badge('단기·중기 추세 불일치', 'warn')}</div>
      <p class="small mt8" style="color:var(--t2)">${esc(sm.interp)}</p>
      <p class="xs muted mt16">20일 가격 ${pct(x.priceChg20)} · ${esc(fKMD(x.asOf))} 종가 기준 · 자금 흐름은 거래대금(종가×거래량)으로 근사해요.</p>`;
    return [title, html];
  }

  /* ---------- 레버리지 심리 ---------- */
  add({
    id: 'risk-lev', nav: '레버리지', title: '레버리지 심리', info: 'lev',
    needs: ['market'], optional: MT.model.lev.needs, freq: 'market',
    build(src) {
      const m = MT.model.lev(src);
      MT.vm.lev = m;
      const u = m.uvxy;
      const s1 = m.signal ? `<b>${esc(m.signal)}</b>예요` : 'TQQQ·SQQQ 가격이 없어 비율을 못 구했어요';
      const s2 = !u ? '' : u.chgPct == null ? '' : u.chgPct > 100 ? '기관의 하락 대비(헤지) 수요는 <b>폭증</b>했어요'
        : u.chgPct > 50 ? '기관의 하락 대비(헤지) 수요는 <b>급증</b>했어요' : u.chgPct > 20 ? '기관의 하락 대비(헤지) 수요는 <b>늘고</b> 있어요'
        : u.chgPct < -30 ? '기관의 하락 대비(헤지) 수요는 <b>줄었어요</b>' : '기관의 하락 대비(헤지) 수요는 평소와 비슷해요';
      const sum = s2 ? `${s1}. ${s2}.` : `${s1}.`;
      const r = m.range;
      const tq = m.ratio == null ? `<div class="card"><div class="label">TQQQ / SQQQ 비율</div><p class="small mt8">${missing('TQQQ·SQQQ 가격')}</p></div>`
        : `<div class="card"><div class="row between"><span class="label">TQQQ / SQQQ 비율</span>${badge(m.signal, m.lv)}</div>
          <div class="row" style="gap:8px;align-items:baseline;margin-top:6px"><span class="value">${m.ratio.toFixed(3)}</span>${delta(m.chg, 2, '%', '전일')}</div>
          <div class="small muted">나스닥 3배 상승 ETF ÷ 3배 하락 ETF 가격${m.date ? ' · ' + esc(fKMD(m.date)) + (m.prevDate ? ` (전일 ${esc(fMD(m.prevDate))} 대비)` : '') : ''}</div>
          ${r ? `<div class="zone mt16" role="img" aria-label="20거래일 범위의 ${r.pct.toFixed(0)}% 위치"><div class="meter"><b style="width:${r.pct}%;background:var(--blue)"></b></div><div class="zone-pin" style="left:${r.pct}%"></div></div>
          <div class="row between xs muted mt8"><span>20일 최저 ${r.min.toFixed(3)}</span><span>20일 최고 ${r.max.toFixed(3)}</span></div>
          <p class="small mt8" style="color:var(--t2)">현재 ${r.cur.toFixed(3)} — ${r.n < 20 ? r.n + '거래일' : '20일'} 범위의 ${r.pct.toFixed(0)}% 위치</p>` : ''}</div>`;
      const uv = !u ? `<div class="card"><div class="label">UVXY 헤지 수요</div><p class="small mt8">${missing('UVXY 거래량')}</p></div>`
        : `<div class="card"><div class="row between"><span class="label">UVXY 헤지 수요</span>${badge(u.label, u.lv)}</div>
          <div class="row" style="gap:8px;align-items:baseline;margin-top:6px"><span class="value">${esc(u.volTxt)}</span>${delta(u.chgPct, 1, '%', '5일 평균 대비')}</div>
          <div class="small muted">${esc(fKMD(u.date))} 거래량 · ${esc(u.desc)}</div>
          <div class="zone mt16" role="img" aria-label="5일 평균 대비 ${u.x.toFixed(2)}배"><div class="meter"><b style="width:${u.pct}%;background:${lvColor(u.gaugeLv)}"></b></div><div class="zone-pin" style="left:${u.pct}%"></div></div>
          <div class="row between xs muted mt8"><span>0</span><span>1× 평균</span><span>2×</span><span>3×+</span></div>
          <p class="small mt8" style="color:var(--t2)">5일 평균 대비 ${u.x.toFixed(2)}배</p>
          ${u.stale ? `<p class="xs muted mt4">최신 거래일 거래량이 아직 반영되지 않아 ${esc(fKMD(u.date))} 기준이에요.</p>` : ''}</div>`;
      const body = `<div class="grid g2 stack-m">${tq}${uv}</div>
        <details class="more-d"><summary>해석과 한계</summary><div class="d-body">${MT.info.lev.b}</div></details>`;
      return { sum, body, asOf: m.asOf, partial: m.ratio == null || !u };
    },
  });

  /* ---------- 설명 (? 버튼) ---------- */
  MT.info.cash = { t: '현금 대피 압력', b: `<p>물가를 뺀 10년 국채 금리(TIPS 실질금리)와 MMF로 들어온 돈을 각각 점수로 바꿔 더한 0~10점이에요. 현금성 자산이 매력적일수록, 실제로 돈이 MMF로 몰릴수록 점수가 올라가요.</p>
    <div class="guide mt12"><b>TIPS</b><span>2% 이상 7점 · 1% 이상 4점 · 0% 이상 2점 · 마이너스 0점</span></div>
    <div class="guide"><b>MMF</b><span>주간 +$50B 초과 3점 · 플러스 2점 · −$20B 초과 1점 · 그 아래 0점 (ICI 주간 소매+기관 합계)</span></div>
    <div class="guide"><span class="badge bad"><i></i>고압</span><span>7점 이상 — 현금 쪽으로 돈을 끌어당기는 힘이 세요</span></div>
    <div class="guide"><span class="badge warn"><i></i>중간</span><span>4~6점 — 현금 선호가 어느 정도 있어요</span></div>
    <div class="guide"><span class="badge good"><i></i>저압</span><span>3점 이하 — 현금을 쥐고 있을 이유가 약해요</span></div>` };
  MT.info.ratios = { t: '자본 이동 비율', b: `<div class="guide"><b>SPY/TLT</b><span>미국 주식(SPY)을 장기 국채(TLT)로 나눈 값이에요. 오르면 주식 쪽(Risk-On), 내리면 채권 쪽(Risk-Off)으로 돈이 기운 거예요.</span></div>
    <div class="guide"><b>QQQ/DIA</b><span>나스닥100(QQQ)을 다우(DIA)로 나눈 값이에요. 오르면 금리·유동성에 민감한 성장주가, 내리면 전통 대형주 위주의 가치주가 앞서는 중이에요.</span></div>
    <div class="guide"><b>BTC/GOLD</b><span>비트코인을 금으로 나눈 값이에요. 둘 다 달러 밖 자산이지만 비트코인이 훨씬 위험한 쪽이라, 오르면 위험을 감수하는 분위기, 내리면 안전한 쪽을 찾는 분위기예요.</span></div>
    <div class="guide"><b>COPPER/GOLD</b><span>구리를 금으로 나눈 값이에요. 구리는 공장·건설에 쓰여 경기를 타고, 금은 불안할 때 찾는 자산이라 오르면 경기 확장 기대, 내리면 둔화 걱정이 커진 거예요.</span></div>
    <p class="small muted mt8">판정: 두 자산 전일 대비 등락률의 차이가 ±1%(BTC/GOLD는 ±2%)를 넘으면 한쪽으로 기운 것으로 봐요. VIX나 MOVE의 60일 Z-score가 1.5σ를 넘으면 ‘고변동성 모드’ 경고를 띄워요 — 이때는 비율 신호를 덜 믿는 게 좋아요.</p>` };
  MT.info.sector = { t: '섹터 자금 흐름', b: `<p>섹터 ETF 11개마다 최근 5일 평균 거래대금(종가×거래량)을 그 앞 5일 평균과 견줬어요. 실제 운용자산(AUM) 변화 대신 쓰는 어림값이에요. 섹터를 누르면 가격과 돈 흐름이 엇갈리는지 자세히 나와요.</p>
    <div class="guide mt12"><span class="badge good"><i></i>매집</span><span>가격은 내리거나 보합인데 돈이 들어와요</span></div>
    <div class="guide"><span class="badge warn"><i></i>분배</span><span>가격은 오르는데(+1% 초과) 돈이 빠져요</span></div>
    <div class="guide"><span class="badge neu"><i></i>모멘텀</span><span>가격도 오르고 돈도 들어와요</span></div>
    <div class="guide"><span class="badge bad"><i></i>투매</span><span>가격도 내리고(−1% 미만) 돈도 빠져요</span></div>
    <div class="guide"><span class="badge neu"><i></i>불명</span><span>가격이 ±1% 안 보합인데 돈이 빠져요 — 판정표에 없는 경우예요</span></div>
    <p class="small muted mt8">상세 화면에서는 5일 흐름과 20일 흐름의 방향도 견줘요: 둘 다 유입 강한 추세 · 5일만 유입 초기 반전? · 5일만 유출 건강한 조정 · 둘 다 유출 탈출 추세.</p>` };
  MT.info.lev = { t: '레버리지 심리 지표', b: `<p><b>TQQQ/SQQQ</b>는 나스닥100을 3배로 따라가는 상승 ETF와 하락 ETF의 가격 비율이에요. 오르면 상승 쪽(Risk-On), 내리면 하락 쪽(Risk-Off)에 건 돈이 힘을 얻은 거예요. 1.5 초과 강한 상승 베팅 · 1 초과 상승 베팅 · 0.7 초과 하락 베팅 · 그 아래 강한 하락 베팅 우위로 봐요.</p>
    <p class="mt8 small muted">이 카드가 쓰는 건 오늘 비율, 전일 대비 변화, 최근 20일 최저·최고 사이 위치 세 가지예요. 레버리지 ETF 가격은 상품 구조상 시간이 지날수록 기준이 흘러내리므로, 몇 달 전 값과 견주기보다 최근 20일 안에서 어디쯤인지를 보세요.</p>
    <p class="mt12"><b>UVXY</b>는 VIX 단기 선물을 1.5배로 따라가는 ETF라 하락에 대비할 때 많이 찾아요. 그래서 거래량이 직전 5일 평균보다 확 늘면 하락 대비 수요가 커진 걸로 봐요. +100% 초과 강한 공포 · +50% 초과 급증 · +20% 초과 증가 · −30% 미만 안도 신호예요.</p>
    <p class="mt8 small muted">판정은 가격이 아니라 거래량만으로 해요. UVXY 값은 장기적으로 계속 내려가는 상품이라 가격 수준으로는 공포의 크기를 재기 어렵기 때문이에요.</p>` };
})();
