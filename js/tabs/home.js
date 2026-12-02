/* =========================================================
   tabs/home.js — 홈: 오늘의 신호 · 지금 봐야 할 숫자(지난 확인 대비) · 일정 · 뉴스 · 경매
   각 탭의 모델(MT.model.*)을 그대로 다시 불러 모은다. 계산을 새로 하지 않는다.
   신호 집계 규칙은 사용자가 보류 → 원본 판정 6개를 단순히 센다.
   ========================================================= */
(function () {
  const M = MT.model;
  const needsOf = (...fns) => [...new Set(fns.flatMap(f => (f && f.needs) || []))];
  const ORDER = ['crit', 'bad', 'warn', 'good', 'neu'];
  const worse = (a, b) => ORDER.indexOf(a.lv) <= ORDER.indexOf(b.lv) ? a : b;
  /* 모델마다 '꼭 있어야 하는' 소스 — 나머지는 없어도 부분 판정을 낸다 (각 탭 섹션의 needs 와 같게) */
  const REQUIRED = { plumb: ['h41'], vol: ['quotes/^VIX,^MOVE'], mmfFlow: ['liq'], rates: ['liq'] };
  Object.entries(REQUIRED).forEach(([k, r]) => { if (M[k] && !M[k].required) M[k].required = r; });
  /** 모델 하나를 안전하게 부른다 — 꼭 필요한 소스가 없거나 예외면 null */
  function run(fn, src) {
    if (!fn) return null;
    if ((fn.required || fn.needs || []).some(k => src[k] == null)) return null;
    try { return fn(src); } catch (e) { console.warn('[home]', e); return null; }
  }
  /** 꼭 필요한 소스 중 아직 받는 중인 게 있나 (중간 그리기 때 '받지 못함'과 구분) */
  const waiting = (fn, src) => !!(fn && src.$pending && (fn.required || fn.needs || []).some(k => src[k] == null && src.$pending.has(k)));
  /* 각 신호의 원래 탭 섹션 신선도 기준 — 홈에서도 같은 기준으로 '지연'을 판정 */
  const FREQ = { nl: 'weekly', plumb: 'daily', cash: 'daily', vol: 'market', rates: 'daily', mmf: 'weekly' };
  const late = (m, f) => !!(m && m.asOf && MT.fresh && MT.fresh.freshness(m.asOf, f) === 'warn');
  const dShort = d => { const n = MT.fresh ? MT.fresh.normDate(d) : null; return n ? fMD(n) : ''; };

  /* ---------- 지난 확인 대비 (트래킹) ----------
     cur: 이번 방문 값, prev: 직전 방문 값. 3시간 넘게 지난 cur 는 prev 로 넘긴다. */
  /* 홈 카드: 모델의 required 만 필수, 나머지는 선택 소스로 (보조 소스 하나 실패로 카드 전체가 오류가 되지 않게) */
  const req = (fn, dflt) => (fn && (fn.required || fn.needs)) || dflt;
  const opt = fn => fn && fn.needs ? fn.needs.filter(k => !(fn.required || fn.needs).includes(k)) : [];
  const SNAP = 'mt-snap';
  /* 3시간 창: cur.start 부터 3시간 안에 본 값은 같은 '확인'으로 묶고(cur.at = 마지막으로 본 시각),
     창이 지나면 cur 를 prev 로 넘긴다. prev.at 은 그 값을 실제로 마지막에 본 시각이라 표기와 값이 맞는다. */
  const WIN = 3 * 3600e3;
  function roll(key, values, write) {
    let s; try { s = JSON.parse(store.get(key) || '{}'); } catch (e) { s = {}; }
    const now = Date.now();
    if (s.cur && s.cur.start == null) s.cur.start = s.cur.at;                     // 예전 형식 호환
    const inWin = s.cur && now - s.cur.start <= WIN;
    const prev = s.cur && !inWin ? { at: s.cur.at, v: s.cur.v } : (s.prev || null);
    if (write) {
      s.prev = prev;
      s.cur = { start: inWin ? s.cur.start : now, at: now, v: Object.assign({}, inWin ? s.cur.v : {}, values) };
      store.set(key, JSON.stringify(s));
    }
    return prev;
  }
  const snapshot = (values, write) => roll(SNAP, values, write);

  /* ---------- 신호 6개 ---------- */
  function signals(src) {
    const out = [];
    const add = (name, go, fn, m, f, make) => {
      const r = m ? make(m) : null;
      if (r && r.state) out.push(Object.assign({ name, go, asOf: m.asOf, late: late(m, f) }, r));
      else if (!m && waiting(fn, src)) out.push({ name, go, pending: true });
      else out.push({ name, go, fail: true });
    };
    const nl = run(M.nl, src);
    add('순유동성 모멘텀', 'liq-nl', M.nl, nl, FREQ.nl, m => m.regime ? { state: m.regime, lv: m.lv, why: isNum(m.score) ? `4주 평균보다 ${Math.abs(m.score).toFixed(2)}% ${m.score < 0 ? '적어요' : '많아요'}` : '' } : null);
    const pl = run(M.plumb, src);
    add('금융 배관', 'risk-plumb', M.plumb, pl, FREQ.plumb, m => m.state ? { state: m.state, lv: m.lv, why: isNum(m.reach) ? (m.reach >= 100 ? '막힌 곳 없이 흘러가요' : `실물까지 ${m.reach}%만 흘러가요${m.bottleneck ? ` · 병목 ‘${m.bottleneck}’` : ''}`) : '' } : null);
    const ca = run(M.cash, src);
    add('현금 대피 압력', 'risk-cash', M.cash, ca, FREQ.cash, m => m.state ? { state: m.state, lv: m.lv, why: isNum(m.score) ? `10점 중 ${m.score.toFixed(1)}점이에요` : (m.desc || '') } : null);
    const vo = run(M.vol, src);
    add('변동성 (VIX·MOVE)', 'risk-vol', M.vol, vo, FREQ.vol, m => {
      if (!m.z && !m.vix) return null;
      const st = m.z && m.z.mode ? { state: m.z.mode, lv: m.z.lv } : [m.vix, m.move].filter(Boolean).reduce(worse);
      return { state: st.state, lv: st.lv, why: [m.vix && isNum(m.vix.v) ? `VIX ${m.vix.v.toFixed(2)}` : '', m.move && isNum(m.move.v) ? `MOVE ${m.move.v.toFixed(2)}` : ''].filter(Boolean).join(' · ') };
    });
    const ra = run(M.rates, src);
    add('장단기 금리차', 'liq-rates', M.rates, ra, FREQ.rates, m => {
      const sp = [m.s2_10, m.s3m_10].filter(x => x && x.status !== '—');
      if (!sp.length) return null;
      const w = sp.reduce(worse);
      return { state: w.status, lv: w.lv, why: sp.map(x => `${x.label} ${signed(x.bp, 1, 'bp')}`).join(', ') };
    });
    const mf = run(M.mmfFlow, src);
    add('MMF 자금 흐름', 'liq-mmf', M.mmfFlow, mf, FREQ.mmf, m => m.state ? { state: m.state, lv: m.lv, why: m.why || '' } : null);
    return { list: out, nl, pl, ca, vo, ra, mf };
  }
  const SIG_FNS = () => [M.nl, M.plumb, M.cash, M.vol, M.rates, M.mmfFlow];

  const sections = [];
  sections.push({
    id: 'home-signals', title: '오늘의 시장 신호', info: 'signals', cls: 'home-hero',
    needs: [], get optional() { return needsOf(...SIG_FNS()); }, freq: 'live',
    build(src) {
      const S = signals(src), fin = src.$phase === 'final';
      const ok = S.list.filter(s => !s.fail && !s.pending), nPend = S.list.filter(s => s.pending).length;
      const sorted = ok.slice().sort((a, b) => ORDER.indexOf(a.lv || lvl(a.state)) - ORDER.indexOf(b.lv || lvl(b.state))).concat(S.list.filter(s => s.pending), S.list.filter(s => s.fail));
      const nBad = ok.filter(s => ['bad', 'crit'].includes(s.lv || lvl(s.state))).length;
      const nGood = ok.filter(s => (s.lv || lvl(s.state)) === 'good').length;
      // 지난 확인 때 판정과 비교 — 바뀐 신호 표시
      const curSig = Object.fromEntries(ok.map(s => [s.name, s.state]));
      const base = roll('mt-sig', curSig, fin);           // 기록은 모든 소스가 끝난 최종 그리기에서만
      const changed = name => base && base.v && base.v[name] && base.v[name] !== curSig[name] ? base.v[name] : null;
      const nLate = ok.filter(s => s.late).length;
      const sum = !ok.length ? (nPend ? '신호를 받는 중이에요.' : '신호를 아직 받지 못했어요.')
        : `주요 신호 ${ok.length}개 중 <b>${nBad}개가 위험 쪽</b>${nGood ? `, ${nGood}개가 안정 쪽` : ''}이에요.${nPend ? ` (${nPend}개 받는 중)` : ''}`;
      const body = `<div class="card hero">
        <div class="sigbar" aria-hidden="true" style="margin-top:2px">${sorted.map(s => `<span style="background:var(--${s.fail || s.pending ? 'line' : (s.lv || lvl(s.state))})"></span>`).join('')}</div>
        <div class="list mt12">${sorted.map(s => { const ch = s.fail || s.pending ? null : changed(s.name); const d = s.asOf ? dShort(s.asOf) : '';
          const desc = s.pending ? '받는 중이에요' : s.fail ? '데이터를 받지 못했어요'
            : esc(s.why) + (d ? ` · <span class="${s.late ? 'strong' : ''}" ${s.late ? 'style="color:var(--warn-t)"' : ''}>${esc(d)} 기준${s.late ? ' · 지연' : ''}</span>` : '');
          return `<div class="li tap" role="button" tabindex="0" data-act="go" data-target="${esc(s.go)}">
          <div class="main"><div class="ttl">${esc(s.name)}</div><div class="desc">${desc}${ch ? ` · <span class="strong" style="color:var(--t1)">지난 확인 때 ‘${esc(ch)}’</span>` : ''}</div></div>
          <div class="end">${s.pending ? badge('받는 중', 'neu') : s.fail ? badge('받지 못함', 'neu') : badge(s.state, s.lv)}</div>${chev()}</div>`; }).join('')}</div>
        ${base ? `<p class="xs muted mt8">지난 확인: ${esc(fKMD(base.at))} ${esc(fTime(base.at))}에 본 판정과 비교해요.</p>` : ''}
      </div>`;
      MT.vm = MT.vm || {}; MT.vm.home = S;
      return { sum, body, partial: S.list.some(s => s.fail), fresh: nLate ? 'warn' : null };
    },
  });

  sections.push({
    id: 'home-stats', title: '지금 봐야 할 숫자', cls: 'home-sub',
    needs: [], get optional() { return needsOf(M.vol, M.nl, M.rates, M.cash); }, freq: 'live',
    build(src) {
      const vo = run(M.vol, src), nl = run(M.nl, src), ra = run(M.rates, src), ca = run(M.cash, src), fin = src.$phase === 'final';
      const y10 = ra && ra.tenors.find(t => t.key === 'dgs10');
      const meta = { vol: [vo, FREQ.vol, M.vol], nl: [nl, FREQ.nl, M.nl], rates: [ra, FREQ.rates, M.rates], cash: [ca, FREQ.cash, M.cash] };
      const K = [
        { key: 'vix', grp: 'vol', label: 'VIX', v: vo && vo.vix && vo.vix.v, txt: v => v.toFixed(2), d: vo && vo.vix && vo.vix.chgPct, ds: '%', dl: '전일', st: vo && vo.vix, go: 'risk-vol', pd: 2 },
        { key: 'move', grp: 'vol', label: 'MOVE', v: vo && vo.move && vo.move.v, txt: v => v.toFixed(2), d: vo && vo.move && vo.move.chgPct, ds: '%', dl: '전일', st: vo && vo.move, go: 'risk-vol', pd: 2 },
        { key: 'nl', grp: 'nl', label: '순유동성 모멘텀', v: nl && nl.score, txt: v => signed(v, 2, ''), u: '%', note: '4주 평균 대비', st: nl && { state: nl.regime, lv: nl.lv }, go: 'liq-nl', pd: 2, pu: '%p' },
        { key: 'y10', grp: 'rates', label: '미국 10년물 금리', v: y10 && y10.v, txt: v => v.toFixed(2), u: '%', d: y10 && y10.d, ds: '%p', dl: '전일', go: 'liq-rates', pd: 2, pu: '%p' },
        { key: 's210', grp: 'rates', label: '2s10s 금리차', v: ra && ra.s2_10 && ra.s2_10.bp, txt: v => signed(v, 1, ''), u: 'bp', note: ra && ra.s2_10 && isNum(ra.s2_10.avg10) ? `10일 평균 ${signed(ra.s2_10.avg10, 1, 'bp')}` : '', st: ra && ra.s2_10 && { state: ra.s2_10.status, lv: ra.s2_10.lv }, go: 'liq-rates', pd: 1, pu: 'bp' },
        { key: 'cash', grp: 'cash', label: '현금 대피 압력', v: ca && ca.score, txt: v => v.toFixed(1), u: '/10', st: ca && { state: ca.state, lv: ca.lv }, go: 'risk-cash', pd: 1, pu: '점' },
      ];
      const prev = snapshot(Object.fromEntries(K.filter(k => isNum(k.v)).map(k => [k.key, k.v])), fin);
      let nLate = 0;
      const body = `<div class="grid g2 g3">${K.map(k => {
        const has = isNum(k.v), pv = prev && prev.v && prev.v[k.key];
        const since = has && isNum(pv) ? k.v - pv : null;
        const [m, f, fn] = meta[k.grp], lt = has && late(m, f), d = has && m && m.asOf ? dShort(m.asOf) : '', pend = !has && !m && waiting(fn, src);
        if (lt) nLate++;
        return `<div class="card tight stat tap" role="button" tabindex="0" data-act="go" data-target="${k.go}">
          <span class="label">${esc(k.label)}${d ? ` <span class="xs" style="font-weight:500;color:var(--${lt ? 'warn-t' : 't3'})">${esc(d)}${lt ? ' · 지연' : ''}</span>` : ''}</span>
          <span class="value num">${has ? esc(k.txt(k.v)) : pend ? '<span class="skel" style="display:inline-block;width:64px;height:26px"></span>' : '—'}${has && k.u ? `<span class="u">${esc(k.u)}</span>` : ''}</span>
          <span class="sfoot">${isNum(k.d) ? delta(k.d, 2, k.ds, k.dl) : ''}${k.note ? `<span class="small muted">${esc(k.note)}</span>` : ''}${k.st && k.st.state ? badge(k.st.state, k.st.lv) : ''}</span>
          ${since != null ? `<span class="xs muted" style="margin-top:4px">지난 확인 대비 ${delta(since, k.pd, k.pu || '')}</span>` : ''}
        </div>`; }).join('')}</div>
        ${prev ? `<p class="xs muted mt8" style="padding:0 4px">‘지난 확인 대비’는 이 기기에서 ${esc(fKMD(prev.at))} ${esc(fTime(prev.at))}에 본 값과 비교한 거예요.</p>` : `<p class="xs muted mt8" style="padding:0 4px">다음에 열면 이번 값과 비교해 ‘지난 확인 대비’ 변화를 보여 드려요.</p>`}`;
      return { body, fresh: nLate ? 'warn' : null };
    },
  });

  sections.push({
    id: 'home-news', title: '핵심 뉴스', cls: 'home-sub',
    get needs() { return req(M.newsTop, ['news']); }, get optional() { return opt(M.newsTop); }, freq: 'live',
    build(src) {
      const n = M.newsTop ? M.newsTop(src) : null;
      if (MT.extra && MT.extra.updateNewsDot) { try { MT.extra.updateNewsDot(src.news); } catch (e) {} }
      if (!n) return { body: '<div class="card"><div class="empty">뉴스를 정리하지 못했어요</div></div>' };
      const link = (u, t) => safeUrl(u) ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${esc(t)}</a>` : esc(t);
      const body = `<div class="card">
        ${n.key && n.key.length ? n.key.map((x, i) => `<div class="news-it"><span class="rank">${i + 1}</span><div>${x.label ? `<span class="tag">${esc(x.label)}</span>` : ''}<div class="ttl mt4">${link(x.url, x.t)}</div>${x.why ? `<div class="why">${esc(x.why)}</div>` : ''}<div class="meta">${esc(x.src || '')}</div></div></div>`).join('') + '<div class="divider" style="margin:6px 0"></div>' : ''}
        ${(n.latest || []).map(x => `<div class="news-it"><div><div class="ttl">${link(x.url, x.t)}</div><div class="meta">${esc(x.src || '')}${x.ago ? ' · ' + esc(x.ago) : ''}</div></div></div>`).join('')}
        <button class="more" data-act="sheet" data-key="news">뉴스 ${isNum(n.total) ? n.total + '건 ' : ''}전체 보기 ${ICON.chev}</button>
      </div>`;
      return { body, sum: n.updatedAt ? `${esc(fTime(n.updatedAt))} 정리` : '', partial: !!n.partial };
    },
  });

  sections.push({
    id: 'home-week', title: '이번 주 일정', cls: 'home-sub',
    get needs() { return req(M.week, ['calendar']); }, get optional() { return opt(M.week); }, freq: 'live',
    build(src) {
      const w = M.week ? M.week(src) : null;
      if (!w) return { body: '<div class="card"><div class="empty">일정을 정리하지 못했어요</div></div>' };
      const body = `<div class="card">
        ${w.blackout && w.blackout.on ? `<div class="inbox row between" style="margin-bottom:8px"><span class="small strong">FOMC 블랙아웃 중</span><span class="small muted">${esc(w.blackout.meeting ? fKMD(w.blackout.meeting) + ' 회의까지' : '')}</span></div>` : ''}
        ${(w.days || []).length ? w.days.map(d => `<div class="day"><div class="day-hd"><span class="${d.today ? 'today' : ''}">${esc(d.rel || '')}</span><span class="muted" style="font-weight:500">${esc(fKMD(d.date))} (${DOW[pd(d.date).getDay()]})</span></div>
          ${d.items.length ? d.items.map(it => `<div class="ev"><span class="tag">${esc(it.cat || '')}</span><span class="ttl">${esc(it.t)}</span>${it.val ? `<span class="val">${esc(it.val)}</span>` : ''}</div>
            ${it.result ? `<div class="result"><div class="row between"><span class="small strong">발표 결과</span>${badge(it.result.verdict, it.result.lv || 'blue')}</div>
              <div class="rgrid"><div>실제<b>${esc(it.result.actual ?? '—')}</b></div><div>예상<b>${esc(it.result.fc ?? '—')}</b></div><div>이전<b>${esc(it.result.prev ?? '—')}</b></div></div>
              ${it.result.note ? `<p class="small mt8" style="color:var(--t2)">${esc(it.result.note)}</p>` : ''}${it.result.src || it.result.prevNote ? `<p class="xs muted mt4">${esc([it.result.src, it.result.prevNote ? '이전 ' + it.result.prevNote : ''].filter(Boolean).join(' · '))}</p>` : ''}</div>` : ''}`).join('') : '<div class="small muted" style="padding:6px 0">예정된 발표가 없어요</div>'}
        </div>`).join('') : '<div class="empty">이번 주 일정이 없어요</div>'}
        <button class="more" data-act="sheet" data-key="calendar">캘린더 전체 보기 ${ICON.chev}</button>
      </div>`;
      return { body, partial: !!w.partial };
    },
  });

  sections.push({
    id: 'home-auction', title: '국채 경매', cls: 'home-sub',
    get needs() { return req(M.auctionToday, ['auctions']); }, get optional() { return opt(M.auctionToday); }, freq: 'live',
    build(src) {
      const a = M.auctionToday ? M.auctionToday(src) : null;
      const body = a ? `<div class="card tight tap banner" role="button" tabindex="0" data-act="sheet" data-key="auction">
          <span class="em" style="background:var(--blue-bg);color:var(--blue)">${ICON.bank}</span>
          <div style="flex:1;min-width:0"><div class="label">${esc(a.when || (a.date ? fKMD(a.date) + ' 경매' : '경매'))}</div><div class="strong" style="font-size:16px">${esc(a.title)}${a.amount ? ' · ' + esc(a.amount) : ''}</div>${a.settle ? `<div class="small muted">결제일 ${esc(fKMD(a.settle))}</div>` : ''}</div>
          ${badge(a.status, a.lv || 'neu')}${chev()}</div>`
        : `<div class="card tight tap banner" role="button" tabindex="0" data-act="sheet" data-key="auction"><span class="em" style="background:var(--fill);color:var(--t3)">${ICON.bank}</span><div style="flex:1"><div class="strong">예정된 경매가 없어요</div><div class="small muted">경매 달력 보기</div></div>${chev()}</div>`;
      return { body };
    },
  });

  MT.info.signals = { t: '오늘의 시장 신호', b: `<p>각 탭의 대표 지표 6개가 지금 어느 쪽을 가리키는지 모았어요. 판정 문구(Risk-Off, 경색, 고압, 정상 등)는 원본 사이트의 판정을 그대로 가져왔어요.</p><p class="mt12 small muted">위험 쪽(빨강) 신호 개수를 단순히 센 거예요. 신호마다 무게를 두는 집계 규칙은 아직 정하지 않았어요.</p><p class="mt8 small muted">‘지난 확인 때’ 표시는 이 기기에서 마지막으로 본 판정과 달라진 신호예요.</p>` };

  MT.tabs.home = {
    sections,
    layout: S => `<div class="home-grid" style="margin-top:16px">
      <div class="col">${S['home-signals']}${S['home-stats']}${S['home-news']}</div>
      <div class="col">${S['home-week']}${S['home-auction']}
        <div class="grid g2 home-links">
          <a class="card tight tap" href="https://macromonitor.zbbg.kr/report.html" target="_blank" rel="noopener"><span class="em ico" style="color:var(--good)">${ICON.doc}</span><div class="strong mt8">데일리 시황 ↗</div><div class="small muted">원본 사이트 리포트</div></a>
          <a class="card tight tap" href="https://macromonitor.zbbg.kr" target="_blank" rel="noopener"><span class="em ico" style="color:var(--blue)">${ICON.globe}</span><div class="strong mt8">원본 사이트 ↗</div><div class="small muted">macromonitor.zbbg.kr</div></a>
        </div>
      </div></div>`,
  };
})();
