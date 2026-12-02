#!/usr/bin/env node
/* 탭 섹션을 Node에서 실제 데이터로 돌려 보는 점검 도구
   사용: node test/run.js <tab> [--full] [--section=<id>]
   - 브라우저와 같은 js 파일(core, api, model/*, tabs/*)을 그대로 불러온다.
   - 원본 API 응답은 30분 동안 디스크에 저장해 다시 쓴다 (원본 서버 부담 최소화).
   - 섹션마다 build() 결과를 글자만 뽑아 보여 주고, 등록된 차트 설정의 길이·NaN을 검사한다. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const CACHE = process.env.MT_CACHE || path.join(require('os').tmpdir(), 'mt-api-cache');
fs.mkdirSync(CACHE, { recursive: true });

// ---- 브라우저 흉내 ----
globalThis.window = globalThis;
const mem = {};
globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length() { return Object.keys(mem).length; } };
globalThis.document = { querySelector: () => null, querySelectorAll: () => [] };
globalThis.requestAnimationFrame = f => setTimeout(f, 0);
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt = {}) => {
  const f = path.join(CACHE, crypto.createHash('md5').update(String(url)).digest('hex') + '.json');
  if (fs.existsSync(f) && Date.now() - fs.statSync(f).mtimeMs < 30 * 60000) {
    const body = fs.readFileSync(f, 'utf8');
    return new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  const r = await realFetch(url, { headers: opt.headers, signal: opt.signal });
  const body = await r.text();
  if (r.ok) fs.writeFileSync(f, body);
  return new Response(body, { status: r.status, headers: { 'Content-Type': 'application/json' } });
};
const load = rel => vm.runInThisContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), { filename: rel });

const args = process.argv.slice(2);
const tab = args.find(a => !a.startsWith('--')) || 'risk';
const full = args.includes('--full');
const only = (args.find(a => a.startsWith('--section=')) || '').split('=')[1];
// index.html 과 같은 순서로 스크립트를 불러온다 (app.js 는 DOM 전용이라 제외, extra 점검 때는 integrate.js 제외)
const order = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"]+)"/g)].map(m => m[1])
  .filter(f => f !== 'js/app.js' && !(tab === 'extra' && f === 'js/tabs/integrate.js'));
for (const f of order) load(f);

const text = h => String(h || '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

(async () => {
  const T = MT.tabs[tab];
  if (!T) { console.error('탭 없음:', tab, Object.keys(MT.tabs)); process.exit(1); }
  let bad = 0;
  for (const sec of T.sections) {
    if (only && sec.id !== only) continue;
    const keys = (sec.needs || []).concat(sec.optional || []);
    const src = { $meta: {} }; const fails = [];
    for (const k of keys) {
      try { const r = await MT.api.get(k); src[k] = r.data; src.$meta[k] = r; }
      catch (e) { if ((sec.needs || []).includes(k)) fails.push(`${k}: ${e.message}`); }
    }
    console.log(`\n■ ${sec.id} · ${sec.title}  [needs ${(sec.needs || []).join(', ')}${sec.optional ? ' | opt ' + sec.optional.join(', ') : ''}] freq=${sec.freq}`);
    if (fails.length) { console.log('  ✗ 소스 실패:', fails.join(' / ')); bad++; continue; }
    const before = new Set(Object.keys(CH));
    let out;
    try { out = sec.build(src); } catch (e) { console.log('  ✗ build 오류:', e.stack.split('\n').slice(0, 4).join('\n    ')); bad++; continue; }
    if (!out) { console.log('  ✗ build 가 빈 값을 돌려줌'); bad++; continue; }
    console.log('  asOf:', out.asOf, out.releasedAt ? 'released: ' + out.releasedAt : '', out.partial ? '(일부 누락)' : '');
    console.log('  요약:', text(out.sum));
    const body = text(out.body);
    console.log('  본문:', full ? body : body.slice(0, 900) + (body.length > 900 ? ` …(+${body.length - 900}자)` : ''));
    if (/undefined|NaN|\[object Object\]|null/.test(body + text(out.sum))) { console.log('  ⚠ 본문에 undefined/NaN/null/[object Object] 가 보여요:', (body + ' ' + text(out.sum)).match(/.{0,40}(undefined|NaN|\[object Object\]|null).{0,40}/g).slice(0, 5)); bad++; }
    // 이번 build 가 쓰는 차트 검사 (chartBox 로 들어간 key)
    const keysUsed = [...String(out.body).matchAll(/data-chart="([^"]+)"/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i && !/^\s*$/.test(v));
    for (const k of keysUsed) {
      if (!CH[k]) { console.log(`  ✗ 차트 ${k}: CH 에 등록 안 됨`); bad++; continue; }
      let c; try { c = CH[k](); } catch (e) { console.log(`  ✗ 차트 ${k} 설정 오류:`, e.message); bad++; continue; }
      if (!c) { console.log(`  · 차트 ${k}: 데이터 없음 (빈 상태 표시)`); continue; }
      const n = c.labels.length, probs = [];
      c.series.forEach(s => { if (s.data.length !== n) probs.push(`${s.name} 길이 ${s.data.length}≠${n}`); if (s.data.some(v => v !== null && !(typeof v === 'number' && isFinite(v)))) probs.push(`${s.name}에 숫자 아닌 값`); });
      const lastVals = c.series.map(s => `${s.name}=${(() => { const v = [...s.data].reverse().find(x => typeof x === 'number'); return v == null ? '—' : (c.fmt ? c.fmt(v) : v); })()}`).join(', ');
      console.log(`  ${probs.length ? '✗' : '·'} 차트 ${k}: ${c.type || 'line'} ${n}점 · 마지막 ${lastVals}${probs.length ? ' · 문제: ' + probs.join('; ') : ''}`);
      if (probs.length) bad++;
    }
  }
  console.log(`\n${bad ? '✗ 문제 ' + bad + '건' : '✓ 문제 없음'}`);
  process.exit(bad ? 1 : 0);
})();
