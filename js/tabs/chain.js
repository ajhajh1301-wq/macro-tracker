/* =========================================================
   tabs/chain.js — 온체인 탭 화면
   섹션 계약은 js/app.js 머리말 참고. 계산은 MT.model.stable · rwa · etf 에서만 한다.
   ========================================================= */
(function () {
  const sections = [];
  const fmtB = (v, d = 1) => (isNum(v) ? '$' + nf(v, d) + 'B' : '—');
  const dayGap = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const agoLabel = (a, b) => { const n = dayGap(a, b); return n >= 28 && n <= 31 ? '한 달' : `${n}일`; };
  const ymFmt = ym => `${String(ym).slice(2, 4)}.${String(ym).slice(5, 7)}`;
  const ymTip = ym => `${String(ym).slice(0, 4)}년 ${+String(ym).slice(5, 7)}월`;

  /* ---------- 스테이블코인 규모와 구성 ---------- */
  sections.push({
    id: 'ch-stable', nav: '스테이블코인', title: '스테이블코인 규모와 구성',
    needs: ['onchain'], freq: 'market',
    build(src) {
      const m = MT.model.stable(src);
      MT.vm = MT.vm || {}; MT.vm.stable = m;
      const ago = m.chg ? agoLabel(m.chg.from, m.chg.to) : '';
      const sum = !m.ok ? '스테이블코인 숫자를 가져오지 못했어요.'
        : `시장에 풀린 두 대표 스테이블코인을 합치면 <b>${fmtB(m.total, 0)}</b>이고, USDC 몫이 <b>${isNum(m.usdcPct) ? nf(m.usdcPct, 1) + '%' : '—'}</b>예요.`
          + (m.chg && Math.abs(m.chg.abs) >= 0.05 ? ` ${ago} 전보다 <b>$${nf(Math.abs(m.chg.abs), 1)}B ${m.chg.abs > 0 ? '늘었어요' : '줄었어요'}</b>.` : m.chg ? ` ${ago} 전과 거의 같아요.` : '');

      if (m.hist.length) {
        const L = m.hist.map(h => h.date);
        const range = `${fMD(L[0])} ~ ${fMD(L[L.length - 1])}`;
        CH['ch-stable-tot'] = () => ({ aria: `USDT·USDC 합계 추이, ${range}`, labels: L, xFmt: fMD, tipFmt: fD, fmt: v => '$' + v.toFixed(1) + 'B', area: true, height: 150, xTicks: 3,
          series: [{ name: '총 시가총액', color: SER[0], data: m.hist.map(h => h.total) }] });
        CH['ch-stable-share'] = () => ({ aria: `USDC 점유율, ${range}`, labels: L, xFmt: fMD, tipFmt: fD, fmt: v => v.toFixed(2) + '%', height: 150, xTicks: 3,
          series: [{ name: 'USDC 점유율', color: SER[1], data: m.hist.map(h => h.usdcPct) }] });
      }
      const oth = isNum(m.other) && m.other > 0;   // USDT+USDC 합이 총액과 1% 넘게 다를 때만
      const seg = m.ok && isNum(m.usdt) && isNum(m.usdc)
        ? `<div class="segbar" role="img" aria-label="스테이블코인 구성: USDT ${fmtB(m.usdt, 0)} ${nf(m.usdtPct, 1)}%, USDC ${fmtB(m.usdc, 0)} ${nf(m.usdcPct, 1)}%${oth ? `, 기타 ${fmtB(m.other, 0)}` : ''}"><span style="flex:${m.usdt};background:var(--s3)"></span><span style="flex:${m.usdc};background:var(--s1)"></span>${oth ? `<span style="flex:${m.other};background:var(--t4)"></span>` : ''}</div>
           <div class="legend mt8" aria-hidden="true"><span><i class="bk" style="background:var(--s3)"></i>USDT <b>${fmtB(m.usdt, 0)} · ${nf(m.usdtPct, 1)}%</b></span><span><i class="bk" style="background:var(--s1)"></i>USDC <b>${fmtB(m.usdc, 0)} · ${nf(m.usdcPct, 1)}%</b></span>${oth ? `<span><i class="bk" style="background:var(--t4)"></i>기타 <b>${fmtB(m.other, 0)} · ${nf(m.otherPct, 1)}%</b></span>` : ''}</div>`
        : `<p class="small muted mt8">${m.ok ? 'USDT·USDC 구성을 받지 못했어요' : '수신 실패'}</p>`;
      const sub = [m.ok ? 'USDT·USDC 합계' : '', esc(m.source), m.asOf ? esc(fKMD(m.asOf)) : '', m.stale ? '최근 수신 실패 — 직전 값' : ''].filter(Boolean).join(' · ');
      const body = `<div class="card"><div class="card-hd"><div><h3>스테이블코인 시가총액</h3><div class="sub">${sub}</div></div><div class="r">${infoBtn('stable')}</div></div>
        <div class="row wrap" style="gap:10px;align-items:baseline"><span class="hero-num">${m.ok ? fmtB(m.total, 0) : '—'}</span>${m.chg ? delta(m.chg.pct, 1, '%', ago) : ''}</div>
        ${seg}
        ${m.hist.length ? `<div class="divider"></div>
        <div class="mini2">
          <div><div class="mini-h">총 시가총액 · 최근 ${esc(agoLabel(m.hist[0].date, m.hist[m.hist.length - 1].date))}</div>${chartBox('ch-stable-tot')}</div>
          <div><div class="mini-h">USDC 점유율 · 최근 ${esc(agoLabel(m.hist[0].date, m.hist[m.hist.length - 1].date))}</div>${chartBox('ch-stable-share')}</div>
        </div>` : ''}
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !m.ok || m.stale };
    },
  });

  /* ---------- 실물자산 토큰화 (RWA) ---------- */
  sections.push({
    id: 'ch-rwa', nav: 'RWA', title: '실물자산 토큰화 (RWA)',
    needs: ['onchain'], freq: 'market',
    build(src) {
      const m = MT.model.rwa(src);
      MT.vm = MT.vm || {}; MT.vm.rwa = m;
      // 1년 전 대비 (TVL 추이 — 상위 n개 합산 일별)
      let yoy = null;
      if (m.hist.length && m.lastFull) {
        const t = new Date(pd(m.lastFull.date)); t.setFullYear(t.getFullYear() - 1);
        const ts = `${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}`;
        const base = m.hist.filter(h => h.date <= ts && isNum(h.tvl)).pop();
        if (base && base.tvl > 0 && isNum(m.lastFull.tvl)) yoy = (m.lastFull.tvl / base.tvl - 1) * 100;
      }
      const lead = m.list[0];
      const sum = !m.ok ? 'RWA 프로토콜 목록을 받지 못했어요.'
        : `토큰화된 현실 자산 상위 ${m.n}개 합계는 <b>${fmtB(m.total, 2)}</b>예요. 1위 <b>${esc(lead.name)}</b>가 ${nf(lead.pct, 1)}%를 차지해요.`
          + (isNum(yoy) ? (Math.abs(yoy) < 0.5 ? ' 일별 추이는 1년 전과 비슷해요.' : ` 일별 추이로 보면 1년 전보다 <b>${nf(Math.abs(yoy), 0)}% ${yoy > 0 ? '늘었어요' : '줄었어요'}</b>.`) : '');

      const row = (r, i, other) => `<div class="hb" style="grid-template-columns:22px minmax(96px,auto) 1fr 58px"><span class="small muted strong">${other ? '' : i + 1}</span>
        <span class="nm" style="font-size:14px${other ? ';color:var(--t3)' : ''}">${esc(r.name)}<small>${esc(r.sub)}</small></span>
        <span class="bar"><b style="left:0;width:${m.maxTvl > 0 ? Math.min(100, r.tvl / m.maxTvl * 100) : 0}%;background:${other ? 'var(--t4)' : 'var(--s1)'};border-radius:0 4px 4px 0"></b></span>
        <span class="v" style="font-size:14px">$${r.tvl.toFixed(2)}B<small class="xs muted" style="display:block;font-weight:500">${nf(r.pct, 1)}%</small></span></div>`;
      const rows = m.top.map((p, i) => row({ name: p.name, sub: p.type, tvl: p.tvl, pct: p.pct }, i, false)).join('')
        + (m.rest ? row({ name: '기타', sub: `${m.top.length + 1}~${m.n}위 ${m.rest.n}개`, tvl: m.rest.tvl, pct: m.rest.pct }, 0, true) : '');
      const tb = `<div class="inbox mt12"><div class="row between"><div><div class="label">토큰화 국채 (T-Bill) 합산</div><div class="xs muted">${m.tbills.length ? `${m.tbills.length}개 프로토콜` : '이름이 맞는 항목이 없어요'}</div></div><span class="strong">${m.ok ? '$' + m.tbillSum.toFixed(2) + 'B' : '—'}</span></div>
        ${m.tbills.map(p => `<div class="row between xs mt4"><span class="muted">∟ ${esc(p.name)}</span><span>$${p.tvl.toFixed(3)}B</span></div>`).join('')}</div>`;

      let histCard = '';
      if (m.hist.length) {
        const h = m.hist, first = h[0].date, lastD = h[h.length - 1].date;
        CH['ch-rwa-tvl'] = () => {
          const t = thin(h, 120);
          const notes = [];
          if (isNum(m.total) && m.lastFull && isNum(m.lastFull.tvl)) notes.push(`위 합계(${fmtB(m.total, 2)})는 지금 각 프로토콜 TVL을 더한 값이고, 차트 끝(${fmtB(m.lastFull.tvl, 2)})은 ${fKMD(m.lastFull.date)} 일별 값이에요.`);
          if (m.partial) notes.push(`${fKMD(m.partial.date)} 값은 하루 집계가 끝나지 않아 원본처럼 뺐어요.`);
          if (h.length > 120) notes.push(SAMPLED);
          return { aria: `RWA 상위 ${m.n}개 합산 TVL 추이`, labels: t.map(x => x.date), xFmt: fShort, tipFmt: fD, fmt: v => '$' + v.toFixed(2) + 'B', area: true,
            height: (window.innerWidth || 0) >= 720 ? 420 : 200, series: [{ name: `상위 ${m.n}개 TVL`, color: SER[0], data: t.map(x => x.tvl) }], note: notes.join(' ') };
        };
        histCard = `<div class="card"><div class="card-hd"><div><h3>TVL 추이</h3><div class="sub">상위 ${m.n}개 합산 · ${esc(fD(first))} ~ ${esc(fD(lastD))}</div></div></div>${chartBox('ch-rwa-tvl')}</div>`;
      } else histCard = `<div class="card"><div class="card-hd"><div><h3>TVL 추이</h3></div></div><div class="empty">TVL 추이를 받지 못했어요</div></div>`;

      const body = `<div class="grid g2 stack-m" style="align-items:start">
        <div class="card"><div class="card-hd"><div><h3>프로토콜별 TVL</h3><div class="sub">DefiLlama RWA 기준 · 상위 ${m.n}개</div></div><div class="r">${infoBtn('rwa')}</div></div>
          <div class="label">상위 ${m.n}개 합계 · 지금</div>
          <div class="hero-num" style="font-size:36px">${m.ok ? fmtB(m.total, 2) : '—'}</div>
          ${m.ok ? `<div class="mt12">${rows}</div>${tb}` : `<p class="small muted mt8">프로토콜 목록을 받지 못했어요</p>`}
        </div>
        ${histCard}
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !m.ok || !m.hist.length || m.stale };
    },
  });

  /* ---------- BTC 현물 ETF 자금 ---------- */
  sections.push({
    id: 'ch-etf', nav: 'BTC ETF', title: 'BTC 현물 ETF 자금',
    needs: ['onchain'], freq: 'etf_flow',
    build(src) {
      const m = MT.model.etf(src);
      MT.vm = MT.vm || {}; MT.vm.etf = m;
      const sum = !m.ok ? '비트코인 ETF 입출금 숫자를 가져오지 못했어요.'
        : `ETF가 나온 뒤 쌓인 돈은 <b>${fmtB(m.lastCum, 1)}</b>이에요. 가장 많았을 때의 <b>${nf(m.fromPeak * 100, 1)}%</b>예요.`
          + (isNum(m.sum20) ? (Math.abs(m.sum20) < 0.05 ? ' 최근 20거래일은 들어온 돈과 나간 돈이 비슷해요.' : ` 최근 20거래일 동안 <b>$${nf(Math.abs(m.sum20), 1)}B가 ${m.sum20 < 0 ? '빠져나갔어요' : '들어왔어요'}</b>.`) : '')
          + (m.streak < 3 && m.streakSkip0 >= 3 ? ` 0으로 들어온 날을 빼고 보면 <b>${m.streakSkip0}거래일 내리 빠져나갔어요</b>.` : '');

      // 원본 경고: 워커 alert(배너) · 연속 순유출 3일 이상(패널 경고) — 조건이 맞을 때만
      const alertCard = m.alert || m.warn ? `<div class="card tight banner" role="alert" style="margin-bottom:12px"><span class="em" style="background:var(--bad-bg);color:var(--bad-t)">${ICON.warn}</span>
        <div style="flex:1;min-width:0"><div class="strong" style="font-size:16px">BTC ETF에서 ${m.alertDays}일째 돈이 빠지고 있어요</div>
        <div class="small muted">${m.alert ? '원본 서버가 연속 유출 경고를 보냈어요. 들어오는 돈보다 나가는 돈이 계속 많아요.' : '3일 이상 내리 나가는 돈이 들어오는 돈보다 많았어요.'}</div></div>${badge('경고', 'bad')}</div>` : '';

      if (!m.ok) return { sum, body: `${alertCard}<div class="card"><div class="empty">ETF 자금 데이터를 불러오지 못했어요</div></div>`, asOf: m.asOf, partial: true };

      CH['ch-etf-cum'] = () => {
        const t = thin(m.flows, 120);
        const notes = [];
        if (m.range && isNum(m.startCum)) notes.push(`누적은 출시 이후 합계예요. 받은 데이터(${m.range.n}일치)가 ${fD(m.range.from)} ~ ${fD(m.range.to)}라 차트는 첫날 누적 ${fmtB(m.startCum, 1)}에서 시작해요.`);
        if (m.flows.length > 120) notes.push(SAMPLED);
        return { aria: `BTC 현물 ETF 누적 순유입, ${m.range ? fD(m.range.from) + ' ~ ' + fD(m.range.to) : ''}`, labels: t.map(f => f.date), xFmt: fShort, tipFmt: fD, fmt: v => '$' + v.toFixed(2) + 'B', area: true, height: 190,
          series: [{ name: '누적 순유입', color: SER[0], data: t.map(f => f.cum) }], refLines: isNum(m.maxCum) ? [{ v: m.maxCum, name: `누적 고점 ${fmtB(m.maxCum, 1)}` }] : [], note: notes.join(' ') };
      };
      CH['ch-etf-flow'] = () => {
        if ((chartState['ch-etf-flow'] || '60일') === '월별') {
          const mo = m.monthly;
          const first = m.flows[0], lastF = m.flows[m.flows.length - 1];
          return { type: 'bar', aria: '달마다 더한 BTC ETF 순유입', labels: mo.map(x => x.ym), xFmt: ymFmt, tipFmt: ymTip, fmt: v => sB(v, 2), signColor: true, signLegend: ['유입 (+)', '유출 (−)'], height: 160, tableHead: '월',
            series: [{ name: '월 합계', color: 'var(--pos)', data: mo.map(x => x.sum) }],
            note: `일별 값을 달마다 더했어요. ${ymTip(first.date.slice(0, 7))}은 ${+first.date.slice(8)}일부터, ${ymTip(lastF.date.slice(0, 7))}은 ${+lastF.date.slice(8)}일까지 합계예요.` };
        }
        const t = m.flows.slice(-60);
        return { type: 'bar', aria: '날마다의 BTC ETF 순유입, 최근 60거래일', labels: t.map(f => f.date), xFmt: fMD, tipFmt: fD, fmt: v => sB(v, 3), signColor: true, signLegend: ['유입 (+)', '유출 (−)'], height: 150,
          series: [{ name: '일별 순유입', color: 'var(--pos)', data: t.map(f => f.net) }] };
      };
      const lt = m.latest;
      const body = `${alertCard}<div class="card"><div class="card-hd"><div><h3>누적 순유입</h3><div class="sub">Farside Investors · 출시 이후 누적</div></div><div class="r">${m.status ? badge(m.status.state, m.status.lv) : ''}${infoBtn('etf')}</div></div>
        <div class="row wrap" style="gap:10px;align-items:baseline"><span class="hero-num" style="font-size:36px">${fmtB(m.lastCum, 1)}</span>${isNum(m.maxCum) ? `<span class="small muted">고점 ${fmtB(m.maxCum, 1)}${m.peakDate ? `(${esc(fD(m.peakDate))})` : ''}의 ${nf(m.fromPeak * 100, 1)}%</span>` : ''}</div>
        <div class="grid g2 mt12">
          <div class="inbox"><div class="label">최근 1일${lt ? ' · ' + esc(fMD(lt.date)) : ''}</div><div class="strong" style="font-size:18px">${lt && isNum(lt.net) ? sB(lt.net, 3) : '—'}</div>${m.latestZero ? '<div class="xs muted">0은 휴장일이거나 아직 집계 전일 수 있어요</div>' : ''}</div>
          <div class="inbox"><div class="label">순유출이 이어진 날</div><div class="strong" style="font-size:18px">${m.streak}일</div><div class="xs muted">${m.streakSkip0 !== m.streak ? `0으로 들어온 날을 빼면 ${m.streakSkip0}거래일 · ` : ''}3일 이상이면 경고</div></div>
        </div>
        ${chartBox('ch-etf-cum')}
        <div class="divider"></div>
        <h3 style="font-size:16px">순유입 흐름</h3>
        ${chartBox('ch-etf-flow', { periods: ['60일', '월별'], def: '60일' })}
      </div>`;
      return { sum, body, asOf: m.asOf };
    },
  });

  MT.info.stable = { t: '스테이블코인 규모와 구성', b: `<p>달러에 1:1로 값을 맞춘 코인 가운데 가장 큰 <b>USDT(테더)와 USDC(서클)</b>의 발행 총액이에요. 코인을 사고팔기 전에 잠깐 쥐고 있는 현금 같은 돈이라, 합계가 늘면 암호화폐 시장에 바로 쓸 수 있는 돈이 늘어난 셈이에요. 출처: DefiLlama(유통량).</p>
    <div class="guide mt12"><b>합계가 늘 때</b><span>두 회사가 코인을 새로 찍어 낸 양이 되돌려 받은 양보다 많았다는 뜻이에요. 코인 시장 안에 달러 대용 현금이 늘었어요.</span></div>
    <div class="guide"><b>합계가 줄 때</b><span>코인을 다시 달러로 바꿔 빠져나가는 돈이 더 많다는 뜻이에요.</span></div>
    <div class="guide"><b>두 코인의 몫</b><span>막대 길이가 USDT와 USDC가 합계에서 차지하는 비율이에요. 두 코인은 발행사와 주로 쓰이는 거래소가 달라서, 몫이 한쪽으로 기우는 건 어느 시장 쪽 돈이 더 늘었는지를 보여 줘요. USDC 비율 차트로 그 기울기를 따로 볼 수 있어요.</span></div>
    <p class="mt12 small muted">DAI·FDUSD 같은 다른 스테이블코인은 합계에 없어요. 새 값을 못 받으면 원본과 같이 마지막으로 받은 값을 보여 줘요. 원본은 합계와 USDC 몫을 축 두 개짜리 차트 하나에 겹쳤는데, 여기선 차트를 둘로 나눴어요.</p>` };
  MT.info.rwa = { t: '실물자산 토큰화 (RWA)', b: `<p>국채·금·대출채권 같은 실물 자산을 블록체인 위 토큰으로 바꿔 주는 프로토콜에 맡겨진 금액(TVL)이에요. 전통 금융 자산이 블록체인으로 얼마나 옮겨 오는지 가늠할 수 있어요. 출처: DefiLlama RWA 분류.</p>
    <div class="guide mt12"><b>유형</b><span>이름에 든 단어로 나눠요. gold·xaut·paxg가 들어 있으면 금, buidl·ousg·usyc·treasury 등이 들어 있으면 국채, 나머지는 모두 신용(대출·채권)으로 세요. 그래서 목록에 없는 이름은 실제 자산과 달리 신용으로 잡힐 수 있어요.</span></div>
    <div class="guide"><b>국채 토큰이 늘 때</b><span>미국 단기 국채 이자를 블록체인 안에서 받으려는 돈이 늘고 있다는 뜻이에요.</span></div>
    <div class="guide"><b>금 토큰이 늘 때</b><span>안전한 자산으로 옮기려는 수요가 커지는 쪽으로 봐요.</span></div>
    <div class="guide"><b>전체가 크게 줄 때</b><span>맡긴 자산이 빠졌거나 토큰 값이 내렸다는 뜻이에요. TVL 추이 차트에서 언제부터 줄었는지 먼저 보세요.</span></div>
    <p class="mt12 small muted">합계와 비중은 받은 상위 프로토콜만 더한 값이에요. 원본이 ‘RWA 전체 TVL’이라고 적은 숫자도 사실 이 합계예요. 미국채 토큰만의 규모는 ‘토큰화 국채 합산’에 따로 있어요. 원본의 도넛 차트는 조각 크기가 비슷하면 구별하기 어려워 순위 막대로 바꿨어요.</p>` };
  MT.info.etf = { t: 'BTC 현물 ETF 순유입', b: `<p>비트코인을 직접 사서 담아 두는 미국 상장 ETF들에 <b>하루 동안 들어온 돈과 나간 돈의 차이</b>예요. 대표 상품은 IBIT·FBTC·BITB예요. 증권 계좌로 비트코인을 사려는 수요가 늘었는지 줄었는지 바로 보여요. 숫자는 Farside Investors 집계예요.</p>
    <div class="guide mt12"><b>강세 유지</b><span>쌓인 순유입이 가장 많았을 때의 95% 이상이에요.</span></div>
    <div class="guide"><b>조정 구간</b><span>가장 많았을 때의 85% 이상 95% 미만이에요. 돈이 조금씩 빠지는 중이에요.</span></div>
    <div class="guide"><b>자금 이탈 가속</b><span>가장 많았을 때의 85%보다 적어요. 빠져나간 돈이 꽤 커요.</span></div>
    <div class="guide"><b>연속 순유출</b><span>하루 이틀 빠지는 건 흔해요. 3일 이상 이어지면 경고를 띄워요. 반대로 들어오는 날이 며칠 이어지면 사려는 쪽이 우세한 거예요.</span></div>
    <p class="mt12 small muted">받은 데이터의 첫날부터 그려서, 누적 차트는 그날의 누적값에서 시작해요(정확한 날짜는 차트 아래). 가장 최근 하루가 0으로 들어오면 아직 집계 전일 수 있어서, 연속 유출 일수는 0인 날을 빼고도 따로 세어 보여 줘요. 여기서는 누적과 일별을 차트 둘로 나눴고 월별 합계 보기를 더했어요.</p>` };

  MT.tabs.chain = { sections };
})();
