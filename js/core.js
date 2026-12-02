/* =========================================================
   core.js — 공통 도우미 · 화면 부품 · SVG 차트 엔진
   (DOM 문자열만 만든다. 데이터 계산은 js/model/*, 화면 조립은 js/tabs/*)
   ========================================================= */
window.MT = window.MT || { model: {}, tabs: {}, sheets: {}, info: {} };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; } };
const isNum = v => typeof v === 'number' && isFinite(v);

const ICON = {
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".6" fill="currentColor"/></svg>',
  doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M9 12h6M9 15.5h6M13.5 4v4h4"/></svg>',
  bank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.5L12 4l8.5 5.5M5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 20h17"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/></svg>',
  warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4l9 16H3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4"/></svg>',
};
const chev = () => `<span class="chev" aria-hidden="true">${ICON.chev}</span>`;
const infoBtn = key => `<button class="info" data-act="info" data-key="${esc(key)}" aria-label="설명 보기">${ICON.info}</button>`;

/* ---------- 상태 배지 — 색은 항상 글자 라벨과 함께 ----------
   모델이 수준(lv)을 직접 넘기는 걸 원칙으로 하고, 없으면 아래 표로 추정한다.
   lv: good | warn | bad | crit | neu | blue */
const LEVEL = {
  good: ['안정', '양호', '여유', '정상', '안전', '정상 범위', '성장 팽창', '위안화 강세', '자본 확산', 'Risk-On', '성장주 우위', '경기 확장', '건강한 자금 대기', '냉각', '완화', '안도 신호', '상승 베팅 우위', '정상 모드', '진짜 랠리', '정상 유입', '정상 랠리', '성장 확증', '건강한 성장', '유동성 방출', '전국적 확장 국면 회복'],
  warn: ['마찰', '주의', '경계', '둔화 감시', '혼조', '일시 위축', '분산 및 대기', '조용한 뱅크런', '가짜 랠리 주의', '둔화', '강세 괴리'],
  bad: ['경색', '위험', '고압', 'Risk-Off', '안전자산 도피', '침체 확증', '유동성 파킹', '가열', '압력', '예금 이탈 심화', '약세 괴리', '흡수 중', '역성장'],
  crit: ['위기'],
};
function lvl(text) { for (const k in LEVEL) if (LEVEL[k].includes(text)) return k; return 'neu'; }
const badge = (text, level) => text == null || text === '' ? '' : `<span class="badge ${level || lvl(text)}"><i aria-hidden="true"></i>${esc(text)}</span>`;

/* ---------- 숫자 ---------- */
const MINUS = '−';
/** 천 단위 쉼표 + 소수 d자리. 음수는 유니코드 마이너스 */
function nf(v, d = 2) {
  if (!isNum(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return (v < 0 && Number(s.replace(/,/g, '')) !== 0 ? MINUS : '') + s;
}
/** 부호 붙인 값: +1.23% / −1.23% */
function signed(v, d = 2, suf = '%') {
  if (!isNum(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const zero = Number(s.replace(/,/g, '')) === 0;
  return (zero ? '' : v > 0 ? '+' : MINUS) + s + suf;
}
/** 등락 — 색은 중립(회색). 방향은 ▲▼ 기호와 부호로만 보여 준다 */
function delta(v, d = 2, suf = '%', label = '') {
  if (!isNum(v)) return '';
  const r = Number(Math.abs(v).toFixed(d));
  const cls = r === 0 ? 'flat' : v > 0 ? 'up' : 'down';
  const word = cls === 'up' ? '상승' : cls === 'down' ? '하락' : '변동 없음';
  const ar = cls === 'up' ? '▲' : cls === 'down' ? '▼' : '';
  const unit = ({ '%': '퍼센트', '%p': '퍼센트포인트', 'bp': '베이시스포인트', 'B': '십억 달러' })[suf] ?? suf;
  const lab = label ? esc(label) + ' ' : '';
  return `<span class="delta ${cls}"><span class="sr-only">${lab}${word} ${Math.abs(v).toFixed(d)}${unit}</span><span aria-hidden="true">${lab}${ar ? `<span class="ar">${ar}</span>` : ''}${signed(v, d, suf)}</span></span>`;
}
/** 달러 십억: +$1.2B / −$1.2B */
const sB = (v, d = 1) => !isNum(v) ? '—' : (Number(Math.abs(v).toFixed(d)) === 0 ? '$' : v > 0 ? '+$' : MINUS + '$') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + 'B';
/** 달러 금액: $1,234.5B */
const usdB = (v, d = 1) => !isNum(v) ? '—' : (v < 0 ? MINUS : '') + '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + 'B';
const usdT = (v, d = 2) => !isNum(v) ? '—' : (v < 0 ? MINUS : '') + '$' + Math.abs(v).toFixed(d) + 'T';

/* ---------- 날짜 ---------- */
const pad2 = n => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' 또는 Date → 로컬 자정 Date */
const pd = s => s instanceof Date ? s : new Date(String(s).slice(0, 10) + 'T00:00:00');
const fD = d => { d = pd(d); return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`; };
const fM = d => { d = pd(d); return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}`; };
const fShort = d => { d = pd(d); return `${String(d.getFullYear()).slice(2)}.${pad2(d.getMonth() + 1)}`; };
const fMD = d => { d = pd(d); return `${d.getMonth() + 1}/${d.getDate()}`; };
const fKMD = d => { d = pd(d); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
/** 시각 → '오전 10:35' */
function fTime(t) { const d = new Date(t); if (isNaN(d)) return ''; const h = d.getHours(); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad2(d.getMinutes())}`; }
/** 지난 시간 → '3분 전' */
function ago(t) {
  const ms = Date.now() - new Date(t).getTime(); if (!isFinite(ms)) return '';
  const m = Math.round(ms / 60000);
  if (m < 1) return '방금'; if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60); if (h < 24) return `${h}시간 전`;
  return `${Math.round(h / 24)}일 전`;
}
const indexed = a => { const b = a.find(isNum); return a.map(v => isNum(v) && b ? v / b * 100 : null); };
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, del(k) { try { localStorage.removeItem(k); } catch (e) {} } };

/* ---------- 화면 조각 ---------- */
const chipsNav = items => `<nav class="chips" aria-label="섹션 바로가기" style="margin-top:16px">${items.map(([id, nm]) => `<button class="chip" data-act="go" data-target="${esc(id)}">${esc(nm)}</button>`).join('')}</nav>`;
/** 3구간 막대: cuts=[경계1, 경계2] → good | warn | bad. reverse=true면 bad | warn | good */
function zone(val, mn, mx, cuts, labels, reverse = false) {
  if (!isNum(val)) return '';
  const seg = [cuts[0] - mn, cuts[1] - cuts[0], mx - cuts[1]], tot = mx - mn;
  const pos = Math.max(0, Math.min(100, (val - mn) / tot * 100));
  const on = val < cuts[0] ? 0 : val < cuts[1] ? 1 : 2;
  const cls = reverse ? ['bad', 'warn', 'good'] : ['good', 'warn', 'bad'];
  return `<div class="zone" role="img" aria-label="${esc(labels[on] || '')} 구간">
    <div class="zone-track">${cls.map((c, i) => `<span class="${c}${i === on ? ' on' : ''}" style="flex:${seg[i]}"></span>`).join('')}</div>
    <div class="zone-pin" style="left:${pos}%"></div>
    <div class="zone-lbl">${labels.map((l, i) => `<span style="flex:${seg[i]}">${esc(l)}</span>`).join('')}</div></div>`;
}
/** Z-score 막대: −3 ~ +3, |z|<1.5 정상, 1.5~2 주의, ≥2 경고 */
function zzone(val, label) {
  if (!isNum(val)) return '';
  const pos = (Math.max(-3, Math.min(3, val)) + 3) / 6 * 100;
  const a = Math.abs(val), lv = a < 1.5 ? 'good' : a < 2 ? 'warn' : 'bad';
  return `<div class="zone" role="img" aria-label="${esc(label)} Z-score ${nf(val, 2)}">
    <div class="zone-track"><span class="bad${lv === 'bad' && val < 0 ? ' on' : ''}" style="flex:1"></span><span class="warn${lv === 'warn' && val < 0 ? ' on' : ''}" style="flex:.5"></span><span class="good${lv === 'good' ? ' on' : ''}" style="flex:3"></span><span class="warn${lv === 'warn' && val > 0 ? ' on' : ''}" style="flex:.5"></span><span class="bad${lv === 'bad' && val > 0 ? ' on' : ''}" style="flex:1"></span></div>
    <div class="zone-pin" style="left:${pos}%"></div>
    <div class="zone-lbl abs" aria-hidden="true"><span style="left:16.667%">−2σ</span><span style="left:50%">0</span><span style="left:83.333%">+2σ</span></div></div>`;
}
const kv = (label, value, extra = '') => `<div><div class="label">${label}</div><div class="value" style="font-size:20px">${value}</div>${extra}</div>`;
/** 섹션 안에서 일부 값이 비었을 때 쓰는 짧은 안내 */
const missing = (what = '데이터') => `<span class="small muted">${esc(what)}를 받지 못했어요</span>`;

/* =========================================================
   차트 — 가벼운 SVG (세로축 1개 · 2px 선 · 십자선 툴팁 · 표 보기)
   CH[key] = () => cfg  (cfg: labels, series[{name,color,data,dash,w,op}], fmt, xFmt, tipFmt, height, ...)
   ========================================================= */
const CH = {};
const chartState = {};
const SER = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const SAMPLED = '긴 시계열은 일정 간격으로 줄여 그렸어요.';
const wkLabel = arr => arr.map((_, i) => i === arr.length - 1 ? '최근' : `${arr.length - 1 - i}주 전`);
const last = (a, n) => a.slice(-n);
/** 긴 배열을 약 n개 점으로 줄인다 (첫 점·끝 점 유지) */
function thin(arr, n = 90) {
  if (!arr || arr.length <= n) return arr || [];
  const step = (arr.length - 1) / (n - 1), out = [];
  for (let k = 0; k < n; k++) out.push(arr[Math.round(k * step)]);
  return out;
}
function niceStep(range, count) { const raw = range / count, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
function decimalsOf(step) { return Math.max(0, -Math.floor(Math.log10(step) + 1e-9)); }

let tt, live;
function showTT(html, cx, cy) {
  tt = tt || $('#tt'); if (!tt) return;
  tt.innerHTML = html; tt.classList.add('on');
  const w = tt.offsetWidth, h = tt.offsetHeight; let x = cx + 14, y = cy - h - 12;
  if (x + w > innerWidth - 8) x = cx - w - 14;
  if (x < 8) x = 8;
  if (y < 8) y = cy + 16;
  tt.style.left = x + 'px'; tt.style.top = y + 'px';
}
function hideTT() { tt = tt || $('#tt'); if (tt) tt.classList.remove('on'); }
function say(msg) { live = live || $('#live'); if (!live) return; live.textContent = ''; requestAnimationFrame(() => { live.textContent = msg; }); }
const fmtOr = (fmt, v) => isNum(v) ? fmt(v) : '—';

function lineChart(el, cfg) {
  const W = Math.max(260, el.clientWidth), H = cfg.height || 220;
  const P = { l: 6, r: 46, t: 12, b: 26 };
  const n = cfg.labels.length;
  const all = cfg.series.flatMap(s => s.data).concat(cfg.refLines ? cfg.refLines.map(r => r.v) : []).filter(isNum);
  if (!n || !all.length) { el.innerHTML = '<div class="empty">표시할 데이터가 없어요</div>'; return; }
  let mn = Math.min(...all), mx = Math.max(...all);
  if (cfg.zero) { mn = Math.min(mn, 0); mx = Math.max(mx, 0); }
  if (mn === mx) { mn -= 1; mx += 1; }
  const step = niceStep(mx - mn, H < 140 ? 2 : H < 170 ? 3 : 4);
  mn = Math.floor(mn / step) * step; mx = Math.ceil(mx / step) * step;
  const dec = cfg.axisDec ?? decimalsOf(step);
  const X = i => P.l + (W - P.l - P.r) * (n === 1 ? .5 : i / (n - 1));
  const Y = v => P.t + (H - P.t - P.b) * (1 - (v - mn) / (mx - mn));
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="group" aria-roledescription="차트" aria-label="${esc((cfg.aria || '') + '. 방향키로 시점을 옮겨 값을 들을 수 있어요')}" tabindex="0">`;
  (cfg.bands || []).forEach(b => { s += `<rect x="${X(b.from)}" y="${P.t}" width="${Math.max(1, X(b.to) - X(b.from))}" height="${H - P.t - P.b}" style="fill:var(--band-${b.lv})"/>`; });
  for (let v = mn; v <= mx + step / 2; v += step) {
    const y = Y(v);
    s += `<line class="${cfg.zero && Math.abs(v) < step / 2 ? 'zl' : 'gl'}" x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}"/>`;
    s += `<text class="ax" x="${W - P.r + 8}" y="${y + 4}">${esc((cfg.axisFmt || (x => x.toFixed(dec)))(Math.abs(v) < step / 1e6 ? 0 : v))}</text>`;
  }
  (cfg.refLines || []).forEach(r => { s += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(r.v)}" y2="${Y(r.v)}" style="stroke:var(--t3);stroke-width:1.2;stroke-dasharray:4 3;opacity:.8"/>`; });
  const xt = Math.min(cfg.xTicks || 4, n);
  for (let k = 0; k < xt; k++) {
    const i = xt === 1 ? 0 : Math.round(k * (n - 1) / (xt - 1));
    const anchor = xt === 1 ? 'middle' : k === 0 ? 'start' : k === xt - 1 ? 'end' : 'middle';
    s += `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="${anchor}">${esc(cfg.xFmt ? cfg.xFmt(cfg.labels[i]) : cfg.labels[i])}</text>`;
  }
  const base = Y(Math.max(mn, cfg.zero ? 0 : mn));
  cfg.series.forEach((sr, si) => {
    // null 은 선을 끊는다
    const segs = []; let cur = [];
    sr.data.forEach((v, i) => { if (isNum(v)) cur.push([X(i), Y(v)]); else if (cur.length) { segs.push(cur); cur = []; } });
    if (cur.length) segs.push(cur);
    segs.forEach(sg => {
      const d = sg.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L');
      if (cfg.area && si === 0) s += `<path d="M${sg[0][0].toFixed(1)},${base}L${d}L${sg[sg.length - 1][0].toFixed(1)},${base}Z" style="fill:${sr.color};opacity:.1"/>`;
      s += `<path class="ln" d="M${d}" style="stroke:${sr.color};stroke-width:${sr.w || 2}${sr.op ? ';opacity:' + sr.op : ''}${sr.dash ? ';stroke-dasharray:4 3' : ''}"/>`;
    });
    let li = n - 1; while (li >= 0 && !isNum(sr.data[li])) li--;
    if (!sr.dash && li >= 0) s += `<circle class="dotring" cx="${X(li)}" cy="${Y(sr.data[li])}" r="4.5" style="fill:${sr.color}"/>`;
  });
  s += `<g class="xhg" style="display:none"><line class="xh" y1="${P.t}" y2="${H - P.b}"/>${cfg.series.map(sr => `<circle class="dotring" r="4.5" style="fill:${sr.color}"/>`).join('')}</g>`;
  s += `<rect class="ov" x="${P.l}" y="0" width="${W - P.l - P.r}" height="${H - P.b}"/></svg>`;
  el.innerHTML = s;
  const svg = el.querySelector('svg'), g = svg.querySelector('.xhg'), line = g.querySelector('line'), dots = g.querySelectorAll('circle');
  const fmt = cfg.fmt || (v => v.toFixed(2));
  let cur = n - 1;
  function show(i, clientX, clientY, kb) {
    cur = i; g.style.display = '';
    line.setAttribute('x1', X(i)); line.setAttribute('x2', X(i));
    cfg.series.forEach((sr, k) => { const v = sr.data[i]; dots[k].style.display = isNum(v) ? '' : 'none'; if (isNum(v)) { dots[k].setAttribute('cx', X(i)); dots[k].setAttribute('cy', Y(v)); } });
    const rows = cfg.series.map(sr => `<div class="r"><i style="background:${sr.color}"></i><b>${esc(fmtOr(fmt, sr.data[i]))}</b><span>${esc(sr.name)}</span></div>`).join('')
      + (cfg.extraRows || []).map(r => `<div class="r"><i style="background:transparent"></i><b style="font-weight:600">${esc(fmtOr(r.fmt || fmt, r.data[i]))}</b><span>${esc(r.name)}</span></div>`).join('');
    const lab = cfg.tipFmt ? cfg.tipFmt(cfg.labels[i]) : cfg.labels[i];
    if (clientX == null) { const r = svg.getBoundingClientRect(); const v0 = cfg.series.map(sr => sr.data[i]).find(isNum); clientX = r.left + X(i) * r.width / W; clientY = r.top + (isNum(v0) ? Y(v0) : H / 2) * r.height / H; }
    showTT(`<div class="d">${esc(lab)}</div>${rows}`, clientX, clientY);
    if (kb) say(`${lab}, ` + cfg.series.concat(cfg.extraRows || []).map(sr => `${sr.name} ${fmtOr(sr.fmt || fmt, sr.data[i])}`).join(', '));
  }
  function hide() { g.style.display = 'none'; hideTT(); }
  const ov = svg.querySelector('.ov');
  ov.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect(); const px = (e.clientX - r.left) * W / r.width;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - P.l) / (W - P.l - P.r) * (n - 1))));
    show(i, e.clientX, e.clientY);
  });
  ov.addEventListener('pointerleave', hide);
  svg.addEventListener('focus', () => show(cur));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, cur - 1), null, null, true); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(Math.min(n - 1, cur + 1), null, null, true); }
    if (e.key === 'Escape') hide();
  });
}

function barPath(x, base, end, w, r, roundEnd = true) {
  const top = Math.min(base, end), bot = Math.max(base, end), h = bot - top;
  r = Math.min(r, w / 2, h);
  if (!roundEnd || r <= 0) return `M${x},${top}H${x + w}V${bot}H${x}Z`;
  if (end <= base) return `M${x},${bot}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${bot}Z`;
  return `M${x},${top}H${x + w}V${bot - r}Q${x + w},${bot} ${x + w - r},${bot}H${x + r}Q${x},${bot} ${x},${bot - r}Z`;
}
/** signColor: 플러스·마이너스를 중립 두 톤(--pos, --neg)으로 나눈다 */
function barChart(el, cfg) {
  const W = Math.max(260, el.clientWidth), H = cfg.height || 200;
  const P = { l: 6, r: 46, t: 12, b: 26 };
  const n = cfg.labels.length, stacked = cfg.stacked;
  const val = v => isNum(v) ? v : 0;
  const totals = cfg.labels.map((_, i) => stacked ? cfg.series.reduce((a, s) => a + val(s.data[i]), 0) : null);
  const all = stacked ? totals : cfg.series.flatMap(s => s.data).filter(isNum);
  if (!n || !all.length) { el.innerHTML = '<div class="empty">표시할 데이터가 없어요</div>'; return; }
  let mn = Math.min(0, ...all), mx = Math.max(0, ...all);
  if (mn === mx) mx = 1;
  const step = niceStep(mx - mn, H < 140 ? 2 : H < 170 ? 3 : 4);
  mn = Math.floor(mn / step) * step; mx = Math.ceil(mx / step) * step;
  const dec = cfg.axisDec ?? decimalsOf(step);
  const band = (W - P.l - P.r) / n;
  const bw = Math.max(1, Math.min(24, band * (n > 40 ? .7 : .58)));
  const X = i => P.l + band * i + (band - bw) / 2;
  const Y = v => P.t + (H - P.t - P.b) * (1 - (v - mn) / (mx - mn));
  const col = (sr, v) => cfg.signColor ? (v >= 0 ? 'var(--pos)' : 'var(--neg)') : sr.color;
  let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="group" aria-roledescription="차트" aria-label="${esc((cfg.aria || '') + '. 방향키로 시점을 옮겨 값을 들을 수 있어요')}" tabindex="0">`;
  for (let v = mn; v <= mx + step / 2; v += step) {
    const y = Y(v);
    s += `<line class="${Math.abs(v) < step / 2 ? 'zl' : 'gl'}" x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}"/>`;
    s += `<text class="ax" x="${W - P.r + 8}" y="${y + 4}">${esc((cfg.axisFmt || (x => x.toFixed(dec)))(Math.abs(v) < step / 1e6 ? 0 : v))}</text>`;
  }
  const xt = Math.min(cfg.xTicks || 4, n);
  for (let k = 0; k < xt; k++) {
    const i = xt === 1 ? 0 : Math.round(k * (n - 1) / (xt - 1));
    const anchor = n <= 8 ? 'middle' : (k === 0 ? 'start' : k === xt - 1 ? 'end' : 'middle');
    const xx = n <= 8 ? X(i) + bw / 2 : (k === 0 ? X(i) : k === xt - 1 ? X(i) + bw : X(i) + bw / 2);
    s += `<text class="ax" x="${xx}" y="${H - 6}" text-anchor="${anchor}">${esc(cfg.xFmt ? cfg.xFmt(cfg.labels[i]) : cfg.labels[i])}</text>`;
  }
  s += `<g class="bars">`;
  for (let i = 0; i < n; i++) {
    if (stacked) {
      let acc = 0; const lastK = cfg.series.length - 1;
      cfg.series.forEach((sr, k) => {
        const v = val(sr.data[i]); if (v <= 0) return;
        const y0 = Y(acc) - (k > 0 ? 2 : 0), y1 = Y(acc + v);
        if (y0 - y1 > 0.5) s += `<path class="b" data-i="${i}" d="${barPath(X(i), y0, y1, bw, 4, k === lastK)}" style="fill:${sr.color}"/>`;
        acc += v;
      });
    } else {
      cfg.series.forEach(sr => {
        const v = sr.data[i]; if (!isNum(v) || Math.abs(Y(v) - Y(0)) < 0.5) return;
        s += `<path class="b" data-i="${i}" d="${barPath(X(i), Y(0), Y(v), bw, n > 40 ? 1 : 4)}" style="fill:${col(sr, v)}"/>`;
      });
    }
  }
  s += `</g>`;
  for (let i = 0; i < n; i++) s += `<rect class="bar-hit" data-i="${i}" x="${P.l + band * i}" y="0" width="${band}" height="${H - P.b}"/>`;
  s += `</svg>`;
  el.innerHTML = s;
  const svg = el.querySelector('svg'), bars = svg.querySelector('.bars');
  const fmt = cfg.fmt || (v => v.toFixed(2));
  let cur = n - 1;
  function show(i, cx, cy, kb) {
    cur = i; bars.classList.add('dimmed');
    bars.querySelectorAll('.b').forEach(b => b.classList.toggle('hl', +b.dataset.i === i));
    const rows = cfg.series.map(sr => `<div class="r"><i style="background:${col(sr, sr.data[i])}"></i><b>${esc(fmtOr(fmt, sr.data[i]))}</b><span>${esc(sr.name)}</span></div>`).join('') + (stacked ? `<div class="r"><i style="background:transparent"></i><b>${esc(fmtOr(fmt, totals[i]))}</b><span>합계</span></div>` : '')
      + (cfg.extraRows || []).map(r => `<div class="r"><i style="background:transparent"></i><b style="font-weight:600">${esc(fmtOr(r.fmt || fmt, r.data[i]))}</b><span>${esc(r.name)}</span></div>`).join('');
    if (cx == null) { const r = svg.getBoundingClientRect(); cx = r.left + (X(i) + bw / 2) * r.width / W; cy = r.top + r.height / 3; }
    const lab = cfg.tipFmt ? cfg.tipFmt(cfg.labels[i]) : cfg.labels[i];
    showTT(`<div class="d">${esc(lab)}</div>${rows}`, cx, cy);
    if (kb) say(`${lab}, ` + cfg.series.concat(cfg.extraRows || []).map(sr => `${sr.name} ${fmtOr(fmt, sr.data[i])}`).join(', '));
  }
  function hide() { bars.classList.remove('dimmed'); hideTT(); }
  svg.querySelectorAll('.bar-hit').forEach(h => {
    h.addEventListener('pointerenter', e => show(+h.dataset.i, e.clientX, e.clientY));
    h.addEventListener('pointermove', e => show(+h.dataset.i, e.clientX, e.clientY));
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('focus', () => show(cur));
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(Math.max(0, cur - 1), null, null, true); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(Math.min(n - 1, cur + 1), null, null, true); }
  });
}

/** 작은 추세선 — 방향과 무관하게 한 가지 색 */
function sparkline(data) {
  data = (data || []).filter(isNum);
  if (data.length < 2) return '';
  const W = 160, H = 44, n = data.length, mn = Math.min(...data), mx = Math.max(...data);
  const X = i => i / (n - 1) * (W - 6) + 1, Y = v => 4 + (H - 8) * (1 - (v - mn) / ((mx - mn) || 1));
  const p = data.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('L');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="M${p}" fill="none" style="stroke:var(--s1)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/* 차트 카드 — 범례 · 기간 · 표 보기 */
function chartBox(key, o = {}) {
  const per = o.periods ? `<div class="seg" role="group" aria-label="기간">${o.periods.map(p => `<button data-act="period" data-chart="${esc(key)}" data-val="${esc(p)}" aria-pressed="${p === (chartState[key] ?? o.def) ? 'true' : 'false'}">${esc(p)}</button>`).join('')}</div>` : '';
  if (o.periods && chartState[key] == null) chartState[key] = o.def;
  return `<div class="chart-box" data-box="${esc(key)}">
    <div class="chart-tools">${per}<span class="row" style="gap:8px;margin-left:auto"><button class="tbl-toggle" data-act="table" data-chart="${esc(key)}" aria-expanded="false">표로 보기</button></span></div>
    <div class="legend" data-legend="${esc(key)}"></div>
    <div class="chart" data-chart="${esc(key)}"></div>
    <p class="chart-note" data-note="${esc(key)}"></p>
    <div class="chart-table tbl-wrap" data-table="${esc(key)}"></div>
  </div>`;
}
function renderChart(key) {
  const el = document.querySelector(`.chart[data-chart="${key}"]`);
  if (!el || !el.offsetParent || !CH[key]) return;
  let cfg;
  try { cfg = CH[key](); } catch (e) { console.error('chart', key, e); el.innerHTML = '<div class="empty">차트를 그리지 못했어요</div>'; return; }
  if (!cfg) { el.innerHTML = '<div class="empty">표시할 데이터가 없어요</div>'; return; }
  (cfg.type === 'bar' ? barChart : lineChart)(el, cfg);
  const lg = document.querySelector(`[data-legend="${key}"]`);
  if (lg) {
    let h = '';
    if (cfg.series.length > 1 && !cfg.noLegend) h += cfg.series.map(s => `<span><i class="${cfg.type === 'bar' ? 'bk' : 'lk'}" style="${s.dash ? `background:repeating-linear-gradient(90deg,${s.color} 0 4px,transparent 4px 7px)` : `background:${s.color}`}"></i>${esc(s.name)}</span>`).join('');
    (cfg.legendBands || []).forEach(b => h += `<span><i class="band" style="background:var(--band-${b.lv});box-shadow:inset 0 0 0 1px var(--line)"></i>${esc(b.name)}</span>`);
    (cfg.refLines || []).filter(r => r.name).forEach(r => h += `<span><i class="lk" style="background:repeating-linear-gradient(90deg,var(--t3) 0 4px,transparent 4px 7px)"></i>${esc(r.name)}</span>`);
    if (cfg.signColor) { const [p, m] = cfg.signLegend || ['플러스', '마이너스']; h += `<span><i class="bk" style="background:var(--pos)"></i>${esc(p)}</span><span><i class="bk" style="background:var(--neg)"></i>${esc(m)}</span>`; }
    lg.innerHTML = h; lg.style.display = h ? '' : 'none';
  }
  const nt = document.querySelector(`[data-note="${key}"]`);
  if (nt) nt.textContent = cfg.note || '';
  const tb = document.querySelector(`[data-table="${key}"]`);
  if (tb && tb.classList.contains('on')) tb.innerHTML = chartTable(cfg);
}
function chartTable(cfg) {
  const n = cfg.labels.length;
  const fmt = cfg.fmt || (v => v.toFixed(2));
  const cols = cfg.series.concat(cfg.extraRows || []);
  const idx = [...Array(n).keys()];
  const order = cfg.type === 'bar' && n <= 12 ? idx : idx.reverse();
  return `<table class="tbl"><thead><tr><th>${esc(cfg.tableHead || '시점')}</th>${cols.map(s => `<th>${esc(s.name)}</th>`).join('')}</tr></thead><tbody>${order.map(i => `<tr><td>${esc(cfg.tipFmt ? cfg.tipFmt(cfg.labels[i]) : cfg.xFmt ? cfg.xFmt(cfg.labels[i]) : cfg.labels[i])}</td>${cols.map(s => `<td>${esc(fmtOr(s.fmt || fmt, s.data[i]))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function renderChartsIn(root) { if (root) $$('.chart[data-chart]', root).forEach(el => renderChart(el.dataset.chart)); }

/* ---------- 데이터 신선도 (원본 사이트 dsFreshness 와 같은 기준) — app.js 와 홈이 같이 쓴다 ---------- */
(function () {
  /* ---------- 데이터 신선도 (원본 사이트와 같은 기준) ---------- */
  const FRESH = {
    daily: { warn: 2, label: '일간' }, market: { warn: 1, label: '시장 일간' }, etf_flow: { warn: 4, label: 'ETF 흐름' },
    weekly: { warn: 10, label: '주간' }, weekly_lag: { warn: 14, label: '주간' }, monthly: { warn: 45, label: '월간' },
    quarterly: { warn: 100, label: '분기' }, event: { warn: 95, label: '이벤트' }, auction: { warn: 4, label: '경매 일정' }, live: { warn: 0, label: '실시간' },
  };
  const HOLI = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-10-12', '2026-11-11', '2026-11-26', '2026-12-25',
    '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25', '2027-12-24']);
  const U = ymd => { const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  const add = (ymd, n) => new Date(U(ymd) + n * 864e5).toISOString().slice(0, 10);
  const wkend = ymd => { const w = new Date(U(ymd)).getUTCDay(); return w === 0 || w === 6 || HOLI.has(String(ymd).slice(0, 10)); };
  const todayKST = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  const calDays = (a, b) => Math.round((U(b) - U(a)) / 864e5);
  function bizDays(a, b) { const c = calDays(a, b); if (c <= 0) return 0; if (c > 60) return Math.round(c * 5 / 7); let n = 0; for (let d = add(a, 1); d <= b; d = add(d, 1)) if (!wkend(d)) n++; return n; }
  function prevBiz(t) { let d = add(t, -1); while (wkend(d)) d = add(d, -1); return d; }
  function normDate(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number' || v instanceof Date) { const d = new Date(v); return isNaN(d) ? null : new Date(d.getTime() + 9 * 36e5).toISOString().slice(0, 10); }
    const s = String(v).trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    m = s.match(/^(\d{4})-(\d{2})$/); if (m) return s + '-01';
    const d = new Date(s); return isNaN(d) ? null : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  /** 'ok' | 'warn' | null */
  function freshness(asOf, freq, releasedAt) {
    const a = normDate(asOf); if (!a || !FRESH[freq] || freq === 'live') return null;
    const t = todayKST();
    if (freq === 'market') return a >= prevBiz(t) ? 'ok' : 'warn';
    if (freq === 'daily') return bizDays(a, t) > FRESH.daily.warn ? 'warn' : 'ok';
    return calDays(normDate(releasedAt) || a, t) > FRESH[freq].warn ? 'warn' : 'ok';
  }
  MT.fresh = { FRESH, freshness, normDate, todayKST };
})();
