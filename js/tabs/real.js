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
        + (md && sd ? ` 지역 설문으로 본 공장 경기는 <b>${md}</b>, 서비스 경기는 <b>${sd}</b> 국면이에요.` : '');

      const comps = g.comps.length ? `<div class="divider"></div><div class="label">기여도 분해</div>
        <div class="mt4">${g.comps.map(c => `<div class="hb" style="grid-template-columns:minmax(84px,auto) 1fr 64px"><span class="nm" style="font-size:14px">${esc(c.label)}</span>
          <span class="bar" aria-hidden="true"><b style="left:0;width:${c.pct}%;background:${c.v >= 0 ? 'var(--pos)' : 'var(--neg)'};border-radius:0 4px 4px 0"></b></span>
          <span class="v" style="font-size:14px">${signed(c.v, 2, '%p')}</span></div>`).join('')}</div>
        <p class="xs muted mt4">막대 길이는 기여도 절댓값 비중이에요. 진한 막대는 플러스, 옅은 막대는 마이너스예요.</p>
        ${g.warn ? `<div class="inbox mt8 row" style="gap:8px">${badge('성장 질 경고', 'warn')}<span class="small">성장률 중 ${esc(g.warnReason)} 몫이 커서, 숫자만큼 소비·투자가 튼튼하진 않을 수 있어요.</span></div>` : ''}` : '';

      const gdpCard = `<div class="card"><div class="card-hd"><div><h3>GDPNow</h3><div class="sub">애틀랜타 연준${g.asOf ? ' · ' + esc(fKMD(g.asOf)) + ' 갱신' : ''}</div></div><div class="r">${infoBtn('gdp')}</div></div>
        <div class="grid g2 stack-m" style="gap:20px;align-items:start">
          <div><div class="row" style="gap:10px;align-items:baseline"><span class="hero-num">${g.v == null ? '—' : g.v.toFixed(1)}<span style="font-size:24px">%</span></span>${badge(g.st, g.lv)}</div>
            <p class="small muted mt4">물가 뺀 성장률 추정 · 1년치로 환산${g.qtr ? ' · ' + esc(g.qtr) : ''}</p>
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
        const avgTxt = r.avgOk ? `평균은 ${esc(r.used.join('·'))} ${r.used.length}곳` : `${esc(r.count)}개 지수 종합값 · 받은 지역 ${esc(r.used.join('·'))}`;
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
      const s1 = { red: '소비자 신뢰는 1년 전보다 크게 낮고', yellow: '소비자 신뢰는 최근 석 달 흐름이 내려가고', green: '소비자 신뢰는 무난하고' }[umc.sig];
      const body2 = [psav.sig, delinq.sig];
      const s2 = body2.includes('n') ? null : body2.includes('red') ? '가계 재무에 <b>위험 신호</b>가 있어요' : body2.every(x => x === 'green') ? '가계 재무는 무난해요' : '가계 재무에 주의 신호가 있어요';
      const s3 = { red: '물가를 뺀 소매판매는 <b>위험 신호</b>예요', yellow: '물가를 뺀 소매판매는 <b>일시적으로 약해졌어요</b>', green: '물가를 뺀 소매판매는 <b>성장 신호</b>예요' }[retail.sig];
      const s1only = { red: '소비자 신뢰는 1년 전보다 크게 낮아요', yellow: '소비자 신뢰는 최근 석 달 흐름이 내려가요', green: '소비자 신뢰는 무난해요' }[umc.sig];
      const sum = (m.divCB ? '<b>가짜 호황 경고</b>가 켜졌어요. ' : '') + [s1 && s2 ? `${s1}, ${s2}.` : s1 ? s1only + '.' : s2 ? s2 + '.' : '', s3 ? s3 + '.' : ''].filter(Boolean).join(' ')
        || '소비 지표를 받지 못했어요.';

      if (umc.series.length) {
        CH['real-consumer-umc'] = () => ({ aria: '최근 3년 소비 심리 흐름 (미시간대 조사)', labels: umc.series.map(x => x.date), xFmt: fShort, tipFmt: fM, fmt: v => v.toFixed(1), height: 120, xTicks: 2,
          series: [{ name: '미시간 소비자 신뢰', color: SER[0], data: umc.series.map(x => x.v) }].concat(umc.avg12 != null ? [{ name: '12개월 평균', color: 'var(--t4)', dash: true, w: 1.5, data: umc.series.map(() => umc.avg12) }] : []) });
      }
      if (retail.series.length) {
        CH['real-consumer-retail'] = () => ({ type: 'bar', aria: '최근 1년, 달마다 실질 핵심 소매판매가 얼마나 늘고 줄었는지', labels: retail.series.map(x => x.date), xFmt: fShort, tipFmt: fM, fmt: v => signed(v, 2), height: 120, signColor: true, signLegend: ['증가', '감소'], xTicks: 2,
          series: [{ name: '전월 대비', color: SER[0], data: retail.series.map(x => x.v) }], extraRows: [{ name: '3개월 평균', data: retail.series.map(x => x.m3) }] });
      }
      if (div) {
        CH['real-consumer-div'] = () => ({ aria: '최근 5년 두 지표 비교: 개인 저축률, 카드 연체율', labels: div.labels, xFmt: fShort, tipFmt: fM, fmt: v => v.toFixed(2) + '%', axisFmt: v => v.toFixed(0) + '%',
          series: [{ name: '개인 저축률', color: SER[0], data: div.psa }, { name: '신용카드 연체율', color: SER[1], data: div.del }],
          bands: div.ranges.map(([a, b]) => ({ from: a, to: Math.min(b + 1, div.labels.length - 1), lv: 'bad' })), legendBands: div.ranges.length ? [{ lv: 'bad', name: '저축↓·연체↑ 동시 구간' }] : [],
          note: '연체율은 분기 값이라 계단 모양이에요. 칠한 구간은 저축률 3개월 평균이 내리고 연체율 3개월 평균이 오른 달이에요.' });
      }
      const when = a => a ? esc(fYM(a)) : '';
      const body = `${m.divCB ? `<div class="card" style="margin-bottom:12px"><div class="row" style="gap:10px">${badge('가짜 호황 경고', 'crit')}<span class="small">소비자 신뢰는 양호한데, 저축률과 카드 연체율은 둘 다 위험 구간이에요. 설문과 가계 재무 숫자가 서로 다른 말을 하는 상태예요.</span></div></div>` : ''}
        <div class="grid g3 gauto">
          <div class="card"><div class="xs strong muted">설문</div><div class="row between mt8"><span class="label">미시간 소비자 신뢰</span>${badge(umc.badge, umc.lv)}</div>
            <div class="value mt4">${umc.cur == null ? '—' : umc.cur.toFixed(1)}</div>${delta(umc.yoy, 1, '%', '전년 대비')}
            <div class="small muted mt4">${[umc.mma3 != null ? `3개월 평균 ${umc.mma3.toFixed(1)}` : '', when(umc.asOf)].filter(Boolean).join(' · ')}</div>${umc.series.length ? chartBox('real-consumer-umc') : ''}</div>
          <div class="card"><div class="xs strong muted">가계 재무</div>
            <div class="row between mt8"><span class="label">개인 저축률</span>${badge(psav.badge, psav.lv)}</div>
            <div class="row" style="gap:8px;align-items:baseline"><span class="value">${psav.cur == null ? '—' : psav.cur.toFixed(1) + '%'}</span>${delta(psav.delta, 1, '%p', '전월 대비')}</div>
            <div class="small muted">${[psav.mma3 != null ? `3개월 평균 ${psav.mma3.toFixed(1)}%` : '', when(psav.asOf)].filter(Boolean).join(' · ')}</div>
            <div class="divider"></div>
            <div class="row between"><span class="label">신용카드 연체율</span>${badge(delinq.badge, delinq.lv)}</div>
            <div class="row" style="gap:8px;align-items:baseline"><span class="value">${delinq.cur == null ? '—' : delinq.cur.toFixed(2) + '%'}</span>${delta(delinq.yoyDelta, 2, '%p', '전년 대비')}</div>
            <div class="small muted">${[delinq.prev != null ? `전기 ${delinq.prev.toFixed(2)}%` : '', delinq.asOf ? qLabel(delinq.asOf) : ''].filter(Boolean).join(' · ')}</div></div>
          <div class="card"><div class="xs strong muted">실제 지출</div><div class="row between mt8"><span class="label">실질 핵심 소매판매</span>${badge(retail.badge, retail.lv)}</div>
            <div class="value mt4">${retail.cur == null ? '—' : signed(retail.cur, 2)}</div>${delta(retail.nominal, 2, '%', '명목')}
            <div class="small muted mt4">${[retail.mma3 != null ? `3개월 평균 ${signed(retail.mma3, 2)}` : '', when(retail.asOf)].filter(Boolean).join(' · ')}</div>${retail.series.length ? chartBox('real-consumer-retail') : ''}</div>
        </div>
        <div class="card mt12"><div class="card-hd"><div><h3>저축 여력과 카드 빚 부담</h3><div class="sub">최근 5년 · 저축률이 내리는데 연체율이 오르면 지갑 사정이 나빠지는 중이에요</div></div><div class="r">${infoBtn('consumer')}</div></div>
          ${div ? `<div class="small" style="color:var(--t2)">${div.now ? '지금은 <b>저축률이 내리고 연체율이 오르는 중</b>이에요.' : '지금은 저축률 하락과 연체율 상승이 겹치지 않아요.'} 최근 5년 중 ${div.months}개월이 이 구간이었어요.</div>${chartBox('real-consumer-div')}` : missing('5년 시계열')}</div>`;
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
      const body = `<div class="card"><div class="card-hd"><div><h3>원자재 모멘텀</h3><div class="sub">최근 20거래일 가격 변화 · 시세 ${m.got}/${m.total}개</div></div><div class="r">${infoBtn('commod')}</div></div>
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
      const sum = mkt == null && con == null ? '기대 인플레이션 데이터가 들어오지 않았어요.'
        : mkt == null ? (con ? `소비자는 <b>물가를 걱정</b>하고 있어요.` : '소비자 물가 기대는 <b>안정</b>돼 있어요.')
        : con == null ? (mkt ? `채권시장이 <b>물가를 경계</b>하고 있어요.` : '채권시장 물가 기대는 <b>안정</b>돼 있어요.')
        : !mkt && !con ? '채권시장과 소비자 모두 <b>물가 기대가 안정</b>돼 있어요.'
        : !mkt ? '채권시장은 차분한데, <b>소비자는 물가를 걱정</b>하고 있어요.'
        : !con ? '소비자는 차분한데, <b>채권시장이 물가를 경계</b>하고 있어요.'
        : '채권시장과 소비자 <b>모두 물가를 경계</b>하고 있어요.';
      const zm = v => zone(v, Math.min(1.8, v - 0.1), Math.max(3.0, v + 0.1), [2.4, 2.6], ['<2.40', '', '>2.60']);
      const zc = v => zone(v, Math.min(2, v - 0.2), Math.max(6, v + 0.2), [3, 4], ['<3.0', '3~4', '>4.0']);
      const bp = v => v == null ? '—' : signed(v, 1, 'bp');
      const mkCard = (x, label, sub) => `<div class="card"><div class="xs strong muted">채권시장 · 매일</div><div class="row between mt8"><span class="label">${label}</span>${badge(x.st, x.lv)}</div>
        <div class="value mt4">${x.v == null ? '—' : x.v.toFixed(2) + '%'}</div><div class="small muted">${sub} · 전일 ${bp(x.d1bp)} · 1개월 ${bp(x.d1m)}</div>${x.v != null ? zm(x.v) : ''}</div>`;
      const mi = m.mich;
      const body = `<div class="grid g3 gauto">
        ${mkCard(m.bei, 'BEI 10년', '10년 TIPS 손익분기')}
        ${mkCard(m.t5, '5Y5Y 선도', '5년 뒤 5년 기대')}
        <div class="card"><div class="xs strong muted">가계 설문 · 매월</div><div class="row between mt8"><span class="label">미시간 1년 기대</span>${badge(mi.st, mi.lv)}</div>
          <div class="value mt4">${mi.v == null ? '—' : mi.v.toFixed(2) + '%'}</div><div class="small muted">${mi.asOf ? esc(fYM(mi.asOf)) + ' · ' : ''}전월 대비 ${bp(mi.prevBp)}</div>${mi.v != null ? zc(mi.v) : ''}</div>
      </div>`;
      return { sum, body, asOf: m.asOf, partial: [m.bei, m.t5, mi].some(x => x.v == null) };
    },
  });

  /* ---------- ? 버튼 설명 ---------- */
  const GDP_GUIDE = `<div class="guide"><span class="badge good"><i></i>2.5% 이상</span><span>건강한 성장 · 경기가 튼튼해 연준이 금리를 서둘러 내릴 이유가 적어요</span></div><div class="guide"><span class="badge warn"><i></i>0~2.5%</span><span>둔화 구간 · 성장이 느려져 금리 인하(피벗) 이야기가 나오기 쉬워요</span></div><div class="guide"><span class="badge bad"><i></i>0% 미만</span><span>역성장 · 경제 규모가 줄고 있어 침체 여부가 관심사가 돼요</span></div><p class="mt12 small muted">숫자 하나보다, 새 지표가 나올 때마다 어느 쪽으로 고쳐지는지가 더 중요해요. 몇 번 잇달아 낮아지면 경기가 식는 쪽으로 읽어요.</p>`;
  MT.info.gdp = { t: 'GDPNow 해석', b: `<p>정부의 공식 GDP는 분기가 끝나고 한 달쯤 지나야 나와요. GDPNow는 그 사이 발표되는 경제 지표로 이번 분기 성장률을 미리 계산해 보는 애틀랜타 연준의 모델이에요. 새 지표가 들어올 때마다 한 주에도 몇 번씩 숫자가 바뀌어요.</p><div class="mt12">${GDP_GUIDE}</div><p class="mt8 small muted">기여도 분해에서 재고 변동이 성장률의 절반 이상을 차지하면, 기업이 창고를 채운 효과가 큰 거라 소비·투자 자체는 약할 수 있어요. 자세한 분해는 애틀랜타 연준 페이지에 있어요.</p>` };
  function mfgInfo(mfg, svc) {
    const row = (r, nm) => !r ? '' : `<div class="guide"><b>${nm}</b><span>${r.used.length}곳 평균: ${esc(r.used.join(' · '))}${r.dropped.length ? ` (${esc(r.dropped.join('·'))}는 데이터가 없어 빠졌어요)` : ''}</span></div>`;
    return { t: '지역 연준 기업 설문', b: `<p>전국 단위 ISM 구매관리자지수(PMI)는 FRED에서 받을 수 없어서, 여러 지역 연준이 매달 내는 기업 설문 지수를 평균해 대신 봐요. 지역 설문은 ISM과 대체로 같은 방향으로 움직이고, 발표일이 달 중간에 흩어져 있어 흐름을 조금 더 일찍 볼 수 있어요.</p><div class="mt12">${row(mfg, '제조업')}${row(svc, '서비스업')}</div><p class="mt8 small muted">이 지수는 ‘좋아졌다’고 답한 기업 비율에서 ‘나빠졌다’고 답한 비율을 뺀 값이라, 0 위면 확장, 아래면 수축 쪽이에요. ISM 수치는 GDPNow 카드 아래 링크로 확인하세요.</p>` };
  }
  MT.info.mfg = { t: '지역 연준 기업 설문', b: `<p>전국 단위 ISM 구매관리자지수(PMI)는 FRED에서 받을 수 없어서, 여러 지역 연준이 매달 내는 기업 설문 지수를 평균해 대신 봐요. 지역 설문은 ISM과 대체로 같은 방향으로 움직여요.</p><p class="mt8 small muted">어느 지역이 평균에 들어갔는지는 데이터를 받은 뒤 여기에 나와요. 0 위면 확장, 아래면 수축 쪽이에요.</p>` };
  MT.info.labor = { t: '고용 파이프라인', b: `<p>경기가 식으면 고용은 대개 이 순서로 나빠져요. 채용 공고가 줄고, 임시직부터 정리되고, 실업수당 신청이 늘고, 신규 고용이 둔해진 뒤 마지막에 실업률이 올라요. 이 카드는 그 다섯 단계를 앞에서부터 차례로 놓았어요.</p>
    <div class="mt12"><div class="guide"><b>1 구인(JOLTS)</b><span>구인 건수가 석 달 내리 줄면 주의(‘3개월 연속 하락’)예요</span></div>
    <div class="guide"><b>2 임시직</b><span>한 달 줄면 주의(‘감소 중’), 줄어드는 흐름이 이어지면 경고(‘해고 전조’)예요. 기업이 인력을 줄일 때 임시직을 먼저 손대는 경우가 많아요</span></div>
    <div class="guide"><b>3 실업수당</b><span>신규 청구 4주 평균이 1년 전보다 5% 이상 많으면 주의(‘증가 추세’), 10% 이상이면 경고(‘전년 대비 +10% 급증’)예요</span></div>
    <div class="guide"><b>4 NFP</b><span>최근 3개월 평균 증가 폭이 150K 아래면 주의(‘둔화 감시’), 100K 아래면 경고(‘3개월 평균 100K 미만’)예요</span></div>
    <div class="guide"><b>5 샴 룰</b><span>실업률 3개월 평균이 지난 12개월 중 가장 낮았던 때보다 몇 %p 올랐는지예요. 0.30 이상이면 ‘경계 구간’, 0.50에 닿으면 ‘침체 확정’이에요</span></div></div>
    <p class="mt8 small muted">‘서킷브레이커’ 배지는 두 경우에만 붙어요. 실업수당 신규 청구가 전주보다 15% 넘게 뛰었을 때, 그리고 NFP 최신치가 마이너스일 때예요. 이때는 위 단계 기준보다 이 배지가 먼저 보여요.</p>` };
  MT.info.consumer = { t: '소비자 건강', b: `<p>이 카드에는 숫자 네 개가 있어요. 설문(미시간대 소비자 신뢰), 가계 재무(개인 저축률·신용카드 연체율), 실제 지출(실질 핵심 소매판매)이에요. 위에서 아래로 갈수록 ‘말’보다 ‘행동’에 가까운 숫자예요.</p>
    <div class="mt12"><div class="guide"><b>설문</b><span>소비자 신뢰는 1년 전보다 크게 떨어지면 ‘전년 대비 급락’, 최근 석 달 흐름이 내려가면 ‘3개월 하락’으로 판정해요</span></div>
    <div class="guide"><b>가계 재무</b><span>저축률은 월간, 연체율은 분기 숫자예요. 발표 주기가 달라 기준 달이 서로 다를 수 있어요. 아래 5년 차트에서 둘을 겹쳐 봐요</span></div>
    <div class="guide"><b>실제 지출</b><span>실질 핵심 소매판매 = 자동차 제외 소매판매 전월비 − CPI 전월비. 물가 상승분을 뺀 판매량 변화예요</span></div></div>
    <p class="mt8 small muted">‘가짜 호황 경고’는 서버 판정이 세 가지를 동시에 만족할 때 떠요. 소비자 신뢰는 양호 구간이고, 저축률(‘비상금 고갈’)과 연체율(‘임계점 돌파’)은 둘 다 위험 구간이에요. 실질 소매판매는 이 조건에 들어가지 않아 따로 봐야 해요.</p>` };
  MT.info.commod = { t: '원자재 모멘텀', b: `<p>원자재 12개의 한 달 가격 변화를 같은 잣대(±5%)로 나란히 놓은 표예요. 원자재 값은 기업의 원가가 되기 때문에, 크게 움직인 품목이 몰린 쪽을 보면 물가 부담이 어느 방향으로 쌓이는지 가늠할 수 있어요.</p>
    <p class="mt8 small muted">1개월 값은 최근 종가를 20거래일 전 종가와 비교한 변화율(%)이에요.</p>
    <div class="mt12"><div class="guide"><span class="badge bad"><i></i>압력</span><span>+5% 이상 · 물가를 밀어 올리는 쪽이라 금리 인하가 늦어질 수 있어요</span></div><div class="guide"><span class="badge neu"><i></i>중립</span><span>±5% 안 · 뚜렷한 방향이 없어요</span></div><div class="guide"><span class="badge good"><i></i>완화</span><span>−5% 이하 · 물가 부담을 덜어 주는 쪽이에요</span></div></div>
    <p class="mt8 small muted">판정은 품목마다 따로 해요. 여러 품목을 묶은 종합 점수는 내지 않으니, 압력 칸이 몇 개인지 세어 보는 식으로 보세요.</p>` };
  MT.info.infl = { t: '인플레이션 표', b: `<p>지표마다 최신 전년 대비 상승률이 한 달 전 발표보다 높은지 낮은지로 방향을 나눠요.</p>
    <div class="mt12"><div class="guide"><span class="badge bad"><i></i>가열</span><span>전월보다 0.01%p 넘게 올랐어요</span></div><div class="guide"><span class="badge good"><i></i>냉각</span><span>전월보다 0.01%p 넘게 내렸어요</span></div><div class="guide"><span class="badge warn"><i></i>고착</span><span>전월과 사실상 같아요 (±0.01%p 이내)</span></div></div>
    <div class="mt12">${INFL_TIPS()}</div>
    <p class="mt8 small muted">PPI−CPI 스프레드는 생산자 가격 상승률에서 소비자 가격 상승률을 뺀 값이에요. 플러스면 소비자 가격에 아직 덜 넘어간 원가 부담이 남아 있다는 뜻이고, 0 이하는 원본이 마진 압박으로 분류하는 구간이에요.</p>` };
  function INFL_TIPS() {
    return [['PPI', '생산 단계 가격이라 소비자물가보다 앞서 움직이는 편이에요. 오르면 시차를 두고 CPI에 부담이 돼요.'], ['CPI · Core CPI', '높은 상승률이 이어지면 금리가 오래 높게 유지되기 쉬워요. 꺾이면 금리 인하 이야기가 힘을 얻어요.'],
      ['PCE · Core PCE', '연준의 2% 물가 목표는 이 지표로 재요. 그래서 CPI보다 이 숫자가 목표에서 얼마나 떨어져 있는지가 금리 결정과 더 가까워요.'], ['시간당 임금', '임금이 빨리 오르면 인건비 비중이 큰 서비스 가격이 잘 안 내려가요. 임금 상승이 느려지면 서비스 가격도 따라 누그러지는 편이에요.']]
      .map(([k, v]) => `<div class="guide"><b>${k}</b><span>${v}</span></div>`).join('');
  }
  MT.info.exp = { t: '기대 인플레이션', b: `<div class="guide"><b>BEI 10년</b><span>일반 10년 국채 금리에서 물가연동채(TIPS) 금리를 뺀 값이에요. 채권 투자자들이 앞으로 10년 평균 물가를 얼마로 보는지가 담겨 있어요. 2.40% 미만 안정 · 2.40~2.60% 주의 · 2.60% 초과 위험</span></div>
    <div class="guide"><b>5Y5Y 선도</b><span>지금부터 5년 뒤에 시작하는 5년 동안의 기대 물가예요. 당장의 물가 소식에 덜 흔들려서, 먼 미래 물가 기대가 연준 목표 근처에 머무는지 볼 때 써요. 기준은 BEI와 같아요</span></div>
    <div class="guide"><b>미시간 1년</b><span>미시간대가 매달 가계에 묻는 1년 뒤 물가 전망이에요. 3.0% 미만 안정 · 3.0~4.0% 주의 · 4.0% 초과 위험</span></div>
    <p class="mt12 small muted">세 숫자는 묻는 대상과 기간이 달라요. BEI와 5Y5Y는 채권 가격에서 매일 계산되는 값이고, 미시간 1년은 한 달에 한 번 가계에 직접 물은 값이에요. 그래서 셋이 같은 방향을 가리킬 때 신호가 가장 분명하고, 하나만 움직일 땐 그 숫자가 무엇을 재는지부터 떠올려 보세요.</p>` };

  MT.tabs.real = { sections };
})();
