/* =========================================================
   tabs/risk.js — 시장 위험 탭 1부: 금융 배관(risk-plumb) · 변동성(risk-vol)
   뒤쪽 섹션(현금 대피·자본 이동·섹터·레버리지)은 tabs/risk2.js 가 push 한다.
   계산은 MT.model.plumb · MT.model.vol 에서만 한다.
   ========================================================= */
MT.tabs.risk = MT.tabs.risk || { sections: [] };
(function () {
  MT.vm = MT.vm || {};
  MT.actions = MT.actions || {};
  const pctTxt = v => (v == null ? '?' : v + '%');
  /** 차트 자리에 안내 문구 — renderChart 가 빈 상태를 그린 직후 덮어쓴다 */
  function chartMsg(key, msg) {
    Promise.resolve().then(() => {
      const el = document.querySelector(`.chart[data-chart="${key}"]`);
      if (el) el.innerHTML = `<div class="empty">${esc(msg)}</div>`;
    });
  }
  const rerender = key => { if (typeof renderChart === 'function') renderChart(key); };

  /* =========================================================
     금융 배관
     ========================================================= */
  const PM = MT.model.plumb, SIGS = ['g', 'a', 'r', 'k'];
  const PLUMB_GUIDE = `<div class="guide"><b>개도</b><span>신호가 나쁠수록 밸브를 덜 열어 둬요. ${SIGS.map(k => `${PM.PIPE_LABEL[k]} ${Math.round(PM.OPEN[k] * 100)}`).join(' · ')}%</span></div>
    <div class="guide"><b>하류</b><span>앞에서 한 번 좁아지면 뒤가 아무리 넓어도 그만큼만 흘러가요. 그래서 지금까지 지나온 밸브 중 가장 덜 열린 값을 써요. 데이터가 없는 구간은 앞 구간 값을 그대로 이어 받고 ‘추정’을 붙여요.</span></div>
    <div class="guide"><b>압력</b><span>같은 신호라도 얼마나 심한지를 0~100 숫자로 나눠 본 값이에요. 신호마다 정해 둔 범위(${SIGS.map(k => `${PM.PIPE_LABEL[k]} ${Math.round(PM.ZONE[k][0] * 100)}~${Math.round(PM.ZONE[k][1] * 100)}`).join(' · ')}) 안에서, 그 구간의 가장 나쁜 신호를 낸 지표가 많을수록 높아져요. 하류 양과는 따로 계산해요.</span></div>
    <div class="guide"><b>구간 판정</b><span>구간에 속한 지표 가운데 가장 나쁜 신호가 그 구간의 신호가 돼요. 못 받은 지표는 빼고 정하고, ‘일부 수신 실패’ 표시를 붙여요.</span></div>`;

  // 지표 신호별 개수 배지 (위기·위험·주의·안정·수신 실패)
  const CNT = [['crit', '위기'], ['bad', '위험'], ['warn', '주의'], ['good', '안정'], ['neu', '수신 실패']];
  const cntBadges = inds => CNT.map(([lv, t]) => { const n = inds.filter(x => x.lv === lv).length; return n ? badge(`${t} ${n}`, lv) : ''; }).join('');

  MT.tabs.risk.sections.unshift({
    id: 'risk-plumb', nav: '금융 배관', title: '금융 배관', info: 'plumb',
    needs: ['h41'],
    get optional() { const M = MT.model.plumb; return M.SRC.filter(k => k !== 'h41').concat(M.NYFED.filter(M.known)); },
    freq: 'daily',
    build(src) {
      const m = MT.model.plumb(src);
      MT.vm.plumb = m;
      const missingSrc = MT.model.plumb.needs.filter(k => src[k] == null);
      const sum = m.reach == null ? '금융 배관 지표를 받지 못했어요.'
        : (m.crisis ? '<b>유동성 위기</b> 구간이 있어요. ' : '')
          + (m.bottleneck ? `병목은 <b>‘${esc(m.bottleneck)}’</b> 구간이에요. 실물까지 <b>${m.reach}%</b>만 흘러가요.` : '네 구간 밸브가 모두 열려 있어 실물까지 <b>막힘 없이</b> 흘러가요.')
          + (m.reachEst ? ' (받지 못한 구간이 있어 추정이에요)' : '');
      const expl = m.reach == null ? '' : m.minOpen < 100
        ? `밸브 4개를 지나며 가장 좁은 곳(개도 ${m.minOpen}%)만큼만 실물·자산으로 흘러가요.`
        : '밸브 4개가 모두 활짝 열려 있어요.';
      const stages = m.stages.map((p, i) => `<div class="stage tap" role="button" tabindex="0" data-act="sheet" data-key="plumb" data-arg="${i}" aria-label="${esc(p.nm)} ${esc(p.st)}, 지표 자세히 보기">
          <span class="step" style="background:var(--${p.lv})" aria-hidden="true">${i + 1}</span>
          <div><div class="row" style="gap:8px;flex-wrap:wrap"><span class="nm">${esc(p.nm)}</span>${badge(p.st, p.lv)}${p.partial ? badge('일부 수신 실패', 'neu') : ''}</div>
            <div class="kv"><span>개도 <b>${pctTxt(p.open)}</b></span><span>하류 <b>${pctTxt(p.flow)}${p.est ? ' 추정' : ''}</b></span><span>압력 <b>${p.pr == null ? '?' : p.pr}</b></span></div>
            <div class="meter" aria-hidden="true"><b style="width:${p.open == null ? 0 : p.open}%;background:var(--${p.lv})"></b></div>
            <div class="cnt">${cntBadges(p.inds)}</div></div>
          ${chev()}</div>`).join('');
      const body = `
        <div class="card">
          <div class="row between wrap" style="gap:16px">
            <div><div class="label">실물까지 도달하는 유동성</div>
              <div class="row" style="gap:10px;margin-top:4px;flex-wrap:wrap"><span class="hero-num">${m.reach == null ? '—' : m.reach}${m.reach == null ? '' : '<span style="font-size:24px">%</span>'}</span>${badge(m.state, m.lv)}${m.crisis ? badge('유동성 위기', 'crit') : ''}</div></div>
            <div class="small muted" style="max-width:280px">${esc(expl)}</div>
          </div>
          <div class="flow">${stages}</div>
          <div class="flow-ends"><span>공급 (연준)</span><span>실물·자산 →</span></div>
          ${m.partial ? `<p class="xs muted mt12">받지 못한 지표가 있어요 — 그 지표는 빼고 구간을 판정했어요.${m.nyfedOk ? '' : ' (뉴욕 연준 SOFR·SRF 연결 준비 중)'}</p>` : ''}
          <details class="more-d"><summary>개도·하류·압력이 뭔가요?</summary><div class="d-body">${PLUMB_GUIDE}</div></details>
        </div>`;
      return { sum, body, asOf: m.asOf, partial: m.partial || missingSrc.length > 0 };
    },
  });

  /* ---------- 구간 시트 (지표별 판정·값·설명·계산 근거 + DXY·FSI 차트) ---------- */
  const fsiBars = bars => `<div class="mt12">${bars.map(b => `<div class="row" style="gap:10px;padding:5px 0">
      <span class="xs muted" style="min-width:84px">${esc(b.label)}</span>
      <div class="meter" style="flex:1;height:6px" aria-hidden="true"><b style="width:${b.w}%;background:var(--s1)"></b></div>
      <span class="small strong" style="min-width:62px;text-align:right">${b.v == null ? '—' : signed(b.v, 4, '')}</span>${badge(b.st, b.lv)}</div>`).join('')}
    <p class="xs muted mt4">막대 길이 = |값| ÷ 3.0 (최대 100%)</p></div>`;

  // DXY 2년치를 한 번 받아 50·200일 이동평균을 계산한 뒤 고른 기간만 잘라 그린다 (원본 loadDxyInline)
  const DXY_KEY = 'risk-plumb-dxy', DXY_SRC = 'chart/DX-Y.NYB/2y';
  const DXY_M = { '1M': 1, '3M': 3, '6M': 6, '1Y': 12 };
  let dxy2y = null, dxyErr = null, dxyCur = null;
  const rollMean = (arr, n) => { const out = new Array(arr.length).fill(null); let s = 0; for (let i = 0; i < arr.length; i++) { s += arr[i]; if (i >= n) s -= arr[i - n]; if (i >= n - 1) out[i] = s / n; } return out; };
  function loadDxy() {
    MT.api.get(DXY_SRC).then(r => { dxy2y = r.data; dxyErr = null; rerender(DXY_KEY); })
      .catch(e => { dxyErr = e.message || '불러오지 못했어요'; if (!dxy2y) rerender(DXY_KEY); });
  }
  CH[DXY_KEY] = () => {
    const d = dxy2y;
    if (!d || !Array.isArray(d.dates) || !Array.isArray(d.closes)) { chartMsg(DXY_KEY, dxyErr ? 'DXY 차트를 불러오지 못했어요' : 'DXY 차트를 불러오는 중이에요'); return null; }
    const pairs = d.dates.map((x, i) => [x, d.closes[i]]).filter(p => p[0] && isNum(p[1]));
    if (!pairs.length) return null;
    const allD = pairs.map(p => p[0]), allC = pairs.map(p => p[1]);
    const ma50 = rollMean(allC, 50), ma200 = rollMean(allC, 200);
    const per = chartState[DXY_KEY] || '6M';
    const cut = new Date(allD[allD.length - 1] + 'T00:00:00Z'); cut.setUTCMonth(cut.getUTCMonth() - (DXY_M[per] || 6));
    let from = allD.findIndex(x => x >= cut.toISOString().slice(0, 10)); if (from < 0) from = 0;
    const idx = thin([...Array(allD.length - from).keys()].map(k => k + from), 120);
    const lastOf = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
    const series = [{ name: 'DXY', color: SER[0], data: idx.map(i => allC[i]) }];
    if (lastOf(ma50) != null) series.push({ name: '50일선', color: SER[1], w: 1.5, dash: true, data: idx.map(i => ma50[i]) });
    if (lastOf(ma200) != null) series.push({ name: '200일선', color: SER[2], w: 1.5, dash: true, data: idx.map(i => ma200[i]) });
    const lastC = allC[allC.length - 1];
    const notes = [];
    if (allD.length - from > 120) notes.push(SAMPLED);
    notes.push('이동평균은 2년치 종가로 직접 계산했어요.');
    if (isNum(dxyCur) && Math.abs(lastC - dxyCur) >= 0.01) notes.push(`차트는 따로 받아 마지막 값(${lastC.toFixed(2)})이 위 수치(${dxyCur.toFixed(2)})와 조금 다를 수 있어요.`);
    return { aria: `DXY 추이(50·200일 평균선 포함), 최근 ${per}`, labels: idx.map(i => allD[i]), xFmt: per === '1Y' ? fShort : fMD, tipFmt: fD, fmt: v => v.toFixed(2), height: 170, xTicks: 3, series, note: notes.join(' ') };
  };

  MT.sheets.plumb = arg => {
    const m = MT.vm.plumb, i = +arg, p = m && m.stages[i];
    if (!p) return ['금융 배관', '<div class="empty">아직 데이터를 받지 못했어요</div>'];
    const hasDxy = p.inds.some(x => x.chart === 'dxy');
    if (hasDxy) { dxyCur = (p.inds.find(x => x.chart === 'dxy') || {}).dxyCur; loadDxy(); }
    const rows = p.inds.map(x => `<div class="li" style="align-items:flex-start;padding:16px 0"><div class="main">
        <div class="row between" style="gap:8px;align-items:flex-start"><span class="ttl">${esc(x.n)}</span>${badge(x.st, x.lv)}</div>
        ${x.mot ? `<div class="mt4">${badge(x.mot, x.motLv)}</div>` : ''}
        <div class="strong mt4" style="font-size:15px">${esc(x.v)}</div>
        <div class="small muted mt4">${esc(x.d)}</div>
        ${x.bars ? fsiBars(x.bars) : ''}
        ${x.chart === 'dxy' ? `<div class="mini-h mt12">DXY 종가와 50·200일 평균선</div>${chartBox(DXY_KEY, { periods: ['1M', '3M', '6M', '1Y'], def: '6M' })}` : ''}
        ${x.f && x.f.length ? `<details class="more-d"><summary>계산 근거</summary><div class="d-body small">${x.open == null ? '' : `<div class="muted">지표 개도 ${x.open}%</div>`}${x.f.map(l => `<div class="mt4">${esc(l)}</div>`).join('')}</div></details>` : ''}
      </div></div>`).join('');
    const meta = `개도 ${pctTxt(p.open)} · 하류 ${pctTxt(p.flow)}${p.est ? ' 추정' : ''} · 압력 ${p.pr == null ? '?' : p.pr}`;
    return [p.nm, `
      <div class="row wrap" style="gap:8px">${badge(p.st, p.lv)}<span class="small muted">${esc(meta)}</span>${p.partial ? badge('일부 수신 실패', 'neu') : ''}</div>
      ${i === 0 && m.h41Date ? `<p class="xs muted mt8">연준 H.4.1 ${esc(fD(m.h41Date))} 발표 기준이에요.</p>` : ''}
      <div class="list mt12">${rows}</div>
      <details class="more-d"><summary>개도·하류·압력이 뭔가요?</summary><div class="d-body">${PLUMB_GUIDE}</div></details>`];
  };

  /* =========================================================
     변동성 — VIX · MOVE · Z-score
     ========================================================= */
  const VR = { '1M': '1mo', '3M': '3mo', '6M': '6mo', '1Y': '1y', '2Y': '2y' };
  const VR_TXT = { '1M': '1개월', '3M': '3개월', '6M': '6개월', '1Y': '1년', '2Y': '2년' };
  const VOL_KEYS = { '^VIX': 'risk-vol-vix', '^MOVE': 'risk-vol-move' };
  let volRange = '3M';
  const volData = {};   // volData['6M'] = { '^VIX': data|null, '^MOVE': data|null, done }
  function volSeries(t) {
    if (volRange === '3M') return MT.vm.vol && MT.vm.vol.hist ? MT.vm.vol.hist[t] : null;
    const d = volData[volRange]; return d ? d[t] : null;
  }
  function loadVolRange(r) {
    if (r === '3M') { Object.values(VOL_KEYS).forEach(rerender); return; }
    if (!volData[r]) volData[r] = { done: false };
    Object.values(VOL_KEYS).forEach(rerender);   // 받는 동안 안내 문구
    const ts = Object.keys(VOL_KEYS);
    Promise.allSettled(ts.map(t => MT.api.get(`chart/${t}/${VR[r]}`))).then(rs => {
      const o = { done: true };
      rs.forEach((x, i) => { const d = x.status === 'fulfilled' ? x.value.data : null; o[ts[i]] = d && Array.isArray(d.dates) && Array.isArray(d.closes) && d.closes.length ? d : (volData[r][ts[i]] || null); });
      volData[r] = o;
      if (volRange === r) Object.values(VOL_KEYS).forEach(rerender);
    });
  }
  MT.actions['risk-vol-range'] = el => {
    const r = el.dataset.val; if (!VR[r]) return;
    volRange = r;
    $$('[data-act="risk-vol-range"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === r)));
    const t = document.querySelector('[data-vol-title]'); if (t) t.textContent = `최근 ${VR_TXT[r]} 추이`;
    loadVolRange(r);
  };
  const VT = MT.model.vol.THRESH, VS = MT.model.vol.STATS;
  const volCfg = (t, name, thr, color) => () => {
    const key = VOL_KEYS[t], d = volSeries(t);
    if (!d || !Array.isArray(d.dates) || !Array.isArray(d.closes)) { const st = volRange === '3M' ? { done: true } : volData[volRange]; chartMsg(key, st && st.done ? `${name} 차트를 불러오지 못했어요` : `${name} ${VR_TXT[volRange]} 차트를 불러오는 중이에요`); return null; }
    const pairs = d.dates.map((x, i) => [x, d.closes[i]]).filter(p => p[0] && isNum(p[1]));
    if (!pairs.length) return null;
    const tp = thin(pairs, 120), long = volRange === '1Y' || volRange === '2Y';
    return { aria: `${name} 최근 ${VR_TXT[volRange]} 추이와 안정 기준 ${thr}`, labels: tp.map(p => p[0]), xFmt: long ? fShort : fMD, tipFmt: fD, fmt: v => v.toFixed(2), height: 140, xTicks: 3,
      series: [{ name, color, data: tp.map(p => p[1]) }], refLines: [{ v: thr, name: `안정 기준 ${thr}` }], note: pairs.length > 120 ? SAMPLED : '' };
  };
  CH['risk-vol-vix'] = volCfg('^VIX', 'VIX', VT.VIX.warn, SER[0]);
  CH['risk-vol-move'] = volCfg('^MOVE', 'MOVE', VT.MOVE.warn, SER[1]);

  // 최근 3개월 고점·범위 문장 (숫자는 데이터에서)
  function trendNote(m) {
    const parts = [];
    for (const [t, nm, cur] of [['^VIX', 'VIX', m.vix], ['^MOVE', 'MOVE', m.move]]) {
      const h = m.hist[t]; if (!h || !cur) continue;
      const pr = h.dates.map((d, i) => [d, h.closes[i]]).filter(p => isNum(p[1]));
      if (pr.length < 2) continue;
      const hi = pr.reduce((a, p) => (p[1] > a[1] ? p : a)), lo = pr.reduce((a, p) => (p[1] < a[1] ? p : a));
      parts.push(hi[1] >= cur.v * 1.2 && hi[0] !== pr[pr.length - 1][0]
        ? `${fKMD(hi[0])} ${nm}가 ${hi[1].toFixed(2)}까지 올랐다가 지금은 ${cur.v.toFixed(2)}예요.`
        : `최근 3개월 ${nm}는 ${lo[1].toFixed(2)}~${hi[1].toFixed(2)} 사이에서 움직였어요.`);
    }
    return parts.join(' ');
  }

  MT.tabs.risk.sections.splice(1, 0, {
    id: 'risk-vol', nav: '변동성', title: '변동성', info: 'vol',
    needs: ['quotes/^VIX,^MOVE'], optional: ['chart/^VIX/3mo', 'chart/^MOVE/3mo'], freq: 'market',
    build(src) {
      const m = MT.model.vol(src);
      MT.vm.vol = m;
      const { vix, move, z } = m;
      // 요약
      let sum;
      if (vix && move) {
        sum = vix.state === move.state ? `VIX와 MOVE 모두 <b>${esc(vix.state)} 구간</b>이에요.` : `VIX는 <b>${esc(vix.state)}</b>, MOVE는 <b>${esc(move.state)}</b> 구간이에요.`;
        if (z) {
          const mx = Math.max(Math.abs(z.vix), Math.abs(z.move));
          const low = [['VIX', z.vix], ['MOVE', z.move]].filter(x => x[1] <= -1.5).map(x => x[0]);
          sum += z.hvm ? ` 60일 기준으로는 <b>${esc(z.mode)}</b>예요 (${esc(z.tags.join(', '))}).`
            : low.length ? ` ${low.join('·')}는 60일 평균보다 <b>크게 낮아요</b>.`
            : mx < 0.5 ? ' 60일 평균과도 거의 같아요.' : ' 60일 평균 대비로도 정상 범위예요.';
        }
      } else sum = `${vix ? 'MOVE' : 'VIX'} 시세를 받지 못했어요.`;
      const gauge = (q, label, desc, mn, mx0, labels) => {
        if (!q) return `<div class="card"><div class="row between"><span class="label">${label}</span></div><div class="value mt4">—</div>${missing('시세')}</div>`;
        const mx = Math.max(mx0, Math.ceil(q.v * 1.1));
        return `<div class="card"><div class="row between"><span class="label">${label}</span>${badge(q.state, q.lv)}</div>
          <div class="row" style="gap:8px;align-items:baseline;margin-top:6px"><span class="value">${q.v.toFixed(2)}</span>${delta(q.chgPct, 2, '%', '전일')}</div>
          ${zone(q.v, mn, mx, [q.warn, q.danger], labels)}<p class="small muted mt16">${desc}</p></div>`;
      };
      const zrow = (nm, v, st, lv, fb, first) => `<div class="row between ${first ? 'mt8' : 'mt16'}"><span class="strong">${nm}</span><span class="row" style="gap:6px"><span class="xs muted">${esc(st)}</span><span class="strong">${nf(v, 2)}</span></span></div>${zzone(v, nm)}${fb ? `<p class="xs muted mt4">60일 데이터가 부족해 장기 평균(${VS[nm].mean} ± ${VS[nm].std})으로 계산했어요.</p>` : ''}`;
      const zcard = z
        ? `<div class="card"><div class="row between"><span class="label">Z-score · 60일 기준</span>${badge(z.mode, z.lv)}</div>
            ${zrow('VIX', z.vix, z.vixSt, z.vixLv, z.vixFallback, true)}${zrow('MOVE', z.move, z.moveSt, z.moveLv, z.moveFallback, false)}
            ${z.msg ? `<p class="small mt16">${esc(z.msg)}</p>` : ''}</div>`
        : `<div class="card"><div class="label">Z-score · 60일 기준</div><p class="small muted mt8">VIX와 MOVE 시세가 모두 있어야 계산해요.</p></div>`;
      if (volRange !== '3M') loadVolRange(volRange);   // 새로고침 때 고른 기간 유지
      const note = trendNote(m);
      const body = `
        <div class="grid g3 gauto">
          ${gauge(vix, 'VIX · 주식 변동성', 'S&amp;P 500 옵션 값에 담긴, 앞으로 30일 동안 주가가 얼마나 출렁일지에 대한 시장의 예상이에요.', 0, 40, [`안정 <${VT.VIX.warn}`, '경계', `위기 ${VT.VIX.danger}+`])}
          ${gauge(move, 'MOVE · 채권 변동성', '미 국채 옵션 값으로 본, 앞으로 국채 금리가 얼마나 출렁일지에 대한 시장의 예상이에요.', 50, 190, [`안정 <${VT.MOVE.warn}`, '경계', `위기 ${VT.MOVE.danger}+`])}
          ${zcard}
        </div>
        <div class="card mt12"><div class="card-hd"><div><h3 data-vol-title>최근 ${VR_TXT[volRange]} 추이</h3><div class="sub">점선 아래가 안정 · VIX ${VT.VIX.warn} · MOVE ${VT.MOVE.warn}</div></div></div>
          <div class="seg" role="group" aria-label="기간">${Object.keys(VR).map(k => `<button data-act="risk-vol-range" data-val="${k}" aria-pressed="${k === volRange}">${k}</button>`).join('')}</div>
          <div class="mini2 mt12"><div><div class="mini-h">VIX</div>${chartBox('risk-vol-vix')}</div><div><div class="mini-h">MOVE</div>${chartBox('risk-vol-move')}</div></div>
          ${note ? `<p class="xs muted mt8">${esc(note)}</p>` : ''}
        </div>`;
      return { sum, body, asOf: m.asOf, partial: !vix || !move || !m.hist['^VIX'] || !m.hist['^MOVE'] };
    },
  });

  /* ---------- 설명(?) ---------- */
  MT.info.plumb = { t: '금융 배관 읽는 법', b: `<p>연준이 푼 돈이 단기자금시장, 해외 달러 시장, 신용 시장을 차례로 지나 실물·자산까지 얼마나 닿는지를 밸브 4개로 나타냈어요. 구간을 누르면 지표마다 판정과 계산 근거가 나와요.</p><div class="mt12">${PLUMB_GUIDE}</div>` };
  const thrTxt = t => `${t.warn} 미만 안정, ${t.warn}~${t.danger} 경계, ${t.danger} 이상 위기.`;
  MT.info.vol = { t: '변동성 지표', b: `<div class="guide"><b>VIX</b><span>S&amp;P 500 옵션에 담긴 앞으로 30일 주가 출렁임 예상치예요. ${thrTxt(VT.VIX)}</span></div>
    <div class="guide"><b>MOVE</b><span>미 국채 옵션에 담긴 금리 출렁임 예상치예요. ${thrTxt(VT.MOVE)}</span></div>
    <div class="guide"><b>Z-score</b><span>지금 값이 최근 60거래일 평균에서 표준편차 몇 배만큼 벗어났는지예요. 위아래로 1.5σ를 넘으면 주의, 2.0σ를 넘으면 경고 구간이에요.</span></div>
    <div class="guide"><b>모드</b><span>평균보다 높은 쪽으로 벗어날 때만 올라가요. 하나라도 +1.5σ 이상이면 주의, 하나라도 +2.0σ 이상이면 경고, 둘 다 +2.0σ 이상이면 위기 모드예요.</span></div>` };
})();
