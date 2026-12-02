/* =========================================================
   tabs/liq.js — 유동성·금리 탭 화면
   섹션 계약은 js/app.js 머리말 참고. 계산은 MT.model.* 에서만 한다.
   ========================================================= */
(function () {
  const sections = [];
  MT.vm = MT.vm || {};
  MT.actions = MT.actions || {};
  const md = d => (d ? fMD(d) : '—');
  const sub = t => (t ? `<div class="xs muted mt4">${t}</div>` : '');
  const usd1 = v => usdB(v, 1);
  const abB = v => usdB(isNum(v) ? Math.abs(v) : null, 1);   // 서술어가 방향을 말하는 문장용 (부호 없이)
  /** 원본 renderTowerS1 fmtB: $1,000B 이상은 $X.XXT, 그 아래는 $100B 이상 정수·미만 소수 1자리 */
  const fmtBT = v => (!isNum(v) ? '—' : Math.abs(v) >= 1000 ? '$' + (v / 1000).toFixed(2) + 'T' : '$' + v.toFixed(v >= 100 ? 0 : 1) + 'B');
  const range = s => { const m = String(s || '').match(/(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/); return m ? `${fMD(m[1])}~${fMD(m[2])}` : esc(s || ''); };
  const qKo = q => { const m = String(q || '').match(/(\d{4})\s*Q([1-4])/); return m ? `${m[1]}년 ${m[2]}분기` : esc(q || ''); };
  // 조사: 'Risk-Off가 / Risk-On이', 'Risk-Off로 / Risk-On으로'
  const ga = r => (r === 'Risk-Off' ? r + '가' : r + '이');
  const ro = r => (r === 'Risk-Off' ? r + '로' : r + '으로');
  const termKo = s => String(s || '').replace(/(\d+-(?:Week|Year|Month)(?:\s+\d+-(?:Week|Year|Month))*)/, t => t.replace(/(\d+)-Week/g, '$1주').replace(/(\d+)-Year/g, '$1년').replace(/(\d+)-Month/g, '$1개월') + '물');

  /* ---------- 순유동성 모멘텀 ---------- */
  sections.push({
    id: 'liq-nl', nav: '순유동성', title: '순유동성 모멘텀', info: 'nl',
    needs: ['liq'], freq: 'weekly',
    build(src) {
      const m = MT.model.nl(src);
      MT.vm.nl = m;
      let sum;
      if (!isNum(m.score)) sum = '순유동성 점수를 받지 못했어요.';
      else if (m.score === 0) sum = '시장에 풀린 유동성이 최근 4주 평균과 <b>같아요.</b>';
      else {
        const tail = m.strength === 'neutral' ? ' 다만 ±0.5% 안이라 <b>중립(노이즈) 구간</b>으로 보는 게 좋아요.'
          : m.key === 'risk_off' ? ' 방어적으로 볼 때예요.' : m.key === 'risk_on' ? ' 위험자산에 우호적인 환경이에요.' : '';
        sum = `시장에 풀린 유동성이 <b>최근 4주 평균보다 ${nf(Math.abs(m.score), 2)}% ${m.score < 0 ? '적어요' : '많아요'}.</b>${tail}`;
      }
      const s = m.series;
      const avgFrom = s[4] && s[4].date, avgTo = s[1] && s[1].date;
      const kvs = [
        kv('현재 순유동성', usdB(m.current), sub(`${md(m.asOf)} 기준`)),
        kv('4주 평균', usdB(m.avg4w), sub(avgFrom && avgTo ? `${md(avgFrom)}~${md(avgTo)} 주간값` : '직전 4주')),
        kv(m.walcl.rc ? '연준 자산' : '연준 총자산', usdB(m.walcl.v), sub([m.walcl.rc ? 'H.4.1 준비은행 신용' : m.walcl.src, m.walcl.date ? md(m.walcl.date) + ' 발표' : ''].filter(Boolean).join(' · '))),
        kv('재무부 현금 (TGA)', usdB(m.tga.v), sub([m.tga.src, m.tga.date ? md(m.tga.date) : ''].filter(Boolean).join(' · '))),
        kv('ON RRP 잔고', usdB(m.rrp.v), sub([m.rrp.src, m.rrp.date ? md(m.rrp.date) : ''].filter(Boolean).join(' · '))),
      ];
      const strength = !isNum(m.score) ? '' : m.strength === 'neutral' ? '±0.5% 안 — 중립(노이즈) 구간' : `${m.score > 0 ? '+0.5% 초과 — 확실한 Risk-On' : '−0.5% 미만 — 확실한 Risk-Off'}`;
      const calc = s.length ? `<details class="more-d"><summary>점수 계산에 쓴 주간 값</summary><div class="d-body">
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>주</th><th>연준 자산</th><th>TGA</th><th>ON RRP</th><th>순유동성</th></tr></thead><tbody>
        ${s.map((x, i) => `<tr><td><span class="nm">${md(x.date)}</span><div class="xs muted">${i === 0 ? '현재' : i <= 4 ? '평균에 포함' : '참고'}</div></td><td>${usd1(x.walcl)}</td><td>${usd1(x.tga)}</td><td>${usd1(x.rrp)}</td><td>${usd1(x.nl)}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="xs muted mt8">점수 = (현재 − 직전 4주 평균) ÷ |평균| × 100${m.sameWalcl ? '. 원본 데이터는 모든 주에 같은 연준 자산 값(최신 H.4.1)을 써서, 점수는 사실상 TGA·ON RRP 변화만 반영해요.' : ''}</p></div></details>` : '';
      const body = `<div class="card">
        <div class="row between wrap" style="gap:12px"><div><div class="label">NL Score · 4주 평균 대비</div><div class="hero-num mt4">${isNum(m.score) ? signed(m.score, 2) : '—'}</div></div>
          <div class="endcol">${badge(m.regime, m.lv)}<div class="xs muted mt4">${esc(m.desc)} · ${md(m.asOf)} 기준</div></div></div>
        ${strength ? `<p class="small muted mt8">신호 강도: ${strength}</p>` : ''}
        <div class="grid g2 g5 mt20">${kvs.join('')}</div>
        <p class="xs muted mt12">구성값마다 발표 주기가 달라 기준일이 달라요. 시장 위험 탭의 ‘동적 유동성 가용지수’ 순유동성은 H.4.1 주간 값만 써서 이 숫자와 다를 수 있어요.</p>
        ${calc}
        <details class="more-d"><summary>점수 읽는 법</summary><div class="d-body">${MT.info.nl.b}</div></details>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !isNum(m.score) || !isNum(m.current) };
    },
  });

  /* ---------- 시장 괴리 ---------- */
  sections.push({
    id: 'liq-div', nav: '시장 괴리', title: '시장 괴리', info: 'div',
    needs: ['liq', 'chart/SPY/3mo'], freq: 'weekly',
    build(src) {
      const m = MT.model.div(src);
      const sumOf = {
        bearish: '유동성은 줄어드는데 주가만 오르는 <b>‘약세 괴리’</b>예요. 급락에 주의할 때예요.',
        bullish: '유동성은 늘어나는데 주가는 내린 <b>‘강세 괴리’</b>예요. 저가 매수 기회로 볼 수 있어요.',
        bull: '유동성과 주가가 <b>함께 오르는 ‘정상 랠리’</b>예요.',
        drain: '유동성과 주가가 <b>함께 내리는 ‘정상 하락’</b>이에요. 지켜볼 때예요.',
      };
      const sum = m.type ? sumOf[m.type] : '국면을 판별할 데이터가 부족해요.';
      const C = MT.model.div.CFG;
      const cell = (k, txt) => `<div${m.type === k ? ' class="on"' : ''}><b>${C[k].title}${m.type === k ? ' · 지금' : ''}</b>${txt}</div>`;
      const body = `<div class="card">
        ${m.type ? `<div class="row" style="gap:8px"><span class="strong" style="font-size:18px">${esc(m.title)}</span>${badge(m.tag, m.lv)}</div>
        <p class="small muted mt4">${esc(m.desc)}</p>` : `<div class="strong">국면 판별 불가</div><p class="small muted mt4">NL Score나 S&amp;P 500 4주 변화를 받지 못했어요.</p>`}
        <div class="grid g2 mt16">
          <div class="inbox"><div class="label">NL Score</div><div class="strong" style="font-size:20px">${isNum(m.nlScore) ? signed(m.nlScore, 2) : '—'}</div>${sub(`${md(m.nlAsOf)} 기준`)}</div>
          <div class="inbox"><div class="label">S&amp;P 500 · 4주</div><div class="strong" style="font-size:20px">${isNum(m.spy4w) ? signed(m.spy4w, 2) : '—'}</div>${sub(`SPY 20거래일 · ${md(m.spyAsOf)} 종가`)}</div>
        </div>
        <div class="quad" role="img" aria-label="네 국면 중 ${esc(m.title || '판별 불가')}에 해당">
          ${cell('bearish', 'NL↓ · S&amp;P↑ 급락 위험')}${cell('bull', 'NL↑ · S&amp;P↑ 건강한 상승')}
          ${cell('drain', 'NL↓ · S&amp;P↓ 조정, 관망')}${cell('bullish', 'NL↑ · S&amp;P↓ 매수 기회')}
        </div>
        <p class="xs muted mt12">괴리가 생기면 3~8주 안에 시장 전환점이 나타나는 경향이 있어요. 연준 자산은 주간 발표라 최대 7일 시차가 있어요.</p>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !m.type };
    },
  });

  /* ---------- 앞으로 4주 예측 ---------- */
  sections.push({
    id: 'liq-fcst', nav: '4주 예측', title: '앞으로 4주 예측', info: 'fcst',
    needs: ['liq', 'liqTower'], freq: 'weekly',
    build(src) {
      const m = MT.model.fcst(src);
      const c = m.current;
      if (!m.ok) {
        return { sum: '예측에 필요한 데이터가 부족해요.', body: `<div class="card"><div class="empty">드레인 예측(4주) 또는 순유동성 주간 시계열이 모자라 예측하지 못했어요.</div></div>`, asOf: m.asOf, partial: true };
      }
      const it = m.items, lastI = it[it.length - 1];
      const flip = c.regime ? it.find(x => x.regime && x.regime !== c.regime) : null;
      let sum;
      if (!c.regime || !isNum(c.score) || !isNum(lastI.score)) sum = '앞으로 4주 순유동성 점수를 추정했어요.';
      else if (flip) sum = `<b>${flip.w}주 뒤</b>에는 <b>${ro(flip.regime)}</b> 바뀔 수 있어요.`;
      else {
        const word = c.score < 0 ? '마이너스' : '플러스';
        const a = Math.abs(c.score), b = Math.abs(lastI.score);
        sum = b < a ? `${word} 폭이 줄어들지만, <b>4주 뒤까지 ${ga(c.regime)}</b> 이어질 것으로 보여요.`
          : b > a ? `${word} 폭이 커지면서 <b>4주 뒤까지 ${ga(c.regime)}</b> 이어질 것으로 보여요.`
          : `<b>4주 뒤까지 ${ga(c.regime)}</b> 이어질 것으로 보여요.`;
      }
      const labels = ['현재'].concat(it.map(x => `${x.w}주 뒤`));
      CH['liq-fcst-score'] = () => ({ type: 'bar', aria: '순유동성 점수 현재와 1~4주 예측', labels, fmt: v => signed(v, 2), height: 180, signColor: true, signLegend: ['플러스 (Risk-On)', '마이너스 (Risk-Off)'], xTicks: 5, tableHead: '시점',
        series: [{ name: 'NL Score', color: SER[0], data: [c.score].concat(it.map(x => x.score)) }] });
      const row = (when, note, score, reg, lv, nl, chg) => `<tr><td><span class="nm">${when}</span><div class="xs muted">${note}</div></td><td>${isNum(score) ? signed(score, 2) : '—'}</td><td>${badge(reg, lv) || '—'}</td><td>${usdB(nl)}</td><td>${chg}</td></tr>`;
      const body = `<div class="card">
        ${chartBox('liq-fcst-score')}
        <div class="tbl-wrap mt12"><table class="tbl"><thead><tr><th>시점</th><th>NL Score</th><th>국면</th><th>순유동성</th><th>주간 변화</th></tr></thead><tbody>
          ${row('현재', `${md(m.asOf)} 실제값`, c.score, c.regime, c.lv, c.nl, '—')}
          ${it.map(x => row(`${x.w}주 뒤`, `${range(x.dateRange)} · 신뢰도 ${x.conf}`, x.score, x.regime, x.lv, x.fNL, sB(x.change))).join('')}
        </tbody></table></div>
        <p class="xs muted mt8">주간 변화: +는 순유동성 증가(공급), −는 감소(흡수)예요. 방향성 참고용이에요 — 투자 판단 근거가 아니에요.</p>
      </div>`;
      return { sum, body, asOf: m.asOf };
    },
  });

  /* ---------- MMF 자금 이동 ---------- */
  sections.push({
    id: 'liq-mmf', nav: 'MMF', title: 'MMF 자금 이동', info: 'mmf',
    needs: ['liq'], optional: ['ici'], freq: 'weekly',
    build(src) {
      const m = MT.model.mmfFlow(src);
      MT.vm.mmf = m;
      const d = m.d4w;
      const sumOf = {
        A_danger: () => `4주 새 MMF는 <b>${abB(d.mmf)}</b> 늘고 은행 예금은 <b>${abB(d.bank)}</b> 줄었어요(${nf(m.ratio, 2)}배). <b>예금 이탈이 심해지는</b> 신호예요.`,
        A_warn: () => `4주 새 MMF는 <b>${abB(d.mmf)}</b> 늘고 은행 예금은 <b>${abB(d.bank)}</b> 줄었어요(${nf(m.ratio, 2)}배). <b>조용한 뱅크런</b> 초기 징후예요.`,
        B_safe: () => `4주 새 MMF가 <b>${abB(d.mmf)}</b> 늘었고 은행 예금도 ${d.bank > 0 ? `<b>${abB(d.bank)}</b> 늘었어요` : '줄지 않았어요'}. 시장 재진입을 기다리는 <b>건강한 대기 자금</b>이에요.`,
        C_bull: () => `MMF는 4주 새 <b>${abB(d.mmf)}</b>, RRP는 5일 새 <b>${abB(d.rrp)}</b> 함께 줄었어요. 실제 유동성이 늘어나는 <b>진짜 랠리</b> 신호예요.`,
        D_fake: () => `MMF는 4주 새 <b>${abB(d.mmf)}</b> 줄었지만 RRP는 줄지 않았어요(5일 ${sB(d.rrp)}). <b>가짜 랠리</b>에 주의할 때예요.`,
      };
      const sum = m.key ? sumOf[m.key]() : '자금 이동 국면을 판별할 데이터가 부족해요.';
      const why = !m.hasIci ? 'ICI MMF 자료를 받지 못해 국면을 판별할 수 없어요.' : !m.kvOk ? `ICI 주간 기록 ${m.kvCount}주차 — 5주가 쌓이면 4주 변화를 계산해요.` : '데이터가 불완전해 국면을 판별할 수 없어요.';
      const box = (label, v, note) => `<div class="inbox" style="padding:12px"><div class="label">${label}</div><div class="strong">${sB(v)}</div><div class="xs muted">${note}</div></div>`;
      const T = m.total;
      const body = `<div class="card">
        ${m.key ? `<div class="row between"><span class="strong" style="font-size:18px">${esc(m.state)}</span>${badge(m.tag, m.lv)}</div><p class="small muted mt4">${esc(m.why)}</p>`
          : `<div class="strong">국면 판별 불가</div><p class="small muted mt4">${esc(why)}</p>`}
        <div class="label mt16">4주 누적 자금 이동</div>
        <div class="grid g3 mt8" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          ${box('MMF', d.mmf, 'ICI · 4주')}${box('은행 예금', d.bank, 'H.8 · 4주')}${box('RRP', d.rrp, '5영업일 (대용)')}
        </div>
        ${isNum(m.ratio) ? `<p class="xs muted mt8">MMF 증가 ÷ 은행 예금 감소 = <b>${nf(m.ratio, 2)}배</b> (1.5배 초과면 예금 이탈 심화)</p>` : ''}
        <div class="list mt12">
          <div class="li"><div class="main"><div class="ttl">MMF 총잔고</div><div class="desc">${T.src === 'ICI' ? '소매+기관 합산 (ICI)' : '소매 MMF (FRED)'} · ${md(T.asOf)}</div></div><div class="end"><div class="strong">${isNum(T.T) ? '$' + T.T.toFixed(3) + 'T' : '—'}</div>${delta(T.wow, 1, 'B', '주간')}</div></div>
          <div class="li"><div class="main"><div class="ttl">ON RRP</div><div class="desc">RRPONTSYD (FRED) · ${md(m.rrp.asOf)}</div></div><div class="end"><div class="strong">${usd1(m.rrp.cur)}</div>${delta(m.rrp.d5, 1, 'B', '5일')}</div></div>
          <div class="li"><div class="main"><div class="ttl">은행 총예금</div><div class="desc">DPSACBW027SBOG · ${md(m.bank.asOf)}${m.bank.released ? ` (${md(m.bank.released)} 발표)` : ''}</div></div><div class="end"><div class="strong">${isNum(m.bank.cur) ? '$' + (m.bank.cur / 1000).toFixed(3) + 'T' : '—'}</div>${delta(m.bank.wow, 0, 'B', '주간')}</div></div>
        </div>
        <p class="xs muted mt8">${m.hasIci ? (m.kvOk ? `ICI 주간 기록 ${m.kvCount}주 누적` : `ICI 주간 기록 ${m.kvCount}/5주 — 5주가 쌓이면 4주 변화를 계산해요`) : 'ICI 자료를 받지 못했어요'} · RRP는 4주 값이 없어 5영업일 변화로 방향만 봐요.</p>
        <details class="more-d"><summary>다섯 가지 국면</summary><div class="d-body">${MT.info.mmf.b}</div></details>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !m.key };
    },
  });

  /* ---------- 민간 레포 유입 ---------- */
  sections.push({
    id: 'liq-repo', nav: '레포', title: '민간 레포 유입', info: 'repo',
    needs: ['liq'], freq: 'daily',
    build(src) {
      const m = MT.model.repo(src);
      const sumOf = {
        expansion: () => `RRP가 5일 새 <b>${sB(m.rrpD5)}</b>, SOFR 거래량은 <b>${sB(m.sofrD5)}</b> — 연준 금고에서 빠진 돈이 민간 레포로 가는 <b>정상 유입</b>이에요.`,
        divergence: () => `RRP에서 돈이 빠지지만(5일 ${sB(m.rrpD5)}) SOFR 거래량은 늘지 않아요(${sB(m.sofrD5)}). <b>분산 및 대기</b> 국면이에요.`,
        contraction: () => isNum(m.rrpD5) && m.rrpD5 > 0 ? `RRP 잔고가 5일 새 <b>${abB(m.rrpD5)}</b> 늘어 <b>유동성 파킹</b>으로 판정됐어요. 잔고 자체는 <b>${usd1(m.rrpCur)}</b>예요.` : `<b>유동성 파킹</b> 국면이에요. RRP 잔고는 <b>${usd1(m.rrpCur)}</b>예요.`,
      };
      const sum = m.key ? sumOf[m.key]() : '레포 국면을 판별할 데이터를 받지 못했어요.';
      const box = (label, v, note) => `<div class="inbox"><div class="label">${label}</div><div class="strong" style="font-size:18px">${v}</div><div class="xs muted">${note}</div></div>`;
      const body = `<div class="card">
        ${m.key ? `<div class="row between"><span class="strong" style="font-size:18px">${esc(m.state)}</span>${badge(m.tag, m.lv)}</div><p class="small muted mt4">${esc(m.desc)}</p>`
          : `<div class="strong">국면 판별 불가</div><p class="small muted mt4">데이터를 받지 못했어요.</p>`}
        <div class="grid g2 mt16">
          ${box('RRP · 5일 변화', sB(m.rrpD5), `${md(m.rrpAsOf)} 기준`)}
          ${box('SOFR 거래량 · 5일 변화', sB(m.sofrD5), `${md(m.sofrAsOf)} 기준`)}
          ${box('RRP 잔고', usd1(m.rrpCur), 'RRPONTSYD')}
          ${box('SOFR 거래량', isNum(m.sofrCur) ? '$' + (m.sofrCur / 1000).toFixed(2) + 'T' : '—', 'SOFRVOL')}
        </div>
        ${m.key === 'contraction' ? `<p class="xs muted mt12">RRP 잔고가 이미 $0에 가까우면 ‘파킹’의 의미는 약해져요. 지금 잔고는 ${usd1(m.rrpCur)}예요.</p>` : ''}
        <details class="more-d"><summary>세 가지 국면과 해석 팁</summary><div class="d-body">${MT.info.repo.b}</div></details>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: !m.key };
    },
  });

  /* ---------- 연준·재무부 배관 ---------- */
  MT.actions['liq-qra-seen'] = el => { store.set(el.dataset.key, '1'); const b = el.closest('[data-qra-banner]'); if (b) b.remove(); };
  sections.push({
    id: 'liq-fed', nav: '연준·재무부', title: '연준·재무부 배관', info: 'h41',
    needs: ['liqTower'], optional: ['qraStatus'], freq: 'weekly',
    build(src) {
      const f = MT.model.fed(src);
      MT.vm.fed = f;
      const H = f.h41, A = H.anomaly, t = f.tga, dr = f.drain;

      /* 요약 */
      const bits = [];
      if (A.status === 'SPIKE_WARNING') bits.push('<b>연준 총자산이 비정상적으로 급증했어요.</b>');
      const tdir = isNum(t.wk) ? t.wk : t.d1;
      const tTxt = !isNum(tdir) ? '' : tdir > 0 ? '재무부 금고(TGA)는 채워지고 있어요' : tdir < 0 ? '재무부 금고(TGA)는 풀리고 있어요' : '재무부 금고(TGA)는 그대로예요';
      if (H.res && isNum(H.res.delta)) bits.push(`지급준비금이 한 주 새 <b>$${Math.abs(H.res.delta).toFixed(1)}B ${H.res.delta < 0 ? '줄었고' : H.res.delta > 0 ? '늘었고' : '그대로이고'}</b>${tTxt ? ', ' + tTxt + '.' : '.'}`);
      else if (tTxt) bits.push(tTxt + '.');
      if (dr.hasAlert) bits.push(`드레인 예측에 <b>위험 구간 ${dr.danger.length}주</b>가 있어요.`);
      const sum = bits.join(' ') || '연준·재무부 자료를 정리했어요.';

      /* QRA 반영 안내 (원본 checkQraStatus: 반영 7일 이내 · 닫으면 이 브라우저에서 다시 안 보임) */
      let banner = '';
      const q = f.qra;
      if (q && q.appliedAt) {
        const age = (Date.now() - new Date(q.appliedAt).getTime()) / 864e5;
        const key = `mt-qra-seen:${q.quarter}_${q.appliedAt}`;
        if (age <= 7 && store.get(key) !== '1') {
          banner = `<div class="card tight" data-qra-banner style="margin-bottom:12px"><div class="row between" style="gap:10px;align-items:flex-start"><div style="min-width:0"><div class="strong">재무부 QRA 반영 — ${qKo(q.quarter)}</div>
            <div class="small muted mt4">분기 순차입 ${isNum(q.net) ? '$' + nf(q.net, 0) + 'B' : '—'} · 분기말 TGA 목표 ${isNum(q.tgaTarget) ? '$' + nf(q.tgaTarget, 0) + 'B' : '—'} — 유동성 예측모델에 적용됐어요</div></div>
            <button class="btn-sm" data-act="liq-qra-seen" data-key="${esc(key)}">닫기</button></div></div>`;
        }
      }

      /* S1: H.4.1 */
      let anomaly = '';
      if (A.status === 'SPIKE_WARNING') {
        anomaly = `<div class="inbox" style="margin-bottom:12px"><div class="row" style="gap:8px;flex-wrap:wrap">${badge('급증', 'bad')}<span class="strong">시스템 경색 경고 — 연준 총자산 비정상 급증</span></div>
          <div class="small muted mt4">총자산 변화 ${sB(A.walclDelta)} · 경보 기준 +${nf(A.threshold, 1)}B (${A.regimeLabel} 기준) · 13주 평균 ${signed(A.avg13w, 1, 'B')}/주</div>
          ${A.loansCause ? `<div class="small mt4"><b>긴급대출 급증</b> ${usd1(A.loansCur)} (변화 ${sB(A.loansDelta)}) — 은행권 스트레스를 점검할 때예요</div>` : ''}</div>`;
      } else if (A.status === 'WATCH') {
        anomaly = `<div class="inbox" style="margin-bottom:12px"><div class="row" style="gap:8px;flex-wrap:wrap">${badge('주의', 'warn')}<span class="strong">QT 국면 중 총자산 소폭 증가</span></div>
          <div class="small muted mt4">총자산 변화 ${sB(A.walclDelta)} · 13주 평균 ${signed(A.avg13w, 1, 'B')}/주 · 임계값 +${nf(A.threshold, 1)}B</div></div>`;
      }
      const li = (ttl, desc, val, dlt) => `<div class="li"><div class="main"><div class="ttl">${ttl}</div>${desc ? `<div class="desc">${desc}</div>` : ''}</div><div class="end"><div class="strong">${val}</div>${dlt || ''}</div></div>`;
      const g = o => o || {};
      const regimeTxt = A.avg13w != null ? `13주 평균 ${signed(A.avg13w, 1, 'B')}/주 → 원본 분류 ${A.regimeLabel} · 급증 경보 기준 +${nf(A.threshold, 1)}B` : '';
      const rows = [
        li('지급준비금', '시장 실제 가용 유동성', fmtBT(g(H.res).cur), delta(g(H.res).delta, 1, 'B', '주간')),
        li('TGA 재무부 금고', `높을수록 시장 악재 · ${t.src === 'DTS' ? '재무부 일별' : 'H.4.1'} ${md(t.date)}`, fmtBT(t.cur), delta(t.d1, 1, 'B', t.src === 'DTS' ? '전 영업일' : '주간')),
        li('ON RRP 잔고', '유동성 스펀지 · H.4.1', fmtBT(g(H.rrp).cur), delta(g(H.rrp).delta, 1, 'B', '주간')),
        li('총 유동성 버퍼', '지준금+RRP 합산', fmtBT(g(H.buf).cur), delta(g(H.buf).delta, 1, 'B', '주간')),
        H.ta ? li('연준 총자산 (WALCL)', [H.ta.date ? md(H.ta.date) + ' 기준' : '', regimeTxt].filter(Boolean).join(' · '), fmtBT(H.ta.cur), delta(H.ta.delta, 1, 'B', '주간')) : '',
        H.loans ? li('긴급대출 (Loans)', isNum(H.loans.cur) && H.loans.cur > 50 ? `연준 대출 창구 ${badge('$50B 초과', 'bad')}` : '연준 대출 창구 · $50B 넘으면 주의', fmtBT(H.loans.cur), delta(H.loans.delta, 1, 'B', '주간')) : '',
      ].join('');
      const LC = { res: 'var(--s1)', rrp: 'var(--s4)', tga: 'var(--s2)', curr: 'var(--s3)', other: 'var(--t4)' };
      const liab = H.liab.length ? `<div class="label mt16">부채 구성 · 총 ${fmtBT(H.liabTotal)}</div>
        <div class="segbar" role="img" aria-label="부채 구성: ${H.liab.map(b => `${b.label} ${b.pct.toFixed(0)}%`).join(', ')}">${H.liab.map(b => `<span style="flex:${b.pct.toFixed(1)};background:${LC[b.k]}"></span>`).join('')}</div>
        <div class="legend mt8" aria-hidden="true">${H.liab.map(b => `<span><i class="bk" style="background:${LC[b.k]}"></i>${b.label} <b>${b.pct.toFixed(0)}%</b></span>`).join('')}</div>
        ${H.liabTgaDts ? `<p class="xs muted mt8">부채 구성의 TGA는 재무부 일별(DTS) ${md(H.tgaDate)} 값, 나머지는 H.4.1 ${md(H.date)} 값이에요.</p>` : ''}` : '';
      const h41Card = `<div class="card">
        <div class="card-hd"><div><h3>H.4.1 연준 상태 진단</h3><div class="sub">주간 · ${H.date ? fKMD(H.date) + ' 발표' : '발표일 미상'}</div></div><div class="r">${badge(H.status.text, H.status.lv)}${infoBtn('h41')}</div></div>
        ${anomaly}<div class="list">${rows}</div>${liab}
      </div>`;

      /* S4: 드레인 4주 예측 */
      let drainCard = '';
      if (dr.weeks.length) {
        // 같은 값이 이어지는 주를 묶어 한 문장으로: '1주차는 +$26.2B 공급, 2~4주차는 매주 −$3.8B씩 흡수될 것으로 봐요.'
        const grp = [];
        dr.weeks.forEach(w => { const l = grp[grp.length - 1]; if (l && l.net === w.net) l.to = w.wk; else grp.push({ from: w.wk, to: w.wk, net: w.net }); });
        const phr = grp.filter(x => isNum(x.net)).map((x, i, a) => {
          const one = x.from === x.to, verb = x.net > 0 ? '공급' : x.net < 0 ? '흡수' : '변화 없음';
          const amt = x.net === 0 ? '' : one ? `<b>${sB(x.net)}</b> ` : `매주 <b>${sB(x.net)}</b>씩 `;
          return `${one ? x.from : x.from + '~' + x.to}주차는 ${amt}${verb}${i === a.length - 1 ? (x.net === 0 ? '일' : '될') + ' 것으로 봐요.' : ','}`;
        }).join(' ');
        const W = dr.weeks;
        CH['liq-fed-drain'] = () => ({ type: 'bar', aria: '유동성 드레인 4주 예측, 주차별 순 변화', labels: W.map(w => `${w.wk}주차`), fmt: v => sB(v), axisFmt: v => (v < 0 ? MINUS : '') + Math.abs(+v.toFixed(1)) + 'B', height: 150, signColor: true, signLegend: ['공급 (+)', '흡수 (−)'], xTicks: 4, tipFmt: l => { const w = W.find(x => `${x.wk}주차` === l); return w ? `${l} · ${range(w.dateRange)}` : l; },
          series: [{ name: '순 변화', color: SER[0], data: W.map(w => w.net) }],
          extraRows: [['정부 지출', 'gov'], ['T-Bill 흡수', 'bill'], ['장기채 결제', 'coupon'], ['QT 롤오프', 'qt']].map(([n, k]) => ({ name: n, data: W.map(w => w.comp[k]) })) });
        const trow = (name, k, bold) => `<tr><td><span class="nm"${bold ? '' : ' style="font-weight:500"'}>${name}</span></td>${W.map(w => `<td${bold ? ' class="strong"' : ''}>${sB(k ? w.comp[k] : w.net)}</td>`).join('')}</tr>`;
        const basis = W.map(w => {
          const mt = w.meta || {};
          const line1 = [isNum(mt.weeklyNet) ? `QRA 주간 순발행 $${nf(mt.weeklyNet, 1)}B${mt.qraSource ? ` (${esc(mt.qraSource)})` : ''}` : '', isNum(mt.billRatio) && isNum(mt.couponRatio) ? `Bill ${nf(mt.billRatio, 0)}% / Coupon ${nf(mt.couponRatio, 0)}%` : '', isNum(mt.tgaGap) && isNum(mt.tgaTarget) ? `TGA 목표 $${nf(mt.tgaTarget, 0)}B까지 ${sB(mt.tgaGap)}${isNum(mt.remainingWeeks) ? ` · 남은 ${mt.remainingWeeks}주` : ''}` : ''].filter(Boolean).join(' · ');
          const auc = w.auctions.length ? '경매(총발행): ' + w.auctions.map(a => `${esc(termKo(a.label))} ${isNum(a.gross) && a.gross > 0 ? '$' + a.gross.toFixed(0) + 'B' : '발표 전'}`).join(', ') : '';
          return `<div class="mt12"><div class="label">${w.wk}주차 · ${range(w.dateRange)}${w.danger ? ' ' + badge('위험 구간', 'bad') : ''}</div>${line1 ? `<div class="small mt4">${line1}</div>` : ''}${auc ? `<div class="small muted mt4">${auc}</div>` : ''}</div>`;
        }).join('');
        const rrpTxt = dr.rrpBn == null ? '—' : '$' + dr.rrpBn.toFixed(dr.rrpBn < 10 ? 1 : 0) + 'B';
        drainCard = `<div class="card">
          <div class="card-hd"><div><h3>유동성 드레인 4주 예측</h3><div class="sub">추정 시나리오 · ${range(W[0].dateRange.split('~')[0] + '~' + (W[W.length - 1].dateRange.split('~')[1] || ''))}</div></div><div class="r">${badge(dr.hasAlert ? '위험 구간' : '정상', dr.hasAlert ? 'bad' : 'good')}${infoBtn('drain')}</div></div>
          ${phr ? `<p class="small" style="color:var(--t2)">${phr}</p>` : ''}
          ${dr.danger.map(w => `<div class="inbox mt8"><div class="row" style="gap:8px;flex-wrap:wrap">${badge('위험 구간', 'bad')}<span class="small">${w.wk}주차 (${range(w.dateRange)}): 순 유동성 흡수 <b>$${nf(w.netDrain, 1)}B</b></span></div></div>`).join('')}
          ${chartBox('liq-fed-drain')}
          <div class="tbl-wrap mt12"><table class="tbl"><thead><tr><th>구성 (주당)</th>${W.map(w => `<th>${w.wk}주차</th>`).join('')}</tr></thead><tbody>
            ${trow('정부 지출', 'gov')}${trow('T-Bill 흡수', 'bill')}${trow('장기채 결제', 'coupon')}${trow('QT 롤오프', 'qt')}${trow('순 변화', null, true)}
          </tbody></table></div>
          ${dr.billWeightLabel ? `<p class="xs muted mt8">ON RRP ${rrpTxt}(드레인 모델 입력값) 반영 → T-Bill 흡수 가중치 ${esc(dr.billWeightLabel)}</p>` : ''}
          <details class="more-d"><summary>주차별 근거</summary><div class="d-body">${basis}</div></details>
          <p class="xs muted mt8">추정 시나리오예요. 실제 결제액·QT 규모와 다를 수 있어요.</p>
        </div>`;
      } else drainCard = `<div class="card"><div class="card-hd"><div><h3>유동성 드레인 4주 예측</h3></div><div class="r">${infoBtn('drain')}</div></div><div class="empty">예측 데이터를 받지 못했어요</div></div>`;

      /* S2: TGA 감시 */
      if (t.series.length > 1) {
        CH['liq-fed-tga'] = () => ({ aria: 'TGA 잔고 추이', labels: t.series.map(o => o.date), xFmt: fMD, tipFmt: fD, fmt: v => '$' + v.toFixed(1) + 'B', area: true, height: 190,
          series: [{ name: 'TGA 잔고', color: SER[0], data: t.series.map(o => o.value) }], note: `${t.seriesSrc} 값이에요. 채워지면 시장에 악재, 줄면 호재예요.` });
      }
      const I = f.issue;
      const tgaCard = `<div class="card">
        <div class="card-hd"><div><h3>TGA 주간 유동성 감시</h3><div class="sub">${t.src === 'DTS' ? '재무부 DTS(일별)' : 'H.4.1(주간)'} + H.4.1 · ${t.date ? fKMD(t.date) + ' 기준' : '기준일 미상'}</div></div></div>
        <div class="row wrap" style="gap:8px;align-items:baseline"><span class="value">${usd1(t.cur)}</span>${badge(t.state, t.lv)}</div>
        <div class="row wrap mt4" style="gap:12px">${delta(t.d1, 1, 'B', t.src === 'DTS' ? '전 영업일' : '주간(H.4.1)')}${delta(t.wk, 1, 'B', '5영업일')}</div>
        ${t.unified && t.was && isNum(t.was.cur) ? `<p class="xs muted mt4">원본 H.4.1 카드 값(${md(t.was.date)} ${usd1(t.was.cur)})보다 새 재무부 일별 값이 있어 그 값으로 맞췄어요.</p>` : ''}
        ${t.hint ? `<p class="small mt8" style="color:var(--t2)">${t.hint}</p>` : ''}
        ${t.series.length > 1 ? chartBox('liq-fed-tga') : ''}
        <p class="xs muted mt8">경보 기준(증가만): 전 영업일 +$15B 주의 · +$40B 경고, 5영업일 +$25B 주의 · +$60B 경고</p>
        <div class="divider"></div>
        <div class="row between" style="align-items:flex-start"><div><div class="label">국채 순발행 모멘텀</div><div class="xs muted">연준 보유 국채 주간 변화 (H.4.1 대용)${I.date ? ' · ' + md(I.date) : ''}</div></div>
          <div class="endcol" style="width:auto"><div class="strong">${sB(I.delta)}</div>${badge(I.state, I.lv)}</div></div>
        ${I.hint ? `<p class="xs muted mt8">${I.hint}</p>` : ''}
      </div>`;

      /* SOMA 만기 절벽 */
      if (f.hasSoma) {
        CH['liq-fed-soma'] = () => ({ type: 'bar', aria: 'SOMA 보유 국채 만기 분포', labels: f.soma.map(b => b.label), fmt: v => usdB(v, 1), height: 170, xTicks: 6, axisFmt: v => (v / 1000).toFixed(1) + 'T', tableHead: '만기',
          series: [{ name: '보유액', color: SER[0], data: f.soma.map(b => b.v) }] });
      }
      const somaCard = `<div class="card">
        <div class="card-hd"><div><h3>SOMA 만기 절벽</h3><div class="sub">연준 보유 국채의 남은 만기별 금액${H.date ? ' · H.4.1 ' + md(H.date) : ''}</div></div></div>
        ${f.hasSoma ? `<p class="small" style="color:var(--t2)">만기가 돌아온 국채를 다시 사지 않으면(QT 롤오프) 그만큼 시장 유동성이 줄어요. 1년 안에 만기인 물량은 <b>${usdB(f.within1y)}</b>예요.</p>${chartBox('liq-fed-soma')}`
          : '<div class="empty">만기 데이터를 아직 받지 못했어요</div>'}
      </div>`;

      /* S3: 재무부 발행 스케줄 */
      const S = f.settle, pending = S.filter(x => x.amt == null).length;
      const sItem = x => `<div class="li" style="min-height:44px;padding:9px 0"><div class="main"><div class="ttl" style="font-size:15px">${esc(x.name)}</div>${x.auction ? `<div class="desc">${md(x.auction)} 경매</div>` : ''}</div><span class="small muted">${md(x.issue)} 결제</span><div class="end strong" style="min-width:64px">${x.amt != null ? '$' + x.amt.toFixed(0) + 'B' : '<span class="muted" style="font-weight:500">발표 전</span>'}</div></div>`;
      const qraTop = q ? `<div class="grid g2"><div class="inbox"><div class="label">순차입 목표</div><div class="strong" style="font-size:18px">${isNum(q.net) ? '$' + nf(q.net, 0) + 'B' : '—'}</div></div><div class="inbox"><div class="label">분기말 TGA 목표</div><div class="strong" style="font-size:18px">${isNum(q.tgaTarget) ? '$' + nf(q.tgaTarget, 0) + 'B' : '—'}</div></div></div>
        <p class="xs muted mt8">${q.appliedBy === 'manual' ? '수동 반영' : '재무부 원문 검증 후 자동 반영'}${q.appliedAt ? ' · ' + fD(q.appliedAt) : ''}</p>
        ${q.others.length ? `<p class="small muted mt4">${q.others.map(o => `다음 분기(${qKo(o.quarter)}) 예상: 순차입 ${isNum(o.net) ? '$' + nf(o.net, 0) + 'B' : '—'} · 분기말 현금 ${isNum(o.cash) ? '$' + nf(o.cash, 0) + 'B' : '—'}`).join('<br>')}</p>` : ''}
        ${safeUrl(q.srcUrl) || safeUrl(q.pdfUrl) ? `<div class="row mt8" style="gap:8px">${safeUrl(q.srcUrl) ? `<a class="btn-sm" href="${esc(safeUrl(q.srcUrl))}" target="_blank" rel="noopener">보도자료</a>` : ''}${safeUrl(q.pdfUrl) ? `<a class="btn-sm" href="${esc(safeUrl(q.pdfUrl))}" target="_blank" rel="noopener">PDF</a>` : ''}</div>` : ''}
        ${q.quote ? `<details class="more-d"><summary>원문 근거</summary><div class="d-body"><p class="small" lang="en">${esc(q.quote)}</p></div></details>` : ''}`
        : '<div class="empty">QRA 데이터가 없어요 — 다음 자동 점검에서 갱신돼요</div>';
      const qraCard = `<div class="card">
        <div class="card-hd"><div><h3>재무부 발행 스케줄</h3><div class="sub">${q ? `${qKo(q.quarter)} QRA${q.announced ? ' · ' + md(q.announced) + ' 발표' : ''}` : 'QRA'}</div></div><div class="r">${q ? badge(q.match ? '이번 분기' : '다른 분기', q.match ? 'good' : 'warn') : ''}${infoBtn('qra')}</div></div>
        ${qraTop}
        <div class="label mt16">다가오는 경매 결제 (총발행액)</div>
        ${S.length ? `<div class="list">${S.slice(0, 6).map(sItem).join('')}</div>
        ${S.length > 6 ? `<details class="more-d"><summary>나머지 ${S.length - 6}건</summary><div class="d-body"><div class="list">${S.slice(6).map(sItem).join('')}</div></div></details>` : ''}
        ${pending ? `<p class="xs muted mt8">‘발표 전’ ${pending}건은 재무부가 아직 발행 금액을 공지하지 않은 경매예요.</p>` : ''}` : '<div class="empty">예정된 결제가 없어요</div>'}
      </div>`;

      const body = `${banner}<div class="grid g2 stack-m" style="align-items:start">
        <div class="col">${h41Card}${drainCard}</div>
        <div class="col">${tgaCard}${somaCard}${qraCard}</div>
      </div>`;
      return { sum, body, asOf: f.asOf, partial: !H.res || !isNum(t.cur) };
    },
  });

  /* ---------- 국채 금리 ---------- */
  sections.push({
    id: 'liq-rates', nav: '국채 금리', title: '국채 금리', info: 'rates',
    needs: ['liq'], optional: ['yieldsHist'], freq: 'daily',
    build(src) {
      const m = MT.model.rates(src);
      const sp = [m.s2_10, m.s3m_10].filter(Boolean);
      const allOk = sp.length && sp.every(x => x.status === '정상');
      const inv = sp.filter(x => x.status === '역전');
      const sum = allOk ? '장단기 금리차는 <b>둘 다 플러스(정상)</b>예요.'
        : inv.length ? `<b>${inv.map(x => x.label).join('·')}</b> 금리차가 <b>역전</b>돼 있어요. 경기 둔화 신호로 읽혀요.`
        : sp.some(x => x.status === '경고') ? '금리차가 막 마이너스로 내려갔어요. <b>역전으로 굳는지</b> 지켜볼 때예요.'
        : '장단기 금리차 신호가 뚜렷하지 않아요.';

      // 원본 기간: 6M(126)·1Y(252)·2Y(504, 기본)·3Y(756) — 데이터 길이를 넘는 기간은 뺀다
      let periods = null, def = null;
      if (m.yh) {
        const P = [['6M', 126], ['1Y', 252], ['2Y', 504], ['3Y', 756]];
        const n = m.yh.labels.length;
        periods = P.filter((p, i) => i === 0 || n > P[i - 1][1]).map(p => p[0]);
        def = periods.includes('2Y') ? '2Y' : periods[periods.length - 1];
        const days = Object.fromEntries(P);
        CH['liq-rates-yields'] = () => {
          const k = days[chartState['liq-rates-yields'] || def] || 252;
          const L = last(m.yh.labels, k);
          return { aria: '미 국채 2·5·10·30년물 금리 추이', labels: L, xFmt: fShort, tipFmt: fD, fmt: v => v.toFixed(2) + '%', axisFmt: v => v.toFixed(1), height: 220,
            series: [['dgs2', '2년물'], ['dgs5', '5년물'], ['dgs10', '10년물'], ['dgs30', '30년물']].map(([key, nm], i) => ({ name: nm, color: SER[i], data: last(m.yh[key], k) })) };
        };
      }
      const spreadCfg = (x, key) => {
        CH[key] = () => {
          const h = x.hist.filter(d => d.date >= new Date(Date.now() - 5 * 365.25 * 864e5).toISOString().slice(0, 10));
          const t = thin(h, 120);
          return { aria: `${x.label} 금리차 5년 추이`, labels: t.map(d => d.date), xFmt: fShort, tipFmt: fD, fmt: v => signed(v, 0, 'bp'), axisFmt: v => signed(v, 0, ''), zero: true, height: 110, xTicks: 3,
            series: [{ name: x.label, color: SER[0], data: t.map(d => d.bp) }], note: h.length > 120 ? SAMPLED : '' };
        };
        return `<div class="card"><div class="row between"><span class="label">${esc(x.label)} · ${esc(x.sub)}</span>${badge(x.status, x.lv)}</div>
          <div class="value mt4">${x.bp == null ? '—' : signed(x.bp, 1, '')}<span class="u">bp</span></div>
          <div class="small muted">10일 평균 ${x.avg10 == null ? '—' : signed(x.avg10, 1, 'bp')} · ${x.lastCross ? '최근 정상화 ' + esc(fD(x.lastCross)) : '정상화 이력 없음'}</div>
          ${chartBox(key)}</div>`;
      };
      const body = `
        <div class="grid g2 g4">${m.tenors.map(t => `<div class="card tight"><div class="label">${t.name}</div><div class="value" style="font-size:22px">${t.v == null ? '—' : t.v.toFixed(2)}<span class="u">%</span></div>${delta(t.d, 2, '%p', '전일')}</div>`).join('')}</div>
        ${m.yh ? `<div class="card mt12"><div class="card-hd"><div><h3>국채 금리 추이</h3><div class="sub">2·5·10·30년물 · ${esc(fD(m.yh.labels[0]))} ~ ${esc(fD(m.yh.labels[m.yh.labels.length - 1]))}</div></div></div>${chartBox('liq-rates-yields', { periods, def })}</div>` : ''}
        <div class="grid g2 stack-m mt12">${m.s2_10 ? spreadCfg(m.s2_10, 'liq-rates-s210') : ''}${m.s3m_10 ? spreadCfg(m.s3m_10, 'liq-rates-s3m10') : ''}</div>`;
      return { sum, body, asOf: m.asOf };
    },
  });

  /* ---------- ? 설명 ---------- */
  const G = (lv, t, d) => `<div class="guide"><span class="badge ${lv}"><i aria-hidden="true"></i>${t}</span><span>${d}</span></div>`;
  Object.assign(MT.info, {
    nl: { t: '순유동성 모멘텀', b: `<p>연준 대차대조표에서 재무부 현금(TGA)과 역레포(ON RRP)가 묶어 둔 돈을 빼, <b>실제 민간 시장에 풀린 유동성</b>을 재요. 지금 값을 직전 4주 평균과 비교해요.</p>
      <p class="mt8 small muted">순유동성 = 연준 자산 − TGA − ON RRP · 점수 = (현재 − 직전 4주 평균) ÷ |평균| × 100</p>
      <div class="mt12">${G('good', '0 초과', '유동성이 평균보다 풍부 — 위험자산에 우호적(Risk-On)')}${G('bad', '0 미만', '유동성이 평균 이하 — 방어 포지션 유효(Risk-Off)')}${G('neu', '±0.5% 이내', '중립(노이즈) 구간으로 보는 걸 권해요. +0.5% 초과·−0.5% 미만이면 확실한 신호예요.')}</div>
      <p class="mt8 small muted">연준 자산은 H.4.1(주간), TGA는 재무부 일별 자료(DTS), ON RRP는 FRED 일별 값을 써서 기준일이 서로 달라요.</p>` },
    div: { t: '시장 괴리 추적기', b: `<p>순유동성 점수(선행)와 S&amp;P 500 4주 변화(후행)의 부호를 비교해 네 국면으로 나눠요. S&amp;P 500 4주 변화 = (SPY 종가 − 20거래일 전 종가) ÷ 20거래일 전 × 100.</p>
      <div class="mt12">${G('bad', '약세 괴리', 'NL↓ · S&amp;P↑ — 유동성 없는 랠리, 급락 위험')}${G('warn', '강세 괴리', 'NL↑ · S&amp;P↓ — 유동성 선행 유입, 매수 셋업')}${G('good', '정상 랠리', 'NL↑ · S&amp;P↑ — 유동성 기반 건강한 상승')}${G('neu', '정상 하락', 'NL↓ · S&amp;P↓ — 유동성 축소에 따른 조정, 관망')}</div>
      <p class="mt8 small muted">괴리 뒤 3~8주 안에 전환점이 나타나는 경향이 있어요. 연준 자산은 주간 발표라 최대 7일 시차가 있고, FOMC·CPI 같은 이벤트 구간에는 잡음이 생길 수 있어요.</p>` },
    fcst: { t: '순유동성 1~4주 예측', b: `<p>지금 순유동성에 앞으로 4주의 예상 드레인(국채 결제·QT·정부 지출)을 누적해 미래 순유동성을 만들고, 이동 4주 평균과 비교해 점수를 추정해요. 이동 평균은 이전 실제값과 앞선 주 예측값을 섞어 만들어요.</p>
      <p class="mt8">신뢰도는 1주 뒤 높음 → 2주 뒤 중간 → 3~4주 뒤 낮음(참고용)이에요. 드레인 예측 오차, QRA 변경, 연준의 임시 조치는 반영하지 못해요.</p>
      <p class="mt8 small muted">주간 변화의 −는 순유동성 감소(흡수), +는 증가(공급)예요. 방향성 참고용이며 투자 판단 근거가 아니에요.</p>` },
    mmf: { t: 'MMF 자금 이동 국면', b: `<p>MMF 잔고만이 아니라 <b>돈이 어디서 와서 어디로 가는지</b> 봐요. MMF·은행 예금은 4주 변화, RRP는 5영업일 변화로 방향을 판단해요.</p>
      <div class="mt12">${G('bad', '예금 이탈 심화', 'MMF↑ · 은행예금↓, 비율 1.5배 초과 — 신용 경색 우려')}${G('warn', '조용한 뱅크런', 'MMF↑ · 은행예금↓, 비율 1.5배 이하 — 은행→MMF 유출 초기')}${G('good', '건강한 자금 대기', 'MMF↑ · 은행예금↑(또는 그대로) — 시장 재진입 대기 자금')}${G('good', '진짜 랠리', 'MMF↓ · RRP↓ — 실질 유동성 팽창')}${G('warn', '가짜 랠리 주의', 'MMF↓ · RRP↑(또는 그대로) — 기존 자금 재분배, 급락 주의')}</div>` },
    repo: { t: '민간 레포 유입 국면', b: `<p>연준 역레포(RRP)에 묶여 있던 돈이 실제로 민간 단기자금시장(레포·T-Bill)으로 옮겨 가는지 봐요. RRP 잔고와 SOFR 거래량의 5영업일 변화로 판정해요.</p>
      <div class="mt12">${G('good', '정상 유입', 'RRP↓ · SOFR 거래량↑ — 연준 금고에서 빠진 돈이 민간 레포로 이어지는 가장 좋은 상태')}${G('warn', '분산 및 대기', 'RRP↓ · SOFR 거래량↓ — T-Bill 매입이나 관망 성격의 이동')}${G('bad', '유동성 파킹', 'RRP↑ — SOFR 거래량과 무관하게 연준 금고로 다시 들어가는 수축 국면')}</div>
      <p class="mt12 small muted">RRP 잔고가 이미 $0에 가까우면 파킹의 의미가 약해져요. SOFR 거래량은 절대 수준($2~3T는 정상)보다 방향이 중요해요.</p>` },
    h41: { t: 'H.4.1 연준 상태 진단', b: `<p>매주 목요일 발표되는 연준 대차대조표(H.4.1)로 지급준비금, TGA, ON RRP, 긴급대출을 점검해요. TGA는 높을수록 시장 유동성에 악재예요.</p>
      <div class="mt12">${G('good', '지준금 여유', '지급준비금 $3T 이상')}${G('warn', '지준금 주의', '$2.5T 이상 $3T 미만')}${G('bad', '지준금 위험', '$2.5T 미만')}${G('warn', '총자산 증가 주의', 'QT 국면인데 총자산이 소폭 늘었어요')}${G('bad', '경색 경고', '총자산이 국면별 경보 기준을 넘어 급증 — 긴급대출이 함께 늘면 은행권 스트레스 신호')}</div>
      <p class="mt8 small muted">긴축(QT)·완화(QE) 국면은 최근 13주 평균 총자산 변화로 나눠요. 이번 주 변화가 경보 기준 안이면 이상 없음으로 봐요. TGA는 재무부 일별 자료(DTS)가 있으면 그 값을 써요.</p>` },
    drain: { t: '유동성 드레인 4주 예측', b: `<p>예정된 국채 결제(T-Bill·장기채), 양적긴축(QT) 롤오프, 정부 지출로 앞으로 4주 동안 시장에서 빠져나가거나 들어올 유동성을 추정해요.</p>
      <p class="mt8">+는 공급(유동성 증가), −는 흡수(유동성 감소)예요. ON RRP 잔고가 넉넉하면 T-Bill 발행은 RRP 자금으로 메워져 충격이 작고, RRP가 바닥이면 장기채와 같은 충격으로 계산해요(T-Bill 흡수 가중치).</p>
      <p class="mt8 small muted">추정 시나리오이며 실제 결제액·QT 규모와 다를 수 있어요.</p>` },
    qra: { t: '재무부 발행 스케줄', b: `<p>재무부 분기 차입 계획(QRA)의 순차입·분기말 TGA 목표와 앞으로 결제될 국채 경매 금액이에요. 결제일에 시장 현금이 재무부로 빠져나가요.</p>
      <p class="mt8 small muted">QRA는 재무부 원문을 검증한 뒤 원본 사이트에 반영돼요. 아직 발행 금액이 공지되지 않은 경매는 ‘발표 전’으로 보여 줘요.</p>` },
    rates: { t: '국채 금리와 금리차', b: `<div class="guide"><b>2s10s</b><span>10년물 − 2년물. 시장 심리를 보여 줘요. 마이너스(역전)는 경기 침체 6~18개월 선행 신호로 읽혀요.</span></div><div class="guide"><b>3m10y</b><span>10년물 − 3개월물. 뉴욕 연준이 공식 침체 확률 모델에 쓰는 스프레드예요. 역전이 길수록 신호가 강해요.</span></div><div class="guide"><b>신호</b><span>정상: 현재·10일 평균 모두 플러스 · 경고: 현재만 마이너스 · 역전: 둘 다 마이너스</span></div>` },
  });

  MT.tabs.liq = { sections };
})();
