/* =========================================================
   tabs/real.js — 실물·물가 탭 화면
   섹션 계약은 js/app.js 머리말 참고. 계산은 MT.model.* (js/model/real.js) 에서만 한다.
   ========================================================= */
(function () {
  const sections = [];
  const fYM = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}년 ${+m[2]}월` : ''; };
  /** 받침 유무로 을/를 */
  const eul = w => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '을' : '를'; };
  const names = (arr, max = 3) => arr.length <= max ? arr.join('·') : arr.slice(0, max).join('·') + ' 등';
  const ext = (href, text) => { const u = safeUrl(href); return u ? `<a class="chip" style="background:var(--fill)" href="${esc(u)}" target="_blank" rel="noopener">${esc(text)} ↗</a>` : ''; };

  /* ---------- 성장 ---------- */
  sections.push({
    id: 'real-growth', nav: '성장', title: '성장', info: 'gdp',
    needs: ['t2'], freq: 'monthly',
    build(src) {
      const m = MT.model.growth(src);
      const g = m.gdp;
      const dir = r => !r || r.cur == null ? null : r.cur > 0 ? '확장' : r.cur < 0 ? '수축' : '보합';
      const md = dir(m.mfg), sd = dir(m.svc);
      const sum = (g.v != null ? `애틀랜타 연준은 ${g.qtr ? esc(g.qtr) + ' ' : '이번 분기 '}성장률을 <b>연 ${g.v.toFixed(1)}%</b>로 보고 있어요.` : 'GDPNow 추정치를 받지 못했어요.')
        + (md && sd ? ` 지역 연준 심리는 제조업 <b>${md}</b>, 서비스업 <b>${sd}</b> 쪽이에요.` : '');

      const comps = g.comps.length ? `<div class="divider"></div><div class="label">기여도 분해</div>
        <div class="mt4">${g.comps.map(c => `<div class="hb" style="grid-template-columns:minmax(84px,auto) 1fr 64px"><span class="nm" style="font-size:14px">${esc(c.label)}</span>
          <span class="bar" aria-hidden="true"><b style="left:0;width:${c.pct}%;background:${c.v >= 0 ? 'var(--pos)' : 'var(--neg)'};border-radius:0 4px 4px 0"></b></span>
          <span class="v" style="font-size:14px">${signed(c.v, 2, '%p')}</span></div>`).join('')}</div>
        <p class="xs muted mt4">막대 길이는 기여도 절댓값 비중이에요. 진한 막대는 플러스, 옅은 막대는 마이너스예요.</p>
        ${g.warn ? `<div class="inbox mt8 row" style="gap:8px">${badge('성장 질 경고', 'warn')}<span class="small">${esc(g.warnReason)} 기여도가 너무 커요. 소비·투자 부진에 기대는 성장이에요.</span></div>` : ''}` : '';

      const gdpCard = `<div class="card"><div class="card-hd"><div><h3>GDPNow</h3><div class="sub">애틀랜타 연준${g.asOf ? ' · ' + esc(fKMD(g.asOf)) + ' 갱신' : ''}</div></div><div class="r">${infoBtn('gdp')}</div></div>
        <div class="grid g2 stack-m" style="gap:20px;align-items:start">
          <div><div class="row" style="gap:10px;align-items:baseline"><span class="hero-num">${g.v == null ? '—' : g.v.toFixed(1)}<span style="font-size:24px">%</span></span>${badge(g.st, g.lv)}</div>
            <p class="small muted mt4">연율 환산 실질 GDP 성장률 추정${g.qtr ? ' · ' + esc(g.qtr) : ''}</p>
            <div class="mt4">${g.delta != null ? delta(g.delta, 2, '%p', '이전 추정치 대비') : '<span class="small muted">이전 추정치와 비교할 수 없어요</span>'}</div>
            ${comps}
            <div class="row wrap mt16" style="gap:8px">${ext('https://www.atlantafed.org/research-and-data/data/gdpnow', 'GDPNow 원본')}${ext('https://tradingeconomics.com/united-states/business-confidence', 'ISM 제조업 PMI')}${ext('https://tradingeconomics.com/united-states/non-manufacturing-pmi', 'ISM 서비스업 PMI')}</div></div>
          <div><div class="label">해석 가이드</div><div class="mt4">${GDP_GUIDE}</div></div>
        </div></div>`;

      const regCard = (r, key, title, info) => {
        if (!r) return `<div class="card"><div class="card-hd"><div><h3>${title}</h3></div></div>${missing('지역 연준 지수')}</div>`;
        CH[key] = () => r.labels.length ? {
          aria: `${title}, 복합 평균과 지역별 추이`, labels: r.labels, xFmt: fShort, tipFmt: fM, fmt: v => signed(v, 1, ''), axisFmt: v => signed(v, 0, ''), zero: true, height: 200,
          series: [{ name: '복합 평균', color: SER[0], data: r.composite }].concat(r.series.map((s, i) => ({ name: s.name, color: SER[i + 1] || 'var(--t4)', op: .55, data: s.data }))),
        } : null;
        const avgTxt = r.avgOk ? `평균은 ${esc(r.used.join('·'))} ${r.used.length}곳` : `복합 평균(${esc(r.count)}개 지수) · 지역별 ${esc(r.used.join('·'))}`;
        return `<div class="card"><div class="card-hd"><div><h3>${title}</h3><div class="sub">${r.asOf ? esc(fYM(r.asOf)) + ' · ' : ''}${avgTxt}</div></div>${info ? `<div class="r">${infoBtn(info)}</div>` : ''}</div>
          <div class="row wrap" style="gap:8px;align-items:center"><span class="value">${r.cur == null ? '—' : signed(r.cur, 1, '')}</span>${delta(r.delta, 1, '', '전월 대비')}${badge(r.sig, r.lv)}</div>
          ${r.sigDesc ? `<div class="small muted mt4">${esc(r.sigDesc)}</div>` : ''}
          ${r.dropped.length ? `<div class="small muted mt4">원본 설명에 있는 ${esc(r.dropped.join('·'))} 지수는 받은 데이터에 없어 평균에서 빠져 있어요.</div>` : ''}
          ${chartBox(key)}</div>`;
      };
      // 화면 설명(? 버튼)도 실제로 평균한 지역에 맞춘다
      if (m.mfg || m.svc) MT.info.mfg = mfgInfo(m.mfg, m.svc);
      const body = `${gdpCard}
        <div class="grid g2 stack-m mt12" style="align-items:start">${regCard(m.mfg, 'real-growth-mfg', '지역 제조업 심리', 'mfg')}${regCard(m.svc, 'real-growth-svc', '지역 서비스업 심리', null)}</div>`;
      return { sum, body, asOf: m.asOf, releasedAt: m.releasedAt, partial: !m.mfg || !m.svc || g.v == null };
    },
  });

  /* ---------- 고용 ---------- */
  sections.push({
    id: 'real-labor', nav: '고용', title: '고용', info: 'labor', asOfFmt: 'month',
    needs: ['t2'], freq: 'monthly',
    build(src) {
      const m = MT.model.labor(src);
      const S = m.stages;
      const bad = S.filter(s => s.lv === 'bad' || s.lv === 'crit'), warn = S.filter(s => s.lv === 'warn'), fail = S.filter(s => s.sig === 'n');
      const flow = m.joltsYoy != null && m.icYoy != null
        ? `구인은 ${m.joltsYoy > 0 ? '늘고' : m.joltsYoy < 0 ? '줄고' : '제자리이고'} 실업수당 청구는 ${m.icYoy > 0 ? '늘었어요' : m.icYoy < 0 ? '줄었어요' : '그대로예요'}. ` : '';
      const sig = bad.length ? `<b>${names(bad.map(s => s.short))}</b>에서 <b>경고 신호</b>가 나왔어요.${warn.length ? ` ${esc(names(warn.map(s => s.short)))}도 지켜봐야 해요.` : ''}`
        : warn.length ? `나머지는 괜찮고 <b>${esc(names(warn.map(s => s.short)))}</b>${warn.length === 1 ? `만 ‘${esc(warn[0].badge)}’` : '는 주의'} 신호예요.`
        : fail.length === S.length ? '고용 지표를 받지 못했어요.' : `5단계 모두 <b>정상</b>이에요.`;
      const sum = flow + sig;
      const when = s => s.asOf ? (s.freq === 'w' ? esc(fKMD(s.asOf)) + ' 주' : esc(fYM(s.asOf))) : '';
      const body = `<div class="card"><div class="card-hd"><div><h3>고용 파이프라인</h3><div class="sub">앞 단계의 변화가 뒤로 번져요</div></div><div class="r">${infoBtn('labor')}</div></div>
        <div class="list lab">${S.map((s, i) => `<div class="li"><span class="ico">${i + 1}</span><div class="main"><div class="ttl">${esc(s.name)}</div><div class="desc">${[when(s), s.sub ? esc(s.sub) : ''].filter(Boolean).join(' · ')}</div><div class="bdg-in">${badge(s.badge, s.lv)}</div></div>
          <div class="end"><div class="strong" style="font-size:17px">${esc(s.main)}</div>${s.heat.v != null ? delta(s.heat.v, s.heat.d, s.heat.unit, s.heat.label) : ''}</div><div class="bdg-r" style="width:96px;text-align:right">${badge(s.badge, s.lv)}</div></div>`).join('')}</div>
      </div>`;
      return { sum, body, asOf: m.asOf, releasedAt: m.releasedAt, partial: fail.length > 0 };
    },
  });

  /* ---------- 소비 ---------- */
  sections.push({
    id: 'real-consumer', nav: '소비', title: '소비', info: 'consumer', asOfFmt: 'month',
    needs: ['t2'], freq: 'monthly',
    build(src) {
      const m = MT.model.consumer(src);
      const { umc, psav, delinq, retail, div } = m;
      const s1 = { red: '심리는 차갑고', yellow: '심리는 식어 가고', green: '심리는 안정적이고' }[umc.sig];
      const body2 = [psav.sig, delinq.sig];
      const s2 = body2.includes('n') ? null : body2.includes('red') ? '체력은 <b>한계</b>에 가까워요' : body2.every(x => x === 'green') ? '체력은 탄탄해요' : '체력은 버티는 중이에요';
      const s3 = { red: '소비는 <b>크게 꺾였어요</b>', yellow: '소비는 <b>잠시 주춤</b>했어요', green: '소비는 <b>실질로 늘었어요</b>' }[retail.sig];
      const s1only = { red: '심리는 차가워요', yellow: '심리는 식어 가요', green: '심리는 안정적이에요' }[umc.sig];
      const sum = (m.divCB ? '<b>가짜 호황 경고</b>가 켜졌어요. ' : '') + [s1 && s2 ? `${s1}, ${s2}.` : s1 ? s1only + '.' : s2 ? s2 + '.' : '', s3 ? s3 + '.' : ''].filter(Boolean).join(' ')
        || '소비 지표를 받지 못했어요.';

      if (umc.series.length) {
        CH['real-consumer-umc'] = () => ({ aria: '미시간 소비자 신뢰 3년 추이', labels: umc.series.map(x => x.date), xFmt: fShort, tipFmt: fM, fmt: v => v.toFixed(1), height: 120, xTicks: 2,
          series: [{ name: '미시간 소비자 신뢰', color: SER[0], data: umc.series.map(x => x.v) }].concat(umc.avg12 != null ? [{ name: '12개월 평균', color: 'var(--t4)', dash: true, w: 1.5, data: umc.series.map(() => umc.avg12) }] : []) });
      }
      if (retail.series.length) {
        CH['real-consumer-retail'] = () => ({ type: 'bar', aria: '실질 핵심 소매판매 월간 변화 1년', labels: retail.series.map(x => x.date), xFmt: fShort, tipFmt: fM, fmt: v => signed(v, 2), height: 120, signColor: true, signLegend: ['증가', '감소'], xTicks: 2,
          series: [{ name: '전월 대비', color: SER[0], data: retail.series.map(x => x.v) }], extraRows: [{ name: '3개월 평균', data: retail.series.map(x => x.m3) }] });
      }
      if (div) {
        CH['real-consumer-div'] = () => ({ aria: '개인 저축률과 신용카드 연체율 5년 추이', labels: div.labels, xFmt: fShort, tipFmt: fM, fmt: v => v.toFixed(2) + '%', axisFmt: v => v.toFixed(0) + '%',
          series: [{ name: '개인 저축률', color: SER[0], data: div.psa }, { name: '신용카드 연체율', color: SER[1], data: div.del }],
          bands: div.ranges.map(([a, b]) => ({ from: a, to: Math.min(b + 1, div.labels.length - 1), lv: 'bad' })), legendBands: div.ranges.length ? [{ lv: 'bad', name: '가위 벌어짐 (저축↓·연체↑)' }] : [],
          note: '연체율은 분기 값이라 계단 모양이에요. 칠한 구간은 저축률 3개월 평균이 내리고 연체율 3개월 평균이 오른 달이에요.' });
      }
      const when = a => a ? esc(fYM(a)) : '';
      const body = `${m.divCB ? `<div class="card" style="margin-bottom:12px"><div class="row" style="gap:10px">${badge('가짜 호황 경고', 'crit')}<span class="small">심리와 체력이 크게 벌어졌어요. 빚으로 버티는 소비가 한계에 닿아, 소매판매가 꺾이고 침체로 갈 위험이 커요.</span></div></div>` : ''}
        <div class="grid g3 gauto">
          <div class="card"><div class="xs strong muted">1단계 · 심리</div><div class="row between mt8"><span class="label">미시간 소비자 신뢰</span>${badge(umc.badge, umc.lv)}</div>
            <div class="value mt4">${umc.cur == null ? '—' : umc.cur.toFixed(1)}</div>${delta(umc.yoy, 1, '%', '전년 대비')}
            <div class="small muted mt4">${[umc.mma3 != null ? `3개월 평균 ${umc.mma3.toFixed(1)}` : '', when(umc.asOf)].filter(Boolean).join(' · ')}</div>${umc.series.length ? chartBox('real-consumer-umc') : ''}</div>
          <div class="card"><div class="xs strong" style="color:var(--blue-t)">2단계 · 체력 (핵심)</div>
            <div class="row between mt8"><span class="label">개인 저축률</span>${badge(psav.badge, psav.lv)}</div>
            <div class="row" style="gap:8px;align-items:baseline"><span class="value">${psav.cur == null ? '—' : psav.cur.toFixed(1) + '%'}</span>${delta(psav.delta, 1, '%p', '전월 대비')}</div>
            <div class="small muted">${[psav.mma3 != null ? `3개월 평균 ${psav.mma3.toFixed(1)}%` : '', when(psav.asOf)].filter(Boolean).join(' · ')}</div>
            <div class="divider"></div>
            <div class="row between"><span class="label">신용카드 연체율</span>${badge(delinq.badge, delinq.lv)}</div>
            <div class="row" style="gap:8px;align-items:baseline"><span class="value">${delinq.cur == null ? '—' : delinq.cur.toFixed(2) + '%'}</span>${delta(delinq.yoyDelta, 2, '%p', '전년 대비')}</div>
            <div class="small muted">${[delinq.prev != null ? `전기 ${delinq.prev.toFixed(2)}%` : '', delinq.asOf ? qLabel(delinq.asOf) : ''].filter(Boolean).join(' · ')}</div></div>
          <div class="card"><div class="xs strong muted">3단계 · 행동</div><div class="row between mt8"><span class="label">실질 핵심 소매판매</span>${badge(retail.badge, retail.lv)}</div>
            <div class="value mt4">${retail.cur == null ? '—' : signed(retail.cur, 2)}</div>${delta(retail.nominal, 2, '%', '명목')}
            <div class="small muted mt4">${[retail.mma3 != null ? `3개월 평균 ${signed(retail.mma3, 2)}` : '', when(retail.asOf)].filter(Boolean).join(' · ')}</div>${retail.series.length ? chartBox('real-consumer-retail') : ''}</div>
        </div>
        <div class="card mt12"><div class="card-hd"><div><h3>저축률 vs 신용카드 연체율</h3><div class="sub">5년 · 저축률은 내리고 연체율은 오르면(가위 벌어짐) 소비 체력 경고</div></div><div class="r">${infoBtn('consumer')}</div></div>
          ${div ? `<div class="small" style="color:var(--t2)">${div.now ? '지금은 <b>가위 벌어짐 구간</b>이에요.' : '지금은 가위 벌어짐 구간이 아니에요.'} 최근 5년 중 ${div.months}개월이 이 구간이었어요.</div>${chartBox('real-consumer-div')}` : missing('5년 시계열')}</div>`;
      const partial = [umc, psav, delinq, retail].some(x => x.sig === 'n') || !div;
      return { sum, body, asOf: m.asOf, releasedAt: m.releasedAt, partial };
    },
  });
  /** 분기 첫 달 'YYYY-MM' → '2026년 3분기' */
  function qLabel(s) { const m = String(s).match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}년 ${Math.floor((+m[2] - 1) / 3) + 1}분기` : ''; }

  /* ---------- 원자재 ---------- */
  sections.push({
    id: 'real-commod', nav: '원자재', title: '원자재', info: 'commod',
    needs: [MT.model.commod.quotesKey], optional: MT.model.commod.chartKeys, freq: 'daily',
    build(src) {
      const m = MT.model.commod(src);
      const P = m.press, E = m.ease;
      const nm = arr => esc(names(arr.map(x => x.name.replace(/\s*\(.*\)$/, ''))));
      const judged = P.length + E.length + m.flat.length;
      const sum = !judged ? '1개월 등락률을 계산할 시세를 받지 못했어요.'
        : P.length && E.length ? `<b>${nm(P)}</b> ${P.length}개는 <b>물가 압력</b>, ${nm(E)} ${E.length}개는 <b>완화</b> 쪽이에요.`
        : P.length ? `<b>${nm(P)}</b> ${P.length}개가 1개월 새 5% 넘게 올라 <b>물가 압력</b> 쪽이에요. 나머지는 중립이에요.`
        : E.length ? `<b>${nm(E)}</b> ${E.length}개가 1개월 새 5% 넘게 내려 <b>물가 부담을 덜고</b> 있어요. 나머지는 중립이에요.`
        : `${judged}개 품목 모두 1개월 등락이 ±5% 안이라 <b>중립</b>이에요.`;
      const px = x => {
        if (x.price == null) return '—';
        const d = x.price < 10 ? 3 : x.price < 100 ? 2 : 1;
        return x.cur === 'USX' ? nf(x.price, d) + '¢' : '$' + nf(x.price, d);   // USX = 센트 표시 선물(밀·대두)
      };
      const body = `<div class="card"><div class="card-hd"><div><h3>원자재 모멘텀</h3><div class="sub">1개월(20거래일) 등락률 기준 · ${m.got}/${m.total}개 시세</div></div><div class="r">${infoBtn('commod')}</div></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>품목</th><th>가격 · 전일</th><th>1개월</th><th>물가 압력</th></tr></thead><tbody>
        ${m.items.map(x => `<tr><td><span class="nm">${esc(x.name)}</span></td><td>${px(x)}<div class="xs">${x.chg1d != null ? delta(x.chg1d, 2, '%') : ''}</div></td>
          <td class="strong">${x.chg1m == null ? '—' : signed(x.chg1m, 1)}</td><td>${x.st ? badge(x.st, x.lv) : '<span class="small muted">—</span>'}</td></tr>`).join('')}
        </tbody></table></div>
        ${m.items.some(x => x.cur === 'USX') ? '<p class="xs muted mt8">밀·대두는 부셸당 센트(¢) 가격이에요.</p>' : ''}
        ${m.partial ? `<p class="xs muted mt4">${m.total - m.got ? `${m.total - m.got}개 품목 시세` : ''}${m.total - m.got && m.total - m.charts ? ', ' : ''}${m.total - m.charts ? `${m.total - m.charts}개 품목 차트` : ''}를 받지 못해 빈칸으로 두었어요.</p>` : ''}</div>`;
      return { sum, body, asOf: m.asOf, partial: m.partial };
    },
  });

  /* ---------- 물가 ---------- */
  sections.push({
    id: 'real-infl', nav: '물가', title: '물가', info: 'infl', asOfFmt: 'month',
    needs: ['liq'], freq: 'monthly',
    build(src) {
      const m = MT.model.infl(src);
      const H = m.heat, C = m.cool, n = m.n;
      const others = m.rows.filter(r => r.trend && r.trend !== '가열');
      const sum = !n ? '물가 지표를 받지 못했어요.'
        : H.length === n ? `물가 지표 ${n}개가 <b>모두 가열</b>되고 있어요.`
        : C.length === n ? `물가 지표 ${n}개가 <b>모두 냉각</b>되고 있어요.`
        : H.length === n - 1 ? `물가 지표 ${n}개 중 <b>${esc(others[0].label)}${eul(others[0].label)} 뺀 ${H.length}개가 가열</b>되고 있어요.`
        : C.length === n - 1 ? `물가 지표 ${n}개 중 <b>${esc(m.rows.filter(r => r.trend && r.trend !== '냉각')[0].label)}${eul(m.rows.filter(r => r.trend && r.trend !== '냉각')[0].label)} 뺀 ${C.length}개가 냉각</b>되고 있어요.`
        : `물가 지표 ${n}개 중 <b>가열 ${H.length}개</b>, 냉각 ${C.length}개${m.sticky.length ? `, 고착 ${m.sticky.length}개` : ''}예요.`;
      const yoy = v => v == null ? '—' : signed(v, 2);
      const rel = r => r.released ? esc(fMD(r.released)) + ' 발표' : r.asOf ? esc(fYM(r.asOf)) : '';
      const sp = m.spread;
      const body = `<div class="card"><div class="card-hd"><div><h3>인플레이션 표</h3><div class="sub">전년 대비 상승률 · 최신 vs 전월${m.asOf ? ' · ' + esc(fYM(m.asOf)) + ' 기준' : ''}</div></div><div class="r">${infoBtn('infl')}</div></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>지표</th><th>최신 YoY</th><th>전월</th><th>추세</th></tr></thead><tbody>
        ${m.rows.map(r => `<tr><td><span class="nm">${esc(r.label)}</span><div class="xs muted">${esc(r.full)}</div></td><td><span class="strong">${yoy(r.cur)}</span><div class="xs muted">${rel(r)}</div></td><td class="muted">${yoy(r.prev)}</td><td>${r.trend ? badge(r.trend, r.lv) : '<span class="small muted">—</span>'}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="inbox mt12 row between" style="gap:12px"><div><div class="label">PPI − CPI 스프레드</div><div class="small" style="color:var(--t2)">${sp.v == null ? missing('PPI·CPI') : esc(sp.note)}</div></div>
          <div style="text-align:right;flex-shrink:0"><div class="strong" style="font-size:18px">${sp.v == null ? '—' : signed(sp.v, 2, '%p')}</div>${sp.st ? badge(sp.st, sp.lv) : ''}</div></div>
      </div>`;
      return { sum, body, asOf: m.asOf, releasedAt: m.releasedAt, partial: n < m.rows.length };
    },
  });

  /* ---------- 기대 인플레이션 ---------- */
  sections.push({
    id: 'real-exp', nav: '기대 인플레이션', title: '기대 인플레이션', info: 'exp',
    needs: ['liq'], freq: 'daily',
    build(src) {
      const m = MT.model.exp(src);
      const rank = { 안정: 0, 주의: 1, 위험: 2 };
      const mk = [m.bei, m.t5].filter(x => x.st);
      const mkt = mk.length ? Math.max(...mk.map(x => rank[x.st])) : null;
      const con = m.mich.st ? rank[m.mich.st] : null;
      const sum = mkt == null && con == null ? '기대 인플레이션 지표를 받지 못했어요.'
        : mkt == null ? (con ? `소비자는 <b>물가를 걱정</b>하고 있어요.` : '소비자 물가 기대는 <b>안정</b>돼 있어요.')
        : con == null ? (mkt ? `채권시장이 <b>물가를 경계</b>하고 있어요.` : '채권시장 물가 기대는 <b>안정</b>돼 있어요.')
        : !mkt && !con ? '채권시장과 소비자 모두 <b>물가 기대가 안정</b>돼 있어요.'
        : !mkt ? '채권시장은 차분한데, <b>소비자는 물가를 걱정</b>하고 있어요.'
        : !con ? '소비자는 차분한데, <b>채권시장이 물가를 경계</b>하고 있어요.'
        : '채권시장과 소비자 <b>모두 물가를 경계</b>하고 있어요.';
      const zm = v => zone(v, Math.min(1.8, v - 0.1), Math.max(3.0, v + 0.1), [2.4, 2.6], ['<2.40', '', '>2.60']);
      const zc = v => zone(v, Math.min(2, v - 0.2), Math.max(6, v + 0.2), [3, 4], ['<3.0', '3~4', '>4.0']);
      const bp = v => v == null ? '—' : signed(v, 1, 'bp');
      const mkCard = (x, label, sub) => `<div class="card"><div class="xs strong muted">스마트 머니 · 일간</div><div class="row between mt8"><span class="label">${label}</span>${badge(x.st, x.lv)}</div>
        <div class="value mt4">${x.v == null ? '—' : x.v.toFixed(2) + '%'}</div><div class="small muted">${sub} · 전일 ${bp(x.d1bp)} · 1개월 ${bp(x.d1m)}</div>${x.v != null ? zm(x.v) : ''}</div>`;
      const mi = m.mich;
      const body = `<div class="grid g3 gauto">
        ${mkCard(m.bei, 'BEI 10년', '10년 TIPS 손익분기')}
        ${mkCard(m.t5, '5Y5Y 선도', '5년 뒤 5년 기대')}
        <div class="card"><div class="xs strong muted">대중 심리 · 월간</div><div class="row between mt8"><span class="label">미시간 1년 기대</span>${badge(mi.st, mi.lv)}</div>
          <div class="value mt4">${mi.v == null ? '—' : mi.v.toFixed(2) + '%'}</div><div class="small muted">${mi.asOf ? esc(fYM(mi.asOf)) + ' · ' : ''}전월 대비 ${bp(mi.prevBp)}</div>${mi.v != null ? zc(mi.v) : ''}</div>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: [m.bei, m.t5, mi].some(x => x.v == null) };
    },
  });

  /* ---------- ? 버튼 설명 ---------- */
  const GDP_GUIDE = `<div class="guide"><span class="badge good"><i></i>2.5% 이상</span><span>건강한 성장 — 연준 긴축 유지 가능성이 커져요</span></div><div class="guide"><span class="badge warn"><i></i>0~2.5%</span><span>둔화 구간 — 피벗(금리 인하) 기대가 커질 수 있어요</span></div><div class="guide"><span class="badge bad"><i></i>0% 미만</span><span>역성장 — 침체 논의가 본격화돼요</span></div><p class="mt12 small muted">추정치의 절대값보다 변화 방향이 중요해요. 연속 하향 조정은 둔화 신호예요.</p>`;
  MT.info.gdp = { t: 'GDPNow 해석', b: `<p>애틀랜타 연준이 GDP 공식 발표(분기 뒤 약 4주) 전에 13개 하위 구성 요소를 실시간 데이터로 추정한 값이에요. 주 2~3회 갱신돼요.</p><div class="mt12">${GDP_GUIDE}</div><p class="mt8 small muted">애틀랜타 연준 페이지에서 구성 요소별 기여도를 볼 수 있어요. 재고 변동 비중이 성장률의 절반을 넘으면 재고가 끌어올린 성장이라 실제 소비·투자는 약할 수 있어요.</p>` };
  function mfgInfo(mfg, svc) {
    const row = (r, nm) => !r ? '' : `<div class="guide"><b>${nm}</b><span>${esc(r.used.join(' · '))} — ${r.used.length}곳 평균${r.dropped.length ? ` (원본 설명에는 ${esc(r.dropped.join('·'))}도 있지만 받은 데이터에 없어 평균에 들어가지 않아요)` : ''}</span></div>`;
    return { t: '지역 연준 제조업·서비스업 지수', b: `<p>ISM PMI는 저작권 제한으로 FRED에서 제공되지 않아, 지역 연준 확산지수의 복합 평균을 대신 써요. ISM과 방향성 상관이 높고 월중에 수시로 발표돼요.</p><div class="mt12">${row(mfg, '제조업')}${row(svc, '서비스업')}</div><p class="mt8 small muted">0보다 크면 확장, 작으면 수축이에요. ISM 원본은 GDPNow 카드의 링크에서 볼 수 있어요.</p>` };
  }
  MT.info.mfg = { t: '지역 연준 제조업·서비스업 지수', b: `<p>ISM PMI는 저작권 제한으로 FRED에서 제공되지 않아, 지역 연준 확산지수의 복합 평균을 대신 써요. ISM과 방향성 상관이 높아요.</p><p class="mt8 small muted">평균에 들어간 지역은 데이터를 받은 뒤 여기에 표시돼요. 0보다 크면 확장, 작으면 수축이에요.</p>` };
  MT.info.labor = { t: '고용 파이프라인', b: `<p>기업이 경기 둔화를 느낀 뒤 실업률이 오르기까지 평균 6~18개월이 걸려요. 앞 단계부터 차례로 봐요.</p>
    <div class="mt12"><div class="guide"><b>1 구인(JOLTS)</b><span>3개월 연속 하락이면 주의 — 기업이 먼저 채용 의지를 잃어요</span></div>
    <div class="guide"><b>2 임시직</b><span>전월보다 줄면 주의, 연속 감소면 해고 전조 — 가장 먼저 자르는 비정규직이에요</span></div>
    <div class="guide"><b>3 실업수당</b><span>4주 평균이 전년보다 5% 이상 늘면 주의, 10% 이상이면 경고</span></div>
    <div class="guide"><b>4 NFP</b><span>3개월 평균 150K 미만이면 둔화 감시, 100K 미만이면 경고</span></div>
    <div class="guide"><b>5 샴 룰</b><span>0.30 이상 경계, 0.50 돌파 시 침체 확정 — 실업률 3개월 평균이 지난 12개월 최저보다 0.5%p 이상 오른 상태예요</span></div></div>
    <p class="mt8 small muted">서킷브레이커: 평균 추세가 괜찮아 보여도 최신 단일 수치가 임계값을 벗어나면 바로 경보해요(실업수당 주간 +15%, NFP 전월 마이너스).</p>` };
  MT.info.consumer = { t: '소비자 건강', b: `<p>미국 GDP의 70%인 소비가 언제 꺾일지 보려고 심리 → 체력 → 행동 3단계를 추적해요. 가장 중요한 건 2단계 ‘체력’이에요.</p>
    <div class="mt12"><div class="guide"><b>1 심리</b><span>미시간 소비자 신뢰. 주가·유가에 바로 반응해서 실물보다 먼저 무너지는 선행 감지기예요</span></div>
    <div class="guide"><b>2 체력</b><span>저축률(연료통)과 신용카드 연체율(빚 한계선)을 함께 봐요</span></div>
    <div class="guide"><b>3 행동</b><span>실질 핵심 소매판매 = 자동차 제외 소매판매 전월비 − CPI 전월비. 물가 착시를 뺀 진짜 소비예요</span></div></div>
    <p class="mt8 small muted">가짜 호황 경고: 심리는 안정인데 저축률과 연체율이 동시에 경고면, 기분은 좋아도 통장과 빚이 한계라는 뜻이에요. 2단계 둘 다 경고일 때 실질 소매판매가 마이너스로 돌면 침체 선행 신호로 가장 먼저 경계해요.</p>` };
  MT.info.commod = { t: '원자재 모멘텀', b: `<p>원자재 가격은 PPI를 거쳐 1~3개월 뒤 CPI로 넘어가요. 급등하면 금리 인하 경로가 막히고, 급락하면 피벗 기대가 빨라져요.</p>
    <p class="mt8 small muted">1개월 등락률 = (현재가 − 20거래일 전 종가) ÷ 20거래일 전 종가 × 100</p>
    <div class="mt12"><div class="guide"><span class="badge bad"><i></i>압력</span><span>+5% 이상 — 물가 상승 압력, 긴축 장기화 위험</span></div><div class="guide"><span class="badge neu"><i></i>중립</span><span>±5% 안 — 지켜보는 구간</span></div><div class="guide"><span class="badge good"><i></i>완화</span><span>−5% 이하 — 물가 부담이 줄고 피벗 기대가 커져요</span></div></div>
    <p class="mt8 small muted">에너지(원유·천연가스)와 농산물(밀·대두)이 함께 급등하면 공급 충격인지 확인해 보세요. 금↑·구리↓ 조합은 경기 침체 우려 신호예요.</p>` };
  MT.info.infl = { t: '인플레이션 표', b: `<p>최신 전년 대비 상승률을 전월 값과 비교해요.</p>
    <div class="mt12"><div class="guide"><span class="badge bad"><i></i>가열</span><span>전월보다 0.01%p 넘게 높아요 (재가속)</span></div><div class="guide"><span class="badge good"><i></i>냉각</span><span>전월보다 0.01%p 넘게 낮아요 (둔화)</span></div><div class="guide"><span class="badge warn"><i></i>고착</span><span>전월과 거의 같아요</span></div></div>
    <div class="mt12">${INFL_TIPS()}</div>
    <p class="mt8 small muted">PPI−CPI 스프레드가 플러스면 기업이 원가를 아직 소비자에게 다 넘기지 못한 상태라 앞으로 CPI가 오를 수 있어요. 마이너스면 기업 마진이 눌리는 국면이에요.</p>` };
  function INFL_TIPS() {
    return [['PPI', '오르면 기업 원가가 늘어 1~3개월 뒤 CPI로 넘어가요. 내리면 소비자물가 둔화의 선행 신호예요.'], ['CPI · Core CPI', '오름세가 이어지면 긴축이 길어지고 주식 밸류에이션에 부담이에요. 내리면 피벗 기대가 커져요.'],
      ['PCE · Core PCE', '연준 2% 목표의 기준이에요. Core PCE가 2.5%를 넘는 동안은 금리 인하 논의가 어려워요.'], ['시간당 임금', '오르면 서비스 물가가 굳어 Core CPI가 잘 안 내려가요. 내리면 서비스 물가가 둔화돼요.']]
      .map(([k, v]) => `<div class="guide"><b>${k}</b><span>${v}</span></div>`).join('');
  }
  MT.info.exp = { t: '기대 인플레이션', b: `<div class="guide"><b>BEI 10년</b><span>10년 국채와 TIPS 금리 차 — 채권 자금이 실제로 베팅한 10년 평균 물가예요. 2.40% 미만 안정 · 2.40~2.60% 주의 · 2.60% 초과 위험</span></div>
    <div class="guide"><b>5Y5Y 선도</b><span>5년 뒤부터 5년간의 기대 물가 — 단기 노이즈를 뺀 연준 신뢰도 지표로, 연준이 가장 중시해요. 기준은 BEI와 같아요</span></div>
    <div class="guide"><b>미시간 1년</b><span>소비자 설문으로 본 1년 기대 물가(월간). 3.0% 미만 안정 · 3.0~4.0% 주의 · 4.0% 초과 위험</span></div>
    <div class="label mt16">함께 읽는 법</div>
    <div class="guide"><span>BEI↑ · 5Y5Y 안정</span><span>단기 노이즈일 수 있어요. 과민 반응은 경계해요</span></div>
    <div class="guide"><span>BEI↑ · 5Y5Y↑</span><span>장기 기대가 흔들리는 신호 — 연준 신뢰 위기예요</span></div>
    <div class="guide"><span>미시간↑ · BEI 안정</span><span>대중 심리만 과열, 실제 압력은 제한적이에요</span></div>
    <div class="guide"><span>셋 다 상승</span><span>물가 고착을 가장 경계해야 할 신호예요</span></div>` };

  MT.tabs.real = { sections };
})();
