/* =========================================================
   tabs/extra.js — 뉴스 · 이벤트 캘린더 · 국채 경매 (시트 3개 + 경매 섹션 + 새 소식 표시)
   계산은 js/model/extra.js 에서만 한다. 시트 안 필터·달력 이동은 MT.actions 로 그 자리에서 다시 그린다.
   ========================================================= */
(function () {
  const M = MT.model, X = M.xDate, NM = M.xNewsMeta;
  MT.actions = MT.actions || {};
  MT.sec = MT.sec || {};
  const ex = MT.extra = MT.extra || {};

  /* ---------- 공통 ---------- */
  /** ISO 시각 → '12월 2일 오전 10:55' (KST. 기기 시간대와 무관하게 core fTime 형식으로) */
  const whenKST = iso => {
    const d = X.kstDate(iso); if (!d) return '';
    if (!/[T ]\d{2}:/.test(String(iso))) return fKMD(d);                       // 날짜만 있으면 시각을 지어내지 않는다
    const t = Date.parse(iso), k = new Date(t + 9 * 36e5 + new Date(t).getTimezoneOffset() * 60000);
    return `${fKMD(d)} ${fTime(k)}`;
  };
  const hasJong = w => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 > 0 : false; };
  const chevL = `<span aria-hidden="true" style="display:inline-grid;transform:rotate(180deg)">${ICON.chev}</span>`;
  const chevR = `<span aria-hidden="true" style="display:inline-grid">${ICON.chev}</span>`;
  /** 시트 안 영역만 바꾸고, 누른 버튼과 같은 자리로 초점을 돌려 준다 */
  function swap(id, html, focusSel) {
    const box = $('#' + id); if (!box) return;
    box.innerHTML = html;
    if (focusSel) { const f = box.querySelector(focusSel); if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } } }
  }
  const attrSel = (act, k, v) => `[data-act="${act}"][data-${k}="${String(v).replace(/"/g, '')}"]`;

  /** 달력 그리드 — 시안 calGrid 를 실데이터로. marks(ymd) → 그날 건수 */
  function monthGrid({ y, m, today, sel, marks, act, week, unit }) {
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const prevDim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let ws = null, we = null;
    if (week && sel) { ws = X.addDays(sel, -X.dowOf(sel)); we = X.addDays(ws, 6); }
    let h = `<div class="cal" role="group" aria-label="${y}년 ${m + 1}월 달력">` + DOW.map(d => `<div class="dow" aria-hidden="true">${d}</div>`).join('');
    for (let i = first - 1; i >= 0; i--) h += `<div class="d other${i === first - 1 ? ' sun' : ''}" aria-hidden="true">${prevDim - i}</div>`;
    for (let d = 1; d <= dim; d++) {
      const ymd = `${y}-${pad2(m + 1)}-${pad2(d)}`, dw = (first + d - 1) % 7;
      const n = marks(ymd) || 0, isT = ymd === today, isS = ymd === sel, inW = ws && ymd >= ws && ymd <= we;
      const st = 'width:100%;' + (isT ? '' : isS ? 'box-shadow:inset 0 0 0 2px var(--blue);' : inW ? 'background:var(--fill);' : '');
      h += `<button type="button" class="d${dw === 0 ? ' sun' : ''}${isT ? ' today' : ''}" data-act="${act}" data-date="${ymd}" aria-pressed="${isS}"${isT ? ' aria-current="date"' : ''}
        aria-label="${m + 1}월 ${d}일 ${DOW[dw]}요일${isT ? ', 오늘' : ''}${n ? `, ${unit} ${n}건` : ''}" style="${st}">${d}${n ? '<span class="ev-dot" aria-hidden="true"></span>' : ''}</button>`;
    }
    const tail = (7 - (first + dim) % 7) % 7;
    for (let d = 1; d <= tail; d++) h += `<div class="d other" aria-hidden="true">${d}</div>`;
    return h + '</div>';
  }
  function monthNav(y, m, act) {
    return `<div class="row between mt12" style="gap:8px">
      <button type="button" class="icon-btn" data-act="${act}-month" data-d="-1" aria-label="이전 달">${chevL}</button>
      <div class="row" style="gap:10px"><span class="strong" style="font-size:17px">${y}년 ${m + 1}월</span>
        <button type="button" class="btn-sm" style="padding:0 14px;font-size:14px" data-act="${act}-today">오늘</button></div>
      <button type="button" class="icon-btn" data-act="${act}-month" data-d="1" aria-label="다음 달">${chevR}</button></div>`;
  }
  const ymOf = ymd => { const [y, m] = ymd.split('-').map(Number); return { y, m: m - 1 }; };
  const moveMonth = (st, d) => { st.m += d; if (st.m < 0) { st.m = 11; st.y--; } if (st.m > 11) { st.m = 0; st.y++; } };

  /* =========================================================
     발표 결과 블록 (캘린더 시트 · 홈 공용) — 원본 econResultHtml
     ========================================================= */
  function resultHtml(r) {
    if (!r) return '';
    return `<div class="result"><div class="row between" style="gap:8px"><span class="small strong">발표 결과${r.label ? ' · ' + esc(r.label) : ''}</span>${badge(r.verdict, r.lv)}</div>
      <div class="rgrid"><div>실제<b>${esc(r.actual)}</b></div><div>예상<b>${esc(r.fc)}</b></div><div>이전<b>${esc(r.prev)}</b></div></div>
      ${r.others && r.others.length ? `<p class="small mt8" style="color:var(--t2)">${r.others.map(o => `${esc(o.label)} <b class="strong">${esc(o.actual)}</b>${o.fc ? ` <span class="muted">(예상 ${esc(o.fc)})</span>` : ''}`).join(' · ')}</p>` : ''}
      ${r.note ? `<p class="small mt8" style="color:var(--t2)">${esc(r.note)}</p>` : ''}
      <p class="xs muted mt4">${esc(r.src)}${r.prevNote ? ' · 이전 ' + esc(r.prevNote) : ''}${r.url ? ` · <a href="${esc(r.url)}" target="_blank" rel="noopener" style="text-decoration:underline">출처</a>` : ''}</p></div>`;
  }
  ex.resultHtml = resultHtml;
  const pendingHtml = () => `<p class="xs muted" style="margin:0 0 6px">발표값 확인 중이에요 · FRED에 올라오면 표시해요</p>`;
  function evHtml(e) {
    return `<div class="ev"><span class="tag">${esc(e.tag || '기타')}</span><span class="ttl">${esc(e.name)}${e.estimated ? ' <span class="tag" style="font-weight:500">추정</span>' : ''}</span>${e.imp === 'high' ? badge('중요', 'warn') : ''}${e.val != null ? `<span class="val">${esc(e.val)}</span>` : ''}</div>
      ${e.result ? resultHtml(e.result) : e.pending ? pendingHtml() : ''}`;
  }

  /* =========================================================
     이벤트 캘린더 시트 — 원본 renderCalMini · renderCalWeek
     ========================================================= */
  const cal = { y: 0, m: 0, sel: '', c: null };
  function calBody() {
    const c = cal.c, today = c.today, sel = cal.sel;
    const ws = X.addDays(sel, -X.dowOf(sel)), we = X.addDays(ws, 6);
    const thisWeek = today >= ws && today <= we;
    const days = Object.keys(c.byDate).filter(d => d >= ws && d <= we).sort();
    const bos = c.blackouts.filter(b => b.from <= we && b.until >= ws);
    const grid = monthGrid({ y: cal.y, m: cal.m, today, sel, act: 'x-cal-day', week: true, unit: '일정', marks: d => (c.byDate[d] || []).length });
    const boHtml = bos.map(b => {
      const on = b.from <= today && today <= b.until, left = X.dayDiff(today, b.until);
      return `<div class="inbox row between mt12" style="gap:8px"><span class="small strong">FOMC 블랙아웃 기간${on ? ' · 진행 중' : ''}</span><span class="small muted" style="text-align:right">${esc(fMD(b.from))} ~ ${esc(fMD(b.until))} 회의${on ? (left > 0 ? ` · ${left}일 남음` : ' · 오늘 회의') : ''}</span></div>`;
    }).join('');
    const list = days.length ? days.map(d => {
      const rel = X.relDay(d, today);
      return `<div class="day mt8"><div class="day-hd"><span class="${d === today ? 'today' : ''}">${esc(rel)}</span><span class="muted" style="font-weight:500">${esc(X.dayLabel(d))}</span>${d === sel && d !== today ? '<span class="xs muted" style="font-weight:500">· 선택한 날</span>' : ''}</div>
        ${c.byDate[d].map(evHtml).join('')}</div>`;
    }).join('') : `<div class="empty">${thisWeek ? '이번 주' : '이 주'}에는 예정된 일정이 없어요</div>`;
    return `${monthNav(cal.y, cal.m, 'x-cal')}<div class="mt8">${grid}</div>
      <div class="divider"></div>
      <div class="label">${thisWeek ? `이번 주 (${esc(fMD(ws))} ~ ${esc(fMD(we))})` : `${esc(fMD(ws))} ~ ${esc(fMD(we))} 주간`}</div>
      ${boHtml}${list}`;
  }
  MT.sheets.calendar = async () => {
    const [c, r] = await Promise.allSettled([MT.api.get('calendar'), MT.api.get('econResults')]);
    if (c.status !== 'fulfilled') throw new Error('캘린더를 받지 못했어요 · ' + ((c.reason && c.reason.message) || '잠시 뒤 다시 시도해 주세요'));
    cal.c = M.eventCal({ calendar: c.value.data, econResults: r.status === 'fulfilled' ? r.value.data : null });
    cal.sel = cal.c.today; Object.assign(cal, ymOf(cal.sel));
    const head = [cal.c.savedAt ? `${whenKST(cal.c.savedAt)} 기준` : '', c.value.cached ? '저장본' : ''].filter(Boolean).join(' · ');
    return ['이벤트 캘린더', `${head ? `<p class="small muted">${esc(head)}</p>` : ''}
      ${cal.c.partial ? '<p class="xs muted mt4">지표 발표 결과를 받지 못해 일정만 보여 드려요</p>' : ''}
      <div id="x-cal-box">${calBody()}</div>`];
  };
  const calSay = () => { const ws = X.addDays(cal.sel, -X.dowOf(cal.sel)), we = X.addDays(ws, 6); say(`${X.dayLabel(cal.sel)} 선택 · 그 주 일정 ${cal.c.events.filter(e => e.date >= ws && e.date <= we).length}건`); };
  MT.actions['x-cal-month'] = el => { if (!cal.c) return; moveMonth(cal, +el.dataset.d || 0); swap('x-cal-box', calBody(), attrSel('x-cal-month', 'd', el.dataset.d)); say(`${cal.y}년 ${cal.m + 1}월`); };
  MT.actions['x-cal-today'] = () => { if (!cal.c) return; cal.sel = cal.c.today; Object.assign(cal, ymOf(cal.sel)); swap('x-cal-box', calBody(), '[data-act="x-cal-today"]'); calSay(); };
  MT.actions['x-cal-day'] = el => { if (!cal.c) return; cal.sel = el.dataset.date; Object.assign(cal, ymOf(cal.sel)); swap('x-cal-box', calBody(), attrSel('x-cal-day', 'date', cal.sel)); calSay(); };

  /* =========================================================
     국채 경매 — 카드 · 시트 · 유동성 탭 섹션
     ========================================================= */
  const amt = b => b != null ? `$${b.toFixed(0)}B` : null;
  function aucCard(x, today) {
    const [st, lv] = M.auctionBook.status(x, today);
    if (x.kind !== 'result') {
      return `<div class="result" style="background:transparent;border:1px dashed var(--line)"><div class="row" style="gap:12px">
        <span class="ico">${esc(x.type || '—')}</span>
        <div style="flex:1;min-width:0"><div class="strong" style="font-size:16px">${esc(x.termKo || x.term)}</div>
          <div class="small muted">${x.amountB != null ? '발행 예정 ' + amt(x.amountB) : '발행액 미발표'} · 결제일 ${x.settle ? esc(fKMD(x.settle)) : '—'}${x.highRate != null ? ` · 낙찰 금리 ${nf(x.highRate, 3)}%` : ''}</div></div>
        ${badge(st, lv)}</div></div>`;
    }
    const sm = x.summary;
    const mix = x.pd != null && x.ind != null ? (() => {
      const di = x.di || 0;
      return `<div class="segbar" style="height:10px" role="img" aria-label="낙찰 구성: 프라이머리 딜러 ${nf(x.pd, 1)}%, 직접 ${nf(di, 1)}%, 간접 ${nf(x.ind, 1)}%">
          <span style="flex:${x.pd};background:var(--s2)"></span><span style="flex:${di};background:var(--s4)"></span><span style="flex:${x.ind};background:var(--s1)"></span></div>
        <div class="legend xs" style="margin-top:8px"><span><i class="bk" style="background:var(--s2)"></i>딜러(PD) <b>${nf(x.pd, 1)}%</b>${x.pdAvg6 != null ? ` <span class="muted">평균 ${nf(x.pdAvg6, 1)}%</span>` : ''}</span>
          <span><i class="bk" style="background:var(--s4)"></i>직접 <b>${nf(di, 1)}%</b></span>
          <span><i class="bk" style="background:var(--s1)"></i>간접(해외·기관) <b>${nf(x.ind, 1)}%</b>${x.inAvg6 != null ? ` <span class="muted">평균 ${nf(x.inAvg6, 1)}%</span>` : ''}</span></div>`;
    })() : '';
    return `<div class="result"><div class="row" style="gap:12px;align-items:flex-start">
        <span class="ico">${esc(x.type || '—')}</span>
        <div style="flex:1;min-width:0"><div class="row between" style="gap:8px;align-items:flex-start"><span class="strong" style="font-size:16px">${esc(x.termKo || x.term)}</span>${badge(st, lv)}</div>
          <div class="small muted">발행 ${amt(x.amountB) || '—'} · 결제일 ${x.settle ? esc(fKMD(x.settle)) : '—'}${x.maturity ? ` · 만기 ${esc(fD(x.maturity))}` : ''}</div></div></div>
      <div class="rgrid">
        <div>응찰배율<b>${x.btc != null ? nf(x.btc, 2) + '배' : '—'}</b>${x.btcAvg6 != null ? `<span style="display:block;margin-top:2px">6회 평균 ${nf(x.btcAvg6, 2)}배</span>` : ''}${x.btcGrade ? `<span style="display:block;margin-top:4px">${badge(x.btcGrade[0], x.btcGrade[1])}</span>` : ''}</div>
        <div>낙찰 금리<b>${x.highYield != null ? nf(x.highYield, 3) + '%' : '—'}</b>${x.wi != null ? `<span style="display:block;margin-top:2px">발행 전 거래(WI) ${nf(x.wi, 3)}%</span>` : x.coupon != null ? `<span style="display:block;margin-top:2px">표면 금리 ${nf(x.coupon, 3)}%</span>` : ''}</div>
        <div>테일<b>${x.tail != null ? signed(x.tail, 1, 'bp') : '—'}</b>${x.tailGrade ? `<span style="display:block;margin-top:4px">${badge(x.tailGrade[0], x.tailGrade[1])}</span>` : ''}</div>
      </div>
      ${mix}
      <div class="mt12" style="border-top:1px solid var(--line);padding-top:10px">
        ${sm.head ? `<div class="small strong">${esc(sm.head)}</div>` : ''}
        ${sm.points.map(p => `<p class="small mt4" style="color:var(--t2)">${esc(p)}</p>`).join('')}
        ${sm.misc.map(p => `<p class="xs muted mt4">${esc(p)}</p>`).join('')}
        ${sm.none ? `<p class="xs muted">${esc(sm.none)}</p>` : ''}
        ${x.press ? `<p class="xs mt8"><a href="${esc(x.press)}" target="_blank" rel="noopener" style="text-decoration:underline;color:var(--t2)">재무부 결과 발표문</a></p>` : ''}
      </div></div>`;
  }
  ex.aucCard = aucCard;

  const auc = { y: 0, m: 0, sel: '', type: '전체', b: null };
  const aucMatch = x => auc.type === '전체' || x.type === auc.type;
  function aucBody() {
    const b = auc.b, today = b.today, sel = auc.sel;
    const L = (b.byDate[sel] || []).filter(aucMatch);
    const grid = monthGrid({ y: auc.y, m: auc.m, today, sel, act: 'x-auc-day', week: false, unit: '경매', marks: d => (b.byDate[d] || []).filter(aucMatch).length });
    return `<div class="chips on-card mt12" role="group" aria-label="경매 종류">${['전체', ...M.auctionBook.TYPES].map(c => `<button type="button" class="chip" aria-pressed="${c === auc.type}" data-act="x-auc-filter" data-val="${c}">${c}</button>`).join('')}</div>
      ${monthNav(auc.y, auc.m, 'x-auc')}<div class="mt8">${grid}</div>
      <p class="xs muted mt8">점이 있는 날에 ${auc.type === '전체' ? '' : esc(auc.type) + ' '}경매가 있어요. 날짜를 누르면 그날 경매를 보여 드려요.</p>
      <div class="divider"></div>
      <div class="label">${esc(X.dayLabel(sel))} 경매</div>
      ${b.partial ? '<p class="xs muted mt4">경매 결과를 받지 못해 일정만 보여 드려요</p>' : ''}
      ${L.length ? L.map(x => `<div class="mt12">${aucCard(x, today)}</div>`).join('') : `<div class="empty">${(b.byDate[sel] || []).length ? '이 종류의 경매가 없어요' : '이 날짜에는 경매가 없어요'}</div>`}`;
  }
  MT.sheets.auction = async () => {
    const [s, r] = await Promise.allSettled([MT.api.get('auctions'), MT.api.get('auctionResults')]);
    if (s.status !== 'fulfilled' && r.status !== 'fulfilled') throw new Error('국채 경매 정보를 불러오지 못했어요 · ' + ((s.reason && s.reason.message) || '잠시 뒤 다시 시도해 주세요'));
    auc.b = M.auctionBook({ auctions: s.status === 'fulfilled' ? s.value.data : null, auctionResults: r.status === 'fulfilled' ? r.value.data : null });
    auc.sel = auc.b.today; auc.type = '전체'; Object.assign(auc, ymOf(auc.sel));
    const head = [auc.b.updated ? `결과 ${whenKST(auc.b.updated)}` : '', auc.b.schedUpdated ? `일정 ${whenKST(auc.b.schedUpdated)} 기준` : ''].filter(Boolean).join(' · ');
    return ['국채 경매', `${head ? `<p class="small muted">${esc(head)}</p>` : ''}<div id="x-auc-box">${aucBody()}</div>`];
  };
  const aucSay = () => say(`${X.dayLabel(auc.sel)} ${auc.type === '전체' ? '' : auc.type + ' '}경매 ${(auc.b.byDate[auc.sel] || []).filter(aucMatch).length}건`);
  MT.actions['x-auc-month'] = el => { if (!auc.b) return; moveMonth(auc, +el.dataset.d || 0); swap('x-auc-box', aucBody(), attrSel('x-auc-month', 'd', el.dataset.d)); say(`${auc.y}년 ${auc.m + 1}월`); };
  MT.actions['x-auc-today'] = () => { if (!auc.b) return; auc.sel = auc.b.today; Object.assign(auc, ymOf(auc.sel)); swap('x-auc-box', aucBody(), '[data-act="x-auc-today"]'); aucSay(); };
  MT.actions['x-auc-day'] = el => { if (!auc.b) return; auc.sel = el.dataset.date; Object.assign(auc, ymOf(auc.sel)); swap('x-auc-box', aucBody(), attrSel('x-auc-day', 'date', auc.sel)); aucSay(); };
  MT.actions['x-auc-filter'] = el => { if (!auc.b) return; auc.type = el.dataset.val || '전체'; swap('x-auc-box', aucBody(), attrSel('x-auc-filter', 'val', auc.type)); aucSay(); };

  /* ---------- 유동성 탭 섹션: 국채 경매 ---------- */
  MT.sec.liqAuction = {
    id: 'liq-auction', nav: '국채 경매', title: '국채 경매', info: 'auction',
    needs: ['auctions'], optional: ['auctionResults'], freq: 'auction',
    build(src) {
      const t = M.auctionToday(src), b = M.auctionBook(src), today = b.today, lc = b.latestCoupon;
      let sum;
      if (!t) sum = '앞으로 예정된 국채 경매가 없어요.';
      else if (t.isToday) sum = `오늘 <b>${esc(t.title)}${t.amount ? ' ' + esc(t.amount) : ''}</b> 경매가 있어요${t.more ? ` (같은 날 ${t.more}건 더)` : ''}.`;
      else sum = `오늘은 경매가 없어요. 다음은 <b>${esc(t.rel === '내일' ? '내일' : t.dateLabel)} ${esc(t.title)}</b>${hasJong(t.title) ? '이에요' : '예요'}.`;
      if (lc && lc.btc != null && lc.btcAvg6 != null) {
        const cmp = lc.btc > lc.btcAvg6 ? '보다 높았어요' : lc.btc < lc.btcAvg6 ? '을 밑돌았어요' : '과 같았어요';
        sum += ` 최근 이표채(${esc(lc.title)})의 응찰배율은 <b>${nf(lc.btc, 2)}배</b>로 6회 평균(${nf(lc.btcAvg6, 2)}배)${cmp}.`;
      }
      const banner = t ? `<div class="card tight tap banner" role="button" tabindex="0" data-act="sheet" data-key="auction">
          <span class="em" style="background:var(--blue-bg);color:var(--blue)">${ICON.bank}</span>
          <div style="flex:1;min-width:0"><div class="label">${esc(t.when)}</div><div class="strong" style="font-size:16px">${esc(t.title)} · ${esc(t.amount || '발행액 미발표')}</div>
            <div class="small muted">${t.isToday ? '' : esc(t.dateLabel) + ' · '}결제일 ${esc(t.settleLabel || '—')}${t.more ? ` · 같은 날 ${t.more}건 더` : ''}</div></div>
          ${badge(t.status, t.lv)}${chev()}</div>`
        : `<div class="card tight tap banner" role="button" tabindex="0" data-act="sheet" data-key="auction"><span class="em" style="background:var(--fill);color:var(--t3)">${ICON.bank}</span><div style="flex:1"><div class="strong">예정된 경매가 없어요</div><div class="small muted">경매 달력 보기</div></div>${chev()}</div>`;
      // 앞으로 7일 일정 (오늘 포함)
      const end = X.addDays(today, 6);
      const up = Object.keys(b.byDate).filter(d => d >= today && d <= end).sort().flatMap(d => b.byDate[d].map(x => ({ d, x })));
      const upHtml = up.length ? `<div class="card mt12"><div class="card-hd"><div><h3>앞으로 7일 경매</h3><div class="sub">${esc(X.dayLabel(today))} ~ ${esc(X.dayLabel(end))} · ${up.length}건</div></div></div>
        <div class="list">${up.map(({ d, x }) => { const [s, l] = M.auctionBook.status(x, today); return `<div class="li"><span class="ico">${esc(x.type || '—')}</span><div class="main"><div class="ttl">${esc(x.termKo || x.term)}</div>
          <div class="desc">${esc(X.relDay(d, today))} ${esc(X.dayLabel(d))} · ${x.amountB != null ? amt(x.amountB) : '발행액 미발표'} · 결제 ${x.settle ? esc(fMD(x.settle)) : '—'}</div></div>${badge(s, l)}</div>`; }).join('')}</div>
        <button class="more" data-act="sheet" data-key="auction">경매 달력 전체 보기 ${ICON.chev}</button></div>` : '';
      const lcHtml = lc ? `<div class="card mt12"><div class="card-hd"><div><h3>직전 이표채 경매</h3><div class="sub">${esc(X.dayLabel(lc.date))} · ${esc(lc.title)}</div></div></div>${aucCard(lc, today)}</div>` : '';
      return { sum, body: banner + lcHtml + upHtml, asOf: b.asOf, partial: b.partial };
    },
  };

  MT.info.auction = {
    t: '국채 경매', b: `<p>미 재무부가 국채를 새로 팔 때 여는 경매의 일정과 결과예요. 얼마나 많이 몰렸는지, 어떤 금리에 팔렸는지를 보면 국채를 사려는 힘이 어느 정도인지 알 수 있어요.</p>
      <div class="guide mt12"><b>응찰배율</b><span>들어온 주문 금액을 실제로 판 금액으로 나눈 값이에요. 클수록 사려는 사람이 많았다는 뜻이에요. 강함·보통·약함 등급은 원본 데이터가 최근 6회 평균과 견줘 매긴 거예요.</span></div>
      <div class="guide"><b>테일</b><span>낙찰 금리에서 경매 직전 시장 금리(WI)를 뺀 값이에요. 플러스로 클수록 예상보다 높은 금리, 즉 싼 값을 줘야 팔렸다는 뜻이라 수요가 약했던 거예요. 0.5bp 이하 양호 · 1.5bp 이하 보통 · 그보다 크면 부진.</span></div>
      <div class="guide"><b>낙찰 구성</b><span>간접 입찰자(해외 중앙은행·기관 등)가 많이 가져가면 바깥 수요가 탄탄한 거예요. 프라이머리 딜러(PD) 몫이 크면 다른 데서 안 사 간 물량을 딜러가 받아 낸 거예요.</span></div>
      <p class="mt8 small muted">Bill(만기 1년 이하)은 거의 매일 열려요. 발행액이 아직 공개되지 않은 경매는 ‘발행액 미발표’로 적어요.</p>` };

  /* =========================================================
     뉴스 — 시트 · 읽음 · 새 소식 표시
     원본 markRead(np_read_v2): 기사 링크/제목 기준, 최근 500건 보관
     ========================================================= */
  const READ_KEY = 'mt-news-read', SEEN_KEY = 'mt-news-seen', READ_MAX = 500, SEEN_MAX = 800;
  const memSets = {};   // 저장소에 못 쓰면(사생활 보호 모드·용량 초과) 이번 방문 동안은 메모리로 기억
  const loadSet = k => { let a = []; try { a = JSON.parse(store.get(k) || '[]'); } catch (e) {} const s = new Set(Array.isArray(a) ? a : []); (memSets[k] || []).forEach(x => s.add(x)); return s; };
  const saveSet = (k, set, max) => { let a = [...set]; if (a.length > max) a = a.slice(-max); if (store.set(k, JSON.stringify(a))) delete memSets[k]; else memSets[k] = a; };
  const newsJson = d => d && Array.isArray(d.items) ? d : d && d.news && Array.isArray(d.news.items) ? d.news : null;
  const recent = d => { const N = newsJson(d); if (!N) return []; const now = Date.now(); return N.items.filter(n => n && NM.inWindow(n, 7 * 864e5, now)); };

  /** 아직 보지 않은 기사 수 (최근 7일 기사 중 이 기기에서 지난번 확인 뒤 새로 들어온 것 · 읽은 것 제외)
      첫 방문은 지금 목록을 본 것으로 조용히 저장하고 0 (원본 경매 N 배지의 '첫 방문은 표시 안 함' 규칙과 같게) */
  ex.unread = function (newsData) {
    const L = recent(newsData); if (!L.length) return 0;
    const seen = loadSet(SEEN_KEY), read = loadSet(READ_KEY);
    if (!seen.size) { ex.markRead(newsData); return 0; }
    return L.filter(n => { const k = NM.newsKey(n); return k && !seen.has(k) && !read.has(k); }).length;
  };
  /** 지금 목록을 모두 본 것으로 표시 (뉴스 시트를 열 때) */
  ex.markRead = function (newsData) {
    const L = recent(newsData); if (!L.length) return;
    const seen = loadSet(SEEN_KEY);
    L.forEach(n => { const k = NM.newsKey(n); if (k) { seen.delete(k); seen.add(k); } });
    saveSet(SEEN_KEY, seen, Math.max(SEEN_MAX, L.length));
  };
  /** 기사 하나를 읽음으로 (원본 markRead) */
  ex.markArticle = function (key) {
    if (!key) return;
    const s = loadSet(READ_KEY); s.delete(key); s.add(key); saveSet(READ_KEY, s, READ_MAX);
  };
  /** 헤더 뉴스 버튼의 빨간 점 — 새 소식이 있으면 보인다. newsData 를 안 주면 받아 둔 /news 를 쓴다 */
  ex.updateNewsDot = async function (newsData) {
    let d = newsJson(newsData);
    if (!d) { try { d = newsJson((await MT.api.get('news')).data); } catch (e) { return 0; } }
    const n = d ? ex.unread(d) : 0;
    const btn = document.querySelector('#news-btn'), dot = document.querySelector('#news-btn .dot');
    if (dot) dot.hidden = !n;
    if (btn) btn.setAttribute('aria-label', n ? `뉴스 열기, 새 소식 ${n}건` : '뉴스 열기');
    return n;
  };

  const nw = { tab: 'all', time: '24h', open: null, src: null, fresh: new Set(), list: [] };
  function newsBody() {
    const src = nw.src;
    const L = nw.list = M.newsList(src, nw.tab, nw.time);
    const read = loadSet(READ_KEY);
    const dg = M.newsDigest(src);
    const digest = nw.tab === 'all' && dg.items.length ? `<div class="inbox mt12"><div class="row between"><span class="strong">핵심 뉴스</span>${dg.at ? `<span class="xs muted">${esc(whenKST(dg.at))} 기준</span>` : ''}</div>
      ${dg.items.map(it => `<div class="news-it"><span class="rank">${esc(it.rank)}</span><div style="min-width:0">${it.label ? `<span class="tag">${esc(it.label)}</span>` : ''}
        <div class="ttl mt4">${it.url ? `<a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.t)}</a>` : esc(it.t)}</div>${it.why ? `<div class="why">${esc(it.why)}</div>` : ''}${it.src ? `<div class="meta">${esc(it.src)}</div>` : ''}</div></div>`).join('')}</div>` : '';
    const items = L.length ? L.map((n, i) => {
      const isRead = read.has(n.key), isOpen = !!n.key && nw.open === n.key, isNew = nw.fresh.has(n.key) && !isRead;
      const tags = [isNew ? badge('새 소식', 'blue') : '', nw.tab === 'all' && n.label ? `<span class="tag">${esc(n.label)}</span>` : ''].filter(Boolean).join('');
      return `<div class="news-it"><div style="flex:1;min-width:0">
        <button type="button" data-act="x-news-tap" data-k="${i}" aria-expanded="${isOpen}" style="display:block;width:100%;text-align:left">
          ${tags ? `<span class="row" style="gap:6px;margin-bottom:4px">${tags}</span>` : ''}
          <span class="ttl" style="display:block${isRead && !isOpen ? ';color:var(--t2);font-weight:500' : ''}">${esc(n.t)}</span>
          <span class="meta" style="display:block">${esc(n.src)} · ${esc(n.ago)}${isRead ? ' · 읽음' : ''}</span>
        </button>
        ${isOpen ? `<div class="why" style="margin-top:8px">${esc(n.sum || '요약이 없어요')}</div>${n.orig ? `<div class="xs muted mt4">원제: ${esc(n.orig)}</div>` : ''}
          ${n.pub ? `<div class="xs muted mt4">${esc(whenKST(n.pub))}</div>` : ''}
          ${n.url ? `<a class="btn-sm mt8" href="${esc(n.url)}" target="_blank" rel="noopener">전체 기사 보기 ${ICON.chev}</a>` : ''}` : ''}
      </div></div>`;
    }).join('') : `<div class="empty">고른 조건에 맞는 기사가 없어요.${nw.time !== 'all' ? '<br>기간을 늘려 보세요.' : ''}</div>`;
    return `<div class="chips on-card mt12" role="group" aria-label="분류">${NM.NEWS_TABS.map(([id, nm]) => `<button type="button" class="chip" aria-pressed="${id === nw.tab}" data-act="x-news-tab" data-val="${id}">${esc(nm)}</button>`).join('')}</div>
      <div class="row mt8"><div class="seg" role="group" aria-label="기간">${NM.NEWS_TIME.map(([id, nm]) => `<button type="button" aria-pressed="${id === nw.time}" data-act="x-news-time" data-val="${id}">${esc(nm)}</button>`).join('')}</div>
        <span class="small muted" style="margin-left:auto">${L.length}건</span></div>
      ${digest}<div class="mt8">${items}</div>`;
  }
  MT.sheets.news = async () => {
    const [n, g] = await Promise.allSettled([MT.api.get('news'), MT.api.get('newsDigest')]);
    if (n.status !== 'fulfilled') throw new Error('뉴스를 받지 못했어요 · ' + ((n.reason && n.reason.message) || '잠시 뒤 다시 시도해 주세요'));
    const N = n.value.data;
    nw.src = { news: N, newsDigest: g.status === 'fulfilled' ? g.value.data : null };
    nw.tab = 'all'; nw.time = '24h'; nw.open = null;
    // 새 소식 표시: 전에 시트를 연 적이 있을 때만 (처음엔 모두 새 글이라 표시하지 않음)
    const seen = loadSet(SEEN_KEY), read = loadSet(READ_KEY);
    nw.fresh = seen.size ? new Set(recent(N).map(NM.newsKey).filter(k => k && !seen.has(k) && !read.has(k))) : new Set();
    const html = newsBody();
    ex.markRead(N); ex.updateNewsDot(N);
    const head = [N.fetchedAt ? `${whenKST(N.fetchedAt)} 갱신` : '', nw.fresh.size ? `새 소식 ${nw.fresh.size}건` : '', n.value.cached ? '저장본' : ''].filter(Boolean).join(' · ');
    return ['뉴스', `${head ? `<p class="small muted">${esc(head)}</p>` : ''}<div id="x-news-box">${html}</div>`];
  };
  MT.actions['x-news-tab'] = el => { if (!nw.src) return; nw.tab = el.dataset.val || 'all'; nw.open = null; swap('x-news-box', newsBody(), attrSel('x-news-tab', 'val', nw.tab)); say(`기사 ${nw.list.length}건`); };
  MT.actions['x-news-time'] = el => { if (!nw.src) return; nw.time = el.dataset.val || '24h'; nw.open = null; swap('x-news-box', newsBody(), attrSel('x-news-time', 'val', nw.time)); say(`기사 ${nw.list.length}건`); };
  MT.actions['x-news-tap'] = el => {
    if (!nw.src) return;
    const n = nw.list[+el.dataset.k]; if (!n) return;
    ex.markArticle(n.key);
    nw.open = nw.open === n.key ? null : n.key;
    swap('x-news-box', newsBody(), attrSel('x-news-tap', 'k', el.dataset.k));
  };

  // 점검용 임시 탭 (통합 때 지움)
  MT.tabs.extra = { sections: [MT.sec.liqAuction] };
})();
