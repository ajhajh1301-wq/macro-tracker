/* =========================================================
   app.js — 탭 · 섹션 상태(로딩/오류/지연) · 시트 · 이벤트
   탭 모듈 계약 (js/tabs/*.js):
     MT.tabs[tab] = { sections: [ { id, nav, title, info?, needs:[소스], optional?:[소스], freq, build(src) } ] }
     build(src) → { sum, body, asOf?, releasedAt?, partial? }   (src[소스키] = 받은 JSON, src.$meta[키] = {at, cached})
   ========================================================= */
(function () {
  const TABS = ['market', 'home', 'risk', 'liq', 'real', 'global', 'chain'];
  const TAB_OF = { mk: 'market', home: 'home', risk: 'risk', liq: 'liq', real: 'real', gl: 'global', ch: 'chain' };

  const { FRESH, freshness, normDate, todayKST } = MT.fresh;   // 신선도 규칙은 core.js (DOM 없이 Node 점검에서도 쓰려고)

  /* ---------- 섹션 ---------- */
  const secState = {};   // id -> { state, asOf, fresh, cached, at, title, tab, error }
  const skel = () => `<div class="card"><div class="skel" style="width:40%;height:14px"></div><div class="skel" style="width:62%;height:30px;margin-top:12px"></div><div class="skel" style="width:100%;height:12px;margin-top:18px"></div><div class="skel" style="width:86%;height:12px;margin-top:10px"></div></div>`;
  function shell(sec) {
    return `<section class="sec${sec.cls ? ' ' + esc(sec.cls) : ''}" id="${esc(sec.id)}" aria-busy="true"><div class="sec-hd"><h2>${esc(sec.title)}${sec.info ? infoBtn(sec.info) : ''}</h2>
      <div class="sec-meta" data-meta></div><p class="sec-sum" data-sum><span class="skel" style="display:inline-block;width:70%;height:16px"></span></p></div><div data-body>${skel()}</div></section>`;
  }
  function metaHtml(st) {
    const bits = [];
    if (st.asOf) bits.push(`<span>${esc(st.asOfFmt === 'month' ? `${+st.asOf.slice(0, 4)}년 ${+st.asOf.slice(5, 7)}월` : fKMD(st.asOf))} 데이터</span>`);   // 월간 지표는 '10월 1일'이 아니라 '2026년 10월'
    if (st.fresh === 'warn') bits.push(`<span class="badge warn"><i aria-hidden="true"></i>지연</span>`);
    if (st.refreshFailed) bits.push(`<span class="badge warn"><i aria-hidden="true"></i>갱신 실패 · ${esc(ago(st.at))} 값</span>`);
    else if (st.cached) bits.push(`<span class="badge neu"><i aria-hidden="true"></i>${st.peek ? '저장본 · 업데이트 중' : '저장본 ' + esc(ago(st.at))}</span>`);
    if (st.partial) bits.push(`<span class="badge warn"><i aria-hidden="true"></i>일부 누락</span>`);
    return bits.join('');
  }
  function sectionError(sec, msg) {
    return `<div class="card err-card" role="alert"><div class="row" style="gap:10px"><span class="em" style="background:var(--warn-bg);color:var(--warn-t)">${ICON.warn}</span>
      <div style="flex:1;min-width:0"><div class="strong">데이터를 받지 못했어요</div><div class="small muted">${esc(msg || '잠시 뒤 다시 시도해 주세요')}</div></div>
      <button class="btn-sm" data-act="retry" data-sec="${esc(sec.id)}">${ICON.retry}<span>다시 시도</span></button></div></div>`;
  }
  function paint(sec, src, metaFlags) {
    const el = document.getElementById(sec.id); if (!el) return false;
    let out;
    try { out = sec.build(src); } catch (e) { console.error('[build]', sec.id, e); return 'build'; }
    if (!out) return 'build';
    const st = secState[sec.id];
    Object.assign(st, { state: 'ok', refreshFailed: null, asOf: normDate(out.asOf), fresh: out.fresh || freshness(out.asOf, sec.freq, out.releasedAt), partial: !!out.partial }, metaFlags);
    el.querySelector('[data-sum]').innerHTML = out.sum || '';
    el.querySelector('[data-sum]').hidden = !out.sum;
    el.querySelector('[data-body]').innerHTML = out.body || '';
    el.querySelector('[data-meta]').innerHTML = metaHtml(st);
    el.removeAttribute('aria-busy');
    renderChartsIn(el);
    return true;
  }
  async function loadSection(sec, tab, force) {
    const st = secState[sec.id] = Object.assign(secState[sec.id] || {}, { tab, title: sec.title, freq: sec.freq, asOfFmt: sec.asOfFmt });
    const need = sec.needs || [], opt = sec.optional || [];
    const myGen = st.gen = (st.gen || 0) + 1;        // 겹친 호출(재시도·자동 갱신) 중 늦게 끝난 옛 호출이 새 화면을 덮지 않게
    const stale = () => st.gen !== myGen;
    st.loading = true; updateBar();
    // 저장본으로 먼저 그리기 (아직 이번 방문에 그린 적 없을 때만)
    if (!force && st.state !== 'ok') {
      const pk = need.map(k => MT.api.peek(k));
      if (!need.length && opt.length && opt.some(k => MT.api.peek(k))) {   // 선택 소스만 쓰는 섹션(홈): 있는 저장본으로 먼저
        const src = { $meta: {} }; let at = Date.now();
        opt.forEach(k => { const p = MT.api.peek(k); if (p) { src[k] = p.data; src.$meta[k] = p; at = Math.min(at, p.at); } });
        src.$phase = 'peek'; src.$pending = new Set(opt.filter(k => !src.$meta[k]));
        paint(sec, src, { cached: true, peek: true, at });
      } else if (need.length && pk.every(Boolean)) {
        const src = { $meta: {} };
        need.forEach((k, i) => { src[k] = pk[i].data; src.$meta[k] = pk[i]; });
        opt.forEach(k => { const p = MT.api.peek(k); if (p) { src[k] = p.data; src.$meta[k] = p; } });
        src.$phase = 'peek'; src.$pending = new Set();
        paint(sec, src, { cached: true, peek: true, at: Math.min(...pk.map(p => p.at)) });
      }
    }
    const keys = need.concat(opt);
    const proms = keys.map(k => MT.api.get(k, { force }));
    // 선택 소스가 있으면, 필수 소스가 다 오는 대로 먼저 그리고 선택 소스가 올 때마다 다시 그린다 (느린 보조 소스 때문에 기다리지 않게)
    if (opt.length) {
      const got = { $meta: {} }, pending = new Set(keys);
      // 이미 알고 있는 값(이번 방문 값·저장본)으로 미리 채워, 중간 그리기 때 보이던 값이 '받는 중'으로 사라지지 않게
      keys.forEach(k => { const p = MT.api.peek(k); if (p) { got[k] = p.data; got.$meta[k] = p; pending.delete(k); } }); let t = null, needOk = !need.length, done = false;
      const schedule = () => { clearTimeout(t); t = setTimeout(() => { if (!done && needOk && !stale()) paint(sec, Object.assign({}, got, { $meta: Object.assign({}, got.$meta), $phase: 'interim', $pending: new Set(pending) }), (pk => ({ cached: pk, peek: pk, at: Date.now() }))(Object.values(got.$meta).some(m => m && m.peek))); }, 120); };
      if (need.length) Promise.all(proms.slice(0, need.length)).then(() => { needOk = true; schedule(); }).catch(() => {});
      proms.forEach((p, i) => p.then(r => { pending.delete(keys[i]); got[keys[i]] = r.data; got.$meta[keys[i]] = r; schedule(); }, () => { pending.delete(keys[i]); }));
      Promise.allSettled(proms).then(() => { done = true; clearTimeout(t); });
    }
    const all = await Promise.allSettled(proms);
    if (stale()) return;
    st.loading = false;
    const src = { $meta: {}, $phase: 'final', $pending: new Set() }; let failed = null, cached = false, oldest = Date.now();
    all.forEach((r, i) => {
      const k = keys[i];
      if (r.status === 'fulfilled') { src[k] = r.value.data; src.$meta[k] = r.value; if (r.value.cached) { cached = true; oldest = Math.min(oldest, r.value.at); } }
      else if (i < need.length) failed = failed || (MT.api.status[k] && MT.api.status[k].error) || r.reason && r.reason.message;
    });
    // 선택 소스만 쓰는 섹션(홈)인데 하나도 못 받았으면 '일부 누락'이 아니라 오류로
    if (!need.length && opt.length && all.every(r => r.status === 'rejected'))
      failed = (MT.api.status[keys[0]] && MT.api.status[keys[0]].error) || (all[0].reason && all[0].reason.message) || '연결 실패';
    const el = document.getElementById(sec.id); if (!el) return;
    if (failed) {
      if (st.state === 'ok') {                     // 이미 그린 화면(저장본·이전 값)은 그대로 두고 '갱신 실패'만 표시
        st.refreshFailed = failed; st.peek = false;
        el.querySelector('[data-meta]').innerHTML = metaHtml(st);
        updateBar(); return;
      }
      st.state = 'error'; st.error = failed;
      el.querySelector('[data-sum]').hidden = true;
      el.querySelector('[data-body]').innerHTML = sectionError(sec, failed);
      el.querySelector('[data-meta]').innerHTML = ''; el.removeAttribute('aria-busy');
      updateBar(); return;
    }
    const r = paint(sec, src, { cached, peek: false, at: cached ? oldest : Date.now() });
    if (r === 'build') {
      st.state = 'error'; st.error = '화면을 그리다 문제가 생겼어요';
      el.querySelector('[data-sum]').hidden = true;
      el.querySelector('[data-body]').innerHTML = sectionError(sec, '받은 데이터의 모양이 예상과 달라요. 원본 사이트 구조가 바뀌었을 수 있어요.');
      el.removeAttribute('aria-busy');
    }
    updateBar();
  }

  /* ---------- 탭 ---------- */
  const rendered = {};
  let curTab = 'market';
  function renderTab(tab, force) {
    const T = MT.tabs[tab], panel = $('#p-' + tab); if (!T || !panel) return;
    if (!rendered[tab] || force === 'rebuild') {
      panel.innerHTML = T.layout ? T.layout(Object.fromEntries(T.sections.map(s => [s.id, shell(s)])))
        : (T.head ? T.head() : '') + (T.sections.length > 2 && !T.noChips ? chipsNav(T.sections.map(s => [s.id, s.nav || s.title])) : '') + T.sections.map(shell).join('') + (T.foot ? T.foot() : '');
      rendered[tab] = true;
      T.sections.forEach(s => loadSection(s, tab, false));
    } else if (force) {
      T.sections.forEach(s => loadSection(s, tab, force === true));   // true: 수동(강제) · 'soft': 자동(TTL 지난 소스만)
    } else renderChartsIn(panel);
  }
  function showTab(tab, push = true) {
    if (!TABS.includes(tab)) tab = 'market';
    curTab = tab; hideTT();
    $$('.tab').forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    $$('.panel').forEach(p => p.classList.toggle('on', p.id === 'p-' + tab));
    renderTab(tab);
    const tb = $('.tab[data-tab="' + tab + '"]'); if (tb) tb.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (push) history.replaceState(null, '', '#' + tab);
    updateBar();
  }
  function go(target) {
    const tab = TAB_OF[target.split('-')[0]] || 'home';
    showTab(tab);
    const scroll = () => { const el = document.getElementById(target); if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
    requestAnimationFrame(scroll);
  }
  MT.go = go;

  /* ---------- 상단 상태 줄 ---------- */
  let lastRefresh = Date.now();
  function updateBar() {
    const bar = $('#asof'); if (!bar) return;
    const secs = Object.values(secState).filter(s => s.tab === curTab);
    const loading = secs.filter(s => s.loading || (s.state !== 'ok' && s.state !== 'error')).length;
    const err = secs.filter(s => s.state === 'error').length;
    const isSaved = s => s.state === 'ok' && (s.refreshFailed || s.cached && !s.peek);   // 받기 실패 → 저장본·이전 값으로 보여 주는 중
    const saved = secs.filter(isSaved).length;
    const late = secs.filter(s => s.state === 'ok' && !isSaved(s) && s.fresh === 'warn').length;
    const d = new Date(lastRefresh);
    const msg = loading ? '불러오는 중' : err ? `${err}개 섹션 오류` : saved ? `연결 실패 · ${saved}개는 저장본` : late ? `${late}개 섹션 지연` : '모든 데이터 정상';
    const lv = loading ? 'neu' : err ? 'bad' : saved || late ? 'warn' : 'good';
    bar.innerHTML = `<span>${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]}) ${esc(fTime(d))} 확인</span><span class="sep" aria-hidden="true"></span>
      <button class="live ${lv}" data-act="status">${loading ? '<i class="pulse" aria-hidden="true"></i>' : '<i aria-hidden="true"></i>'}${esc(msg)}${chev()}</button>`;
  }
  function statusSheet() {
    const rows = TABS.flatMap(t => (MT.tabs[t] ? MT.tabs[t].sections : []).map(s => ({ s, st: secState[s.id], t })));
    const name = { market: '오늘 시장', home: '홈', risk: '시장 위험', liq: '유동성·금리', real: '실물·물가', global: '글로벌', chain: '온체인' };
    const stTxt = st => !st ? ['아직 안 열었어요', 'neu'] : st.state === 'error' ? ['오류', 'bad'] : st.state !== 'ok' ? ['불러오는 중', 'neu'] : st.refreshFailed ? ['갱신 실패', 'warn'] : st.cached && !st.peek ? ['저장본', 'warn'] : st.fresh === 'warn' ? ['지연', 'warn'] : ['정상', 'good'];
    const srcRows = Object.entries(MT.api.status).sort((a, b) => a[1].label.localeCompare(b[1].label, 'ko'));
    return ['데이터 상태', `<p class="small muted">원본 사이트의 공개 데이터를 그대로 읽어 와요. 주간·월간 지표는 원래 늦게 발표돼요 — 기준보다 더 늦으면 ‘지연’이라고 표시해요.</p>
      ${TABS.map(t => { const r = rows.filter(x => x.t === t); if (!r.length) return ''; return `<div class="label mt16">${name[t]}</div><div class="list">${r.map(({ s, st }) => { const [txt, l] = stTxt(st); return `<div class="li" style="min-height:48px;padding:10px 0"><div class="main"><div class="ttl" style="font-size:15px">${esc(s.title)}</div><div class="desc">${st && st.asOf ? esc(fD(st.asOf)) + ' 데이터 · ' : ''}${esc((FRESH[s.freq] || {}).label || '')}${st && st.error ? ' · ' + esc(st.error) : ''}</div></div>${badge(txt, l)}</div>`; }).join('')}</div>`; }).join('')}
      <details class="more-d"><summary>받아 온 소스 ${srcRows.length}개</summary><div class="d-body"><div class="list">${srcRows.map(([k, v]) => `<div class="li" style="min-height:40px;padding:8px 0"><div class="main"><div class="ttl" style="font-size:14px">${esc(v.label)}</div><div class="desc">${v.at ? esc(ago(v.at)) + ' 받음' : ''}${v.error ? ' · ' + esc(v.error) : ''}</div></div>${badge(v.state === 'ok' ? '정상' : v.state === 'cached' ? '저장본' : v.state === 'loading' ? '받는 중' : '실패', v.state === 'ok' ? 'good' : v.state === 'cached' ? 'warn' : v.state === 'loading' ? 'neu' : 'bad')}</div>`).join('')}</div></div></details>`];
  }

  /* ---------- 시트 ---------- */
  let lastFocus = null, closeT = null;
  function openSheet(title, html) {
    const sheet = $('#sheet'), dim = $('#dim');
    clearTimeout(closeT);
    if (sheet.hidden) lastFocus = document.activeElement;
    $('#sheet-title').textContent = title; $('#sheet-body').innerHTML = html; $('#sheet-body').scrollTop = 0;
    sheet.hidden = false; dim.hidden = false;
    requestAnimationFrame(() => { sheet.classList.add('on'); dim.classList.add('on'); renderChartsIn($('#sheet-body')); });
    document.body.style.overflow = 'hidden';
    setTimeout(() => sheet.querySelector('[data-act="close-sheet"]').focus(), 50);
  }
  function closeSheet() {
    const sheet = $('#sheet'), dim = $('#dim');
    sheet.classList.remove('on'); dim.classList.remove('on'); document.body.style.overflow = ''; hideTT();
    closeT = setTimeout(() => { sheet.hidden = true; dim.hidden = true; }, 280);
    if (lastFocus) lastFocus.focus();
  }
  /** 시트 열기: MT.sheets[key](arg) → [제목, html] 또는 Promise */
  async function sheetOpen(key, arg) {
    const fn = MT.sheets[key]; if (!fn) return;
    let r = fn(arg);
    if (r && r.then) { openSheet('불러오는 중', `<div class="empty">${skel()}</div>`); try { r = await r; } catch (e) { r = ['불러오지 못했어요', `<div class="empty">${esc(e.message || '잠시 뒤 다시 시도해 주세요')}</div>`]; } }
    if (r) openSheet(r[0], r[1]);
  }
  MT.openSheet = openSheet; MT.sheetOpen = sheetOpen;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2200); }
  MT.toast = toast;

  /* ---------- 새로고침 ---------- */
  const AUTO = 10 * 60000;
  function refresh(manual) {
    lastRefresh = Date.now();
    if (manual) { const ic = $('#refresh-ico'); ic.classList.remove('spin'); void ic.offsetWidth; ic.classList.add('spin'); }
    if (manual) MT.api.newRound();                 // 같은 회차 안에서는 소스마다 한 번만 받는다
    Object.keys(rendered).forEach(t => renderTab(t, manual ? true : 'soft'));
    if (MT.onRefresh) MT.onRefresh();
  }
  setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - lastRefresh >= AUTO) refresh(false); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - lastRefresh >= AUTO) refresh(false); });

  /* ---------- 이벤트 ---------- */
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const a = el.dataset.act;
    if (a === 'tab') { e.preventDefault(); showTab(el.dataset.tab); scrollTo({ top: 0 }); }
    else if (a === 'go') { if (!$('#sheet').hidden) closeSheet(); go(el.dataset.target); }
    else if (a === 'info') { const i = MT.info[el.dataset.key]; if (i) openSheet(i.t, i.b); }
    else if (a === 'sheet') sheetOpen(el.dataset.key, el.dataset.arg);
    else if (a === 'close-sheet') closeSheet();
    else if (a === 'status') { const [t, h] = statusSheet(); openSheet(t, h); }
    else if (a === 'retry') { const id = el.dataset.sec; for (const t of TABS) { const s = MT.tabs[t] && MT.tabs[t].sections.find(x => x.id === id); if (s) { const box = document.getElementById(id); box.querySelector('[data-body]').innerHTML = skel(); loadSection(s, t, true); break; } } }
    else if (a === 'period') { chartState[el.dataset.chart] = el.dataset.val; $$(`[data-act="period"][data-chart="${el.dataset.chart}"]`).forEach(b => b.setAttribute('aria-pressed', b === el)); renderChart(el.dataset.chart); }
    else if (a === 'table') { const k = el.dataset.chart, tb = $(`[data-table="${k}"]`); const on = !tb.classList.contains('on'); tb.classList.toggle('on', on); el.setAttribute('aria-expanded', on); el.textContent = on ? '표 닫기' : '표로 보기'; if (on && CH[k]) { const c = CH[k](); tb.innerHTML = c ? chartTable(c) : ''; } }
    else if (a === 'theme') {
      const order = ['system', 'light', 'dark'], cur = store.get('mt-theme') || 'system', nx = order[(order.indexOf(cur) + 1) % 3];
      store.set('mt-theme', nx); applyTheme(); toast({ system: '기기 설정을 따라요', light: '밝은 화면으로 바꿨어요', dark: '어두운 화면으로 바꿨어요' }[nx]);
    }
    else if (a === 'refresh') { refresh(true); toast('최신 데이터를 다시 받고 있어요'); }
    else if (a === 'top') scrollTo({ top: 0, behavior: 'smooth' });
    else if (MT.actions && MT.actions[a]) MT.actions[a](el, e);
  });
  document.addEventListener('keydown', e => {
    const sheet = $('#sheet');
    if (e.key === 'Escape' && !sheet.hidden) closeSheet();
    const rb = e.target.closest && e.target.closest('[role~="button"]');
    if (rb && (e.key === 'Enter' || e.key === ' ') && rb.tagName !== 'BUTTON') { e.preventDefault(); rb.click(); }
    if (e.target.classList && e.target.classList.contains('tab') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const tabs = $$('.tab'), i = tabs.indexOf(e.target), n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      n.focus(); showTab(n.dataset.tab);
    }
    if (e.key === 'Tab' && !sheet.hidden) {
      const f = $$('button, a[href], [tabindex="0"], summary', sheet).filter(x => x.offsetParent);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { renderChartsIn($('#p-' + curTab)); if (!$('#sheet').hidden) renderChartsIn($('#sheet-body')); }, 120); });
  addEventListener('scroll', () => $('#top-btn').classList.toggle('on', scrollY > 600), { passive: true });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h)) showTab(h, false); });

  function applyTheme() {
    const t = store.get('mt-theme') || 'system';
    if (t === 'system') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = t;
    const nm = { system: '기기 설정', light: '밝은 화면', dark: '어두운 화면' }, nx = { system: 'light', light: 'dark', dark: 'system' }[t];
    const ic = {   // 지금 테마를 아이콘으로: 기기 설정(반달) · 밝은(해) · 어두운(달)
      system: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
      light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
      dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>' }[t];
    const b = $('[data-act="theme"]'); if (b) { b.setAttribute('aria-label', `화면 테마: ${nm[t]}. 누르면 ${nm[nx]}`); b.title = `테마: ${nm[t]}`; const sv = b.querySelector('svg'); if (sv) sv.innerHTML = ic; }
    // 브라우저 상단 색도 고른 테마를 따른다 (기기 설정이면 media 별 원래 값)
    $$('meta[name="theme-color"]').forEach(m => { if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || ''; if (t === 'system') m.setAttribute('media', m.dataset.media); else m.setAttribute('media', m.dataset.media.includes(t) ? 'all' : 'not all'); });
    renderChartsIn($('#p-' + curTab));
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderChartsIn($('#p-' + curTab)));

  MT.start = function () {
    applyTheme();
    const h = location.hash.slice(1);
    showTab(TABS.includes(h) ? h : 'market', false);
  };
})();
