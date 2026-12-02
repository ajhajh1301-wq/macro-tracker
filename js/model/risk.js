/* =========================================================
   model/risk.js — 시장 위험 탭 1부: 금융 배관 · 변동성 (DOM 없음, 순수 함수)
   원본: index.html loadS1 · renderPipe(3959~) · pipeViz.model/pressure · pipeAggregate(3945)
         · renderVIX/MOVE(4902) · calcRollingZ(4916) · renderZBar(4925) · renderZScore(4941)
   ========================================================= */
(function () {
  const M = MT.model;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null);
  const pf = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
  const f2 = v => (v == null ? '—' : nf(v, 2));
  const f3 = v => (v == null ? '—' : nf(v, 3));
  const sg = (v, d) => (v == null ? '—' : signed(v, d, ''));
  const bB0 = v => (v == null ? '—' : '$' + nf(v, Math.abs(v) < 10 ? 1 : 0) + 'B');   // 원본 fB($1,234B) — $10B 미만은 소수 1자리
  const bB1 = v => (v == null ? '—' : '$' + nf(v, 1) + 'B');
  const bT3 = v => (v == null ? '—' : '$' + (v / 1000).toFixed(3) + 'T'); // 원본 fT: $1.234T
  const dot = d => (d ? String(d).slice(0, 10).replace(/-/g, '.') : '—');
  /** 'November 27, 2026' 같은 문자열 → 'YYYY-MM-DD' */
  const ymd = s => {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    const d = new Date(s); return isNaN(d) ? null : `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };

  /* ---------- 신호 공통 (원본 SIG_STYLE · PIPE_LABEL · pipeViz) ---------- */
  const SIG = {
    g: { label: '안정', lv: 'good', pri: 0 },
    a: { label: '주의', lv: 'warn', pri: 1 },
    r: { label: '위험', lv: 'bad', pri: 2 },
    k: { label: '위기', lv: 'crit', pri: 3 },
    n: { label: '수신 실패', lv: 'neu', pri: -1 },
  };
  const PIPE_LABEL = { g: '안정', a: '마찰', r: '경색', k: '위기', n: '수신 실패' };
  const NAMES = ['중앙은행 유동성', '단기자금시장', '글로벌 달러·환율', '신용·실물 리스크'];
  const OPEN = { g: 1, a: 0.6, r: 0.3, k: 0.08, n: null };
  // 구간 압력 0~1: 신호 구역 [하한, 상한] 안에서 '최악 신호인 행 비율'만큼 (원본 pipeViz.pressure)
  const ZONE = { g: [0.12, 0.32], a: [0.44, 0.66], r: [0.72, 0.88], k: [0.91, 0.99] };
  const PRI = { g: 0, a: 1, r: 2, k: 3 };
  function pressure(rows, sig) {
    if (!ZONE[sig]) return null;
    const real = (rows || []).map(r => r && r.sig).filter(x => PRI[x] !== undefined);
    const share = real.length ? real.filter(x => PRI[x] >= PRI[sig]).length / real.length : 1;
    const [lo, hi] = ZONE[sig];
    return sig === 'g' ? lo + (hi - lo) * (1 - share) : lo + (hi - lo) * share;
  }
  // 개도 → 하류 유량(지나온 밸브 개도의 최솟값). 수신 실패 밸브는 윗단 값을 이어 '추정' (원본 pipeViz.model)
  function flowModel(sigs, press) {
    let flow = 1, est = false;
    return sigs.map((s, i) => {
      const sc = OPEN[s] !== undefined ? s : 'n', inflow = flow, o = OPEN[sc];
      if (o == null) est = true; else flow = Math.min(flow, o);
      return { s: sc, open: o, inflow, outflow: flow, est,
        press: sc === 'n' ? null : (press[i] != null ? press[i] : (ZONE[sc] ? (ZONE[sc][0] + ZONE[sc][1]) / 2 : null)) };
    });
  }
  // 행 신호 → 구간 종합: 전부 'n'이면 'n', 아니면 실제 신호 중 최악 + 'n' 섞임 여부 (원본 pipeAggregate)
  function aggregate(rows) {
    const sigs = rows.map(r => (SIG[r && r.sig] ? r.sig : 'n'));
    const real = sigs.filter(s => s !== 'n');
    if (!real.length) return { sig: 'n', partial: false };
    const sig = real.reduce((w, s) => (SIG[s].pri > SIG[w].pri ? s : w), real[0]);
    return { sig, partial: real.length < sigs.length };
  }
  /** 지표 행 — 배지는 원본 badgeText, 없으면 신호 라벨. 'n'은 항상 '수신 실패' */
  function row(n, sig, badgeText, v, d, f, extra) {
    const s = SIG[sig] ? sig : 'n';
    return Object.assign({ n, sig: s, st: s === 'n' ? SIG.n.label : (badgeText || SIG[s].label), lv: SIG[s].lv,
      open: OPEN[s] == null ? null : Math.round(OPEN[s] * 100), v, d, f: f || [] }, extra || {});
  }
  // 표본 표준편차 Z-score (원본 renderPipe 안 zScore · zCalc)
  const mean = arr => { const v = arr.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const std = (arr, mu) => { const v = arr.filter(x => x != null); if (v.length < 2) return null; return Math.sqrt(v.map(x => (x - mu) ** 2).reduce((a, b) => a + b, 0) / (v.length - 1)); };
  const zScore = (val, arr) => { const mu = mean(arr); if (mu == null) return null; const s = std(arr, mu); if (!s) return null; return (val - mu) / s; };
  function zCalc(val, arr) {
    const v = arr.filter(x => x != null && !isNaN(x));
    if (v.length < 4) return null;
    const mu = v.reduce((a, b) => a + b, 0) / v.length;
    const va = v.map(x => (x - mu) ** 2).reduce((a, b) => a + b, 0) / (v.length - 1);
    return va === 0 ? 0 : (val - mu) / Math.sqrt(va);
  }

  /* 뉴욕 연준 소스(SOFR·ON RRP·SRF) — api.js 에 등록돼 있을 때만 쓴다 (원본은 브라우저에서 직접 호출) */
  const NYFED = ['nyfedSofr', 'nyfedRrp', 'nyfedSrf'];
  const known = k => { try { return !!(MT.api && MT.api.resolve(k)); } catch (e) { return false; } };
  const PLUMB_SRC = ['h41', 'fred/IORB/2', 'ofrNypd', 'dxy', 'jpy', 'ofrFsi', 'pipe3'];

  /* =========================================================
     금융 배관 — 4구간 밸브 (원본 renderPipe)
     ========================================================= */
  M.plumb = function (src) {
    const h41 = src.h41 || {}, hs = h41.series || {};
    const at = (k, i = 0) => (hs[k] && hs[k][i] != null ? hs[k][i] : null);
    const h41Date = ymd(hs.labels && hs.labels[0]);

    /* ── PIPE 0: 중앙은행 유동성 (H.4.1) ── */
    const rc = at('reserve_credit'), tga = at('tga'), rrpT = at('rrp_total'), rrpF = at('rrp_foreign'), res = at('reserve_balances');
    const onRRP = rrpT != null && rrpF != null ? +(rrpT - rrpF).toFixed(1) : (at('on_rrp_domestic') != null ? at('on_rrp_domestic') : rrpT);
    const hRC = hs.reserve_credit || [], hTGA = hs.tga || [], hRRP = hs.on_rrp_domestic || [], hRES = hs.reserve_balances || [];
    const hN = hRC.length;
    // ① LPI: 순유동성 = 총자산(reserve credit) − TGA − ON RRP(국내), 52주 Z-score
    const nl = rc != null && tga != null && onRRP != null ? rc - tga - onRRP : null;
    const nlHist = hRC.map((v, i) => (v != null && hTGA[i] != null && hRRP[i] != null ? v - hTGA[i] - hRRP[i] : null));
    const lpiZ = nl != null ? zScore(nl, nlHist) : null;
    const lpiSig = lpiZ == null ? 'n' : lpiZ < -2.0 ? 'r' : lpiZ < -1.5 ? 'a' : 'g';
    // ② 준비금 잠식 속도: |ΔReserves| / (|ΔTGA| + |ΔON RRP|), 4주 평균 · 12주 Z-score
    const ratioAt = i => {
      const dr = hRES[i] != null && hRES[i + 1] != null ? Math.abs(hRES[i] - hRES[i + 1]) : null;
      const dt = hTGA[i] != null && hTGA[i + 1] != null ? Math.abs(hTGA[i] - hTGA[i + 1]) : null;
      const dp = hRRP[i] != null && hRRP[i + 1] != null ? Math.abs(hRRP[i] - hRRP[i + 1]) : null;
      if (dr == null || dt == null || dp == null) return null;
      const den = dt + dp;
      return den > 0.01 ? dr / den : null;
    };
    const ratioNow = ratioAt(0);
    const r4 = [0, 1, 2, 3].map(ratioAt).filter(v => v != null);
    const ma4 = r4.length ? r4.reduce((a, b) => a + b, 0) / r4.length : null;
    const r12 = Array.from({ length: 12 }, (_, i) => ratioAt(i)).filter(v => v != null);
    const absZ = ratioNow != null ? zScore(ratioNow, r12) : null;
    const absSig = ma4 == null && absZ == null ? 'n'
      : (ma4 != null && ma4 > 1.5) || (absZ != null && absZ > 2.0) ? 'r'
      : (ma4 != null && ma4 > 1.0) || (absZ != null && absZ > 1.5) ? 'a' : 'g';
    // ③ Reserves + ON RRP 버퍼, 12주 Z-score
    const buf = res != null && onRRP != null ? res + onRRP : null;
    const bufT = buf != null ? buf / 1000 : null;
    const bufHist = hRES.map((r, i) => (r != null && hRRP[i] != null ? r + hRRP[i] : null)).slice(0, 12);
    const bufZ = buf != null ? zScore(buf, bufHist) : null;
    let bufSig;
    if (bufT == null && bufZ == null) bufSig = 'n';
    else if (bufT != null && bufT < 3.0 && bufZ != null && bufZ < -3.0) bufSig = 'k';
    else if ((bufT != null && bufT < 3.0) || (bufZ != null && bufZ < -2.0)) bufSig = 'r';
    else if ((bufT != null && bufT < 3.2) || (bufZ != null && bufZ < -1.5)) bufSig = 'a';
    else bufSig = 'g';
    const nlTxt = nl != null ? '$' + (nl / 1000).toFixed(3) + 'T' : '—';
    const bufTxt = bufT != null ? '$' + bufT.toFixed(3) + 'T' : '—';
    const p0 = [
      row('동적 유동성 가용지수 (LPI)', lpiSig, null,
        `순유동성 ${nlTxt} · Z-score ${f2(lpiZ)}`,
        '시장에서 실제로 돌고 있는 달러 양을 어림한 값이에요. 연준 자산에서 재무부 계좌(TGA)와 역레포(ON RRP)에 묶인 돈을 빼서 구해요. 지난 52주와 비교한 Z-score가 많이 낮을수록 돈줄이 조여진 상태예요.',
        ['순유동성 = Reserve Bank credit − TGA − 국내 ON RRP',
          `= ${bB0(rc)} − ${bB0(tga)} − ${bB0(onRRP)} = ${nlTxt}`,
          `LPI(Z-score) = (현재 순유동성 − 52주 평균) ÷ 52주 표준편차 = ${f2(lpiZ)}`,
          '기준: Z-score < −2.0 위험 · < −1.5 주의 · 그 외 안정',
          `국내 ON RRP = 전체 역레포 − 해외 기관 몫 = ${bB1(rrpT)} − ${bB1(rrpF)} = ${bB1(onRRP)}`,
          `H.4.1 ${hN}주 기록${h41Date ? ` · 최신 ${dot(h41Date)} 발표` : ''}`,
          '유동성 탭의 순유동성은 TGA·ON RRP를 매일 잔고로 계산해 이 값(주간 H.4.1 기준)과 조금 달라요.']),
      row('지급준비금 잠식 속도', absSig, null,
        `비율 ${f2(ratioNow)} · 4주 평균 ${f2(ma4)} · Z-score ${f2(absZ)}`,
        '은행 준비금이 한 주 동안 움직인 폭을 TGA·역레포가 움직인 폭과 견줘 본 값이에요. 1보다 크면 준비금이 다른 두 계좌보다 더 크게 흔들린다는 뜻이라, 은행 쪽 여유 자금이 직접 깎이고 있을 수 있어요. 한 주만 튄 건지는 4주 평균과 12주 Z-score로 걸러 봐요.',
        ['비율 = |Δ준비금| ÷ (|ΔTGA| + |ΔON RRP|)',
          `현재 ${f2(ratioNow)} · 4주 평균 ${f2(ma4)} · 12주 Z-score ${f2(absZ)}`,
          '기준: 4주 평균 > 1.5 또는 Z-score > 2.0 → 위험',
          '　　　4주 평균 > 1.0 또는 Z-score > 1.5 → 주의']),
      row('Reserves + ON RRP 버퍼', bufSig, null,
        `${bufTxt} · Z-score ${f2(bufZ)}`,
        '은행이 연준에 맡겨 둔 준비금에 역레포 잔액을 더한 값이에요. 단기자금시장이 급할 때 꺼내 쓸 수 있는 여유분이라, 줄어들수록 작은 충격에도 금리가 튀기 쉬워요. $3T 밑이면 위험, $3.2T 밑이면 주의로 봐요.',
        ['준비금 + ON RRP(국내)',
          `= ${bB0(res)} + ${bB0(onRRP)} = ${bufTxt}`,
          `12주 Z-score ${f2(bufZ)}`,
          '기준: < $3.0T 이면서 Z-score < −3.0 → 위기',
          '　　　< $3.0T 또는 Z-score < −2.0 → 위험',
          '　　　< $3.2T 또는 Z-score < −1.5 → 주의']),
    ];

    /* ── PIPE 1: 단기자금시장 ── */
    const sofrRec = src.nyfedSofr && src.nyfedSofr.refRates && src.nyfedSofr.refRates[0];
    const sofr = sofrRec ? num(sofrRec.percentRate) : null;
    const sofrDate = sofrRec ? sofrRec.effectiveDate || null : null;
    const iorbObs = ((src['fred/IORB/2'] || {}).observations || []).filter(o => o.value !== '.');
    const iorb = iorbObs[0] ? pf(iorbObs[0].value) : null;
    const spread = sofr != null && iorb != null ? sofr - iorb : null;
    // ON RRP (뉴욕 연준 일간) → Moment of Truth 모드 (<$100B Active · <$50B Critical · <$10B Zero)
    const rrpOps = (src.nyfedRrp && src.nyfedRrp.repo && src.nyfedRrp.repo.operations) || [];
    const rrpValB = rrpOps[0] ? rrpOps[0].totalAmtAccepted / 1e9 : null;
    const rrpPrevB = rrpOps[1] ? rrpOps[1].totalAmtAccepted / 1e9 : null;
    const rrpDeltaB = rrpValB != null && rrpPrevB != null ? rrpValB - rrpPrevB : null;
    const motMode = rrpValB == null ? null : rrpValB < 10 ? 'zero' : rrpValB < 50 ? 'critical' : rrpValB < 100 ? 'active' : null;
    const MOT = { zero: ['Moment of Truth · Zero', 'bad'], critical: ['Moment of Truth · Critical', 'bad'], active: ['Moment of Truth · Active', 'warn'] };
    // SOFR–IORB (일반: >5bp 위험 · >3bp 주의 | MoT: >2bp 위험 · >0bp 주의)
    const spBp = spread != null ? spread * 100 : null;
    const spreadSig = spBp == null ? 'n' : motMode != null ? (spBp > 2 ? 'r' : spBp > 0 ? 'a' : 'g') : (spBp > 5 ? 'r' : spBp > 3 ? 'a' : 'g');
    // SRF (하루 2회 운용 → 날짜별 합계, 최근 5영업일 중 사용일수 · 최신일 사용액)
    const srfOps = (src.nyfedSrf && src.nyfedSrf.repo && src.nyfedSrf.repo.operations) || [];
    const srfByDay = {};
    for (const o of srfOps) srfByDay[o.operationDate] = (srfByDay[o.operationDate] || 0) + (o.totalAmtAccepted || 0);
    const srfDays = Object.keys(srfByDay).sort().reverse().slice(0, 5);
    const srfUsed = srfDays.filter(d => srfByDay[d] > 0).length;
    const srfLatestB = srfDays[0] ? srfByDay[srfDays[0]] / 1e9 : null;
    const srfSig = srfLatestB == null ? 'n' : srfUsed >= 3 || srfLatestB > 1 ? 'r' : srfLatestB > 0 ? 'a' : 'g';
    // 프라이머리 딜러 순포지션 (OFR NYPD, 최근 52주 Z-score → WSS)
    const nypd = src.ofrNypd;
    const ofrSer = m => ((nypd && nypd[m] && nypd[m].timeseries && nypd[m].timeseries.aggregation) || []).map(([date, val]) => ({ date, val })).filter(d => d.val != null);
    const netSer = (sbM, slM) => { const sb = ofrSer(sbM), sl = ofrSer(slM); const slMap = Object.fromEntries(sl.map(d => [d.date, d.val])); return sb.map(d => ({ date: d.date, net: d.val - (slMap[d.date] != null ? slMap[d.date] : 0) })); };
    const billsSer = netSer('NYPD-PD_SB_T_L30-A', 'NYPD-PD_SL_T_L30-A');
    const couponsSer = netSer('NYPD-PD_SB_T_GE30-A', 'NYPD-PD_SL_T_GE30-A');
    const bills52 = billsSer.slice(-52), coupons52 = couponsSer.slice(-52);
    const bLat = billsSer[billsSer.length - 1], cLat = couponsSer[couponsSer.length - 1];
    const zB = bLat ? zCalc(bLat.net, bills52.map(d => d.net)) : null;
    const zC = cLat ? zCalc(cLat.net, coupons52.map(d => d.net)) : null;
    const wss = zB != null && zC != null ? 0.2 * zB + 0.8 * zC : null;
    const dealerSig = zC != null && zC > 2.0 ? 'r' : wss == null ? 'n' : wss > 1.5 ? 'a' : 'g';
    const dealerLevel = zC != null && zC > 2.0 ? '위기' : wss == null ? '수신 실패' : wss > 1.5 ? '주의' : wss > 0 ? '중립' : '여유';
    const netB = d => (d ? '$' + nf(d.net / 1e9, 3) + 'B' : '—');
    // 긴급대출 의존도 (H.4.1 loans)
    const loansSeries = (hs.loans || []).filter(v => v != null);
    const loansNow = loansSeries[0] != null ? loansSeries[0] : null;
    const [lp1, lp2, lp3] = [loansSeries[1], loansSeries[2], loansSeries[3]].map(v => (v != null ? v : null));
    const loansLatest = at('loans') != null ? at('loans') : loansNow;
    const consec3 = lp1 != null && lp2 != null && lp3 != null ? lp1 > lp2 && lp2 > lp3 : false;
    const surge = loansLatest != null && lp1 != null && lp1 > 0 ? loansLatest >= lp1 * 2 : false;
    const loansD = loansLatest != null && lp1 != null ? loansLatest - lp1 : null;
    const loansSig = loansLatest == null ? 'n' : loansLatest >= 100 ? 'k' : loansLatest >= 50 || consec3 ? 'r' : loansLatest >= 10 || surge ? 'a' : 'g';
    const loansLevel = { k: '위기', r: '위험', a: '주의', g: '양호', n: '수신 실패' }[loansSig];
    const nyfedOk = NYFED.every(known);
    const p1 = [
      row('SOFR–IORB 스프레드', spreadSig, null,
        spBp != null ? `SOFR ${sofr.toFixed(2)}% · IORB ${iorb.toFixed(2)}% · 스프레드 ${spBp.toFixed(1)}bp` : `— (${sofr == null ? 'SOFR' : 'IORB'} 수신 실패)`,
        '국채를 맡기고 하룻밤 빌리는 금리(SOFR)에서 연준이 준비금에 주는 이자(IORB)를 뺀 값이에요. 은행에 돈이 넉넉하면 SOFR가 IORB 밑에 머물러요. 위로 올라설수록 시장에서 단기 달러를 구하기가 빠듯해졌다는 뜻이에요.',
        [`SOFR (뉴욕 연준${sofrDate ? ', ' + dot(sofrDate) : ''}): ${sofr != null ? sofr.toFixed(3) + '%' : '—'}`,
          `IORB (FRED${iorbObs[0] ? ', ' + dot(iorbObs[0].date) : ''}): ${iorb != null ? iorb.toFixed(3) + '%' : '—'}`,
          `스프레드 = SOFR − IORB = ${spBp != null ? spBp.toFixed(1) + 'bp' : '—'}`,
          '기준(평소): 주의 > +3bp · 위험 > +5bp',
          '기준(Moment of Truth): 주의 > 0bp · 위험 > +2bp',
          `ON RRP (뉴욕 연준 일간): ${rrpValB != null ? '$' + rrpValB.toFixed(3) + 'B' : '—'}${rrpDeltaB != null ? ` (전일 대비 ${signed(rrpDeltaB, 3, 'B')})` : ''}`,
          'Moment of Truth: ON RRP < $100B Active · < $50B Critical · < $10B Zero — 역레포 잔액이 거의 남지 않아 받쳐 줄 여유가 없으니, 스프레드를 더 낮은 기준으로 봐요.']
          .concat(sofr == null && !known('nyfedSofr') ? ['※ 뉴욕 연준 데이터 연결이 아직 없어 SOFR·ON RRP를 받지 못했어요.'] : []),
        motMode ? { mot: MOT[motMode][0], motLv: MOT[motMode][1] } : null),
      row('SRF 사용량 (Standing Repo Facility)', srfSig, null,
        (srfLatestB == null ? '— (수신 실패)' : srfLatestB > 0 ? '$' + srfLatestB.toFixed(3) + 'B 사용 중' : '$0 (미사용)') + (srfUsed > 0 ? ` · 최근 5일 중 ${srfUsed}일 사용` : ''),
        '은행·딜러가 국채를 맡기고 연준에서 하룻밤 현금을 빌리는 상설 창구예요. 시장에서 더 싸게 빌릴 수 있으면 아무도 쓰지 않아요. 그래서 사용액이 찍혔다면 시장 레포 금리가 이 창구 금리만큼 올라왔다는 뜻이에요.',
        [`최신일 사용액: ${srfLatestB == null ? '—' : srfLatestB > 0 ? '$' + srfLatestB.toFixed(3) + 'B' : '$0 (미사용)'}${srfDays[0] ? ` (${dot(srfDays[0])})` : ''}`,
          `쓴 날(최근 5영업일): ${srfLatestB == null ? '—' : srfUsed + '일'}`,
          '창구가 하루 두 번 열려서, 같은 날 금액은 더해서 셌어요.',
          '기준: 위험 = 사용액 > $1B 또는 5일 중 3일 이상 사용 · 주의 = 사용 중 · 안정 = 미사용']
          .concat(srfLatestB == null && !known('nyfedSrf') ? ['※ 뉴욕 연준 데이터 연결이 아직 없어 SRF 사용량을 받지 못했어요.'] : [])),
      row('프라이머리 딜러 순포지션', dealerSig, dealerLevel,
        nypd == null || (wss == null && zC == null) ? '— (수신 실패)' : `WSS ${f3(wss)} · Bills Z ${f2(zB)} · Coupons Z ${f2(zC)}`,
        '연준과 직접 거래하는 대형 증권사(프라이머리 딜러)가 쥐고 있는 국채 순포지션이에요. 평소보다 많이 쌓이면 장부가 무거워져 시장을 받쳐 줄 힘이 줄어요. 단기물(Bills)·장기물(Coupons)을 각각 Z-score로 바꿔 0.2 : 0.8로 더한 값이 WSS예요. 장기물은 자본 규제상 더 무거운 짐이라 비중을 크게 줬어요.',
        [`Bills 순포지션(30일 미만): ${netB(bLat)} · Z-score ${f2(zB)}`,
          `Coupons 순포지션(30일 이상): ${netB(cLat)} · Z-score ${f2(zC)}`,
          `WSS = 0.2 × Z(Bills) + 0.8 × Z(Coupons) = ${f3(wss)}`,
          `레벨: ${dealerLevel}`,
          '기준: Coupons Z > 2.0 → 위기(강제) · WSS > 1.5 → 주의 · WSS 0~1.5 중립 · 0 이하 여유',
          `데이터: OFR NYPD ${Math.max(billsSer.length, couponsSer.length)}주 수신 · Z-score 최근 ${Math.max(bills52.length, coupons52.length)}주 기준${cLat ? ` · 최신 ${dot(cLat.date)} 주간` : ''}`],
        dealerLevel === '위기' ? { lv: 'crit' } : null),
      row('긴급대출 의존도 (Fed Loans)', loansSig, loansLevel,
        loansLatest != null ? `$${loansLatest.toFixed(1)}B` + (loansD != null ? ` (${sB(loansD, 1)})` : '') + (consec3 ? ' · 3주 연속 증가' : '') : '— (수신 실패)',
        '연준이 은행에 직접 빌려준 돈(재할인창구, BTFP 같은 특별 대출)의 잔액이에요. 평상시엔 거의 0이라, 커진다면 은행들이 시장에서 돈을 못 구해 연준에 기대고 있다는 뜻이에요. 그래서 금액 자체보다 몇 주째 늘고 있는지를 함께 봐요.',
        [`H.4.1 loans 최신: ${loansLatest != null ? '$' + loansLatest.toFixed(1) + 'B' : '—'}`,
          `전주 ${lp1 != null ? '$' + lp1.toFixed(1) + 'B' : '—'} · 2주 전 ${lp2 != null ? '$' + lp2.toFixed(1) + 'B' : '—'} · 3주 전 ${lp3 != null ? '$' + lp3.toFixed(1) + 'B' : '—'}`,
          `전주 대비: ${loansD == null ? '—' : loansD === 0 ? '변동 없음' : sB(loansD, 1)}`,
          `3주 연속 증가: ${consec3 ? '예' : '아니요'}`,
          '기준: 양호 < $10B(늘어나는 흐름 없음) · 주의 ≥ $10B 또는 한 주 새 2배 이상 · 위험 ≥ $50B 또는 3주 연속 증가 · 위기 ≥ $100B']),
    ];

    /* ── PIPE 2: 글로벌 달러·환율 ── */
    const dx = src.dxy || {};
    const dxyCur = num(dx.currentPrice), dxy50 = num(dx.dma50), dxy200 = num(dx.dma200);
    const dxySp50 = num(dx.spread50), dxySp200 = num(dx.spread200), dxyGap = num(dx.dmaGap), dxyCross = dx.crossSignal || null;
    // 골든크로스(50>200) = 달러 강세 = 위험 · 데드크로스 = 정상 (원본 수정 주석 기준)
    const above = dxy50 != null && dxy200 != null ? dxy50 > dxy200 : null;
    const gapAbs = dxyGap != null ? Math.abs(dxyGap) : null;
    const dxySig = dxyCur == null ? 'n'
      : above && dxyCur > 105 ? 'r'
      : above === false && gapAbs != null && gapAbs <= 1.0 ? 'a'
      : dxyCur > 103 ? 'a'
      : above == null ? 'n' : 'g';
    const dxyLevel = dxySig === 'r' ? '달러 강세' : dxySig === 'a' ? '경계' : dxySig === 'n' ? '수신 실패' : '중립';
    const crossTxt = dxyCross === 'DEAD' ? '데드크로스' : dxyCross ? '골든크로스' : '';
    // 금융 스트레스 (STLFSI4 · NFCI · NFCI Credit)
    const fsi = src.ofrFsi || {};
    const stl = num(fsi.total && fsi.total.current), nfci = num(fsi.funding && fsi.funding.current), crdt = num(fsi.otherAdv && fsi.otherAdv.current);
    const stlDW = num(fsi.total && fsi.total.deltaWoW);
    const sigStl = v => (v == null ? 'n' : v > 1.0 ? 'r' : v > 0 ? 'a' : 'g');
    const sigNfc = v => (v == null ? 'n' : v > 0 ? 'r' : v > -0.3 ? 'a' : 'g');
    const lblSig = s => (s === 'r' ? '위험' : s === 'a' ? '주의' : s === 'n' ? '수신 실패' : '정상');
    const sp3 = { r: 2, a: 1, g: 0, n: -1 };
    const fsiSig = [sigStl(stl), sigNfc(nfci), sigNfc(crdt)].reduce((w, s) => (sp3[s] > sp3[w] ? s : w), 'n');
    const fsiInterp = { SYSTEMIC_CRISIS: '시스템 위기', STL_STRESS: '전체 스트레스 급등', FUNDING_STRESS: '자금조달·신용 경색', WATCH: '경계 구간', NORMAL: '정상' }[fsi.interpretation] || null;
    const bars = [['STLFSI4', stl, sigStl], ['NFCI', nfci, sigNfc], ['NFCI Credit', crdt, sigNfc]]
      .map(([label, v, fn]) => { const s = fn(v); return { label, v, sig: s, st: lblSig(s), lv: SIG[s].lv, w: v != null ? Math.min(100, Math.max(2, Math.abs(v) / 3.0 * 100)) : 0 }; });
    // 엔캐리 청산
    const jp = src.jpy || {};
    const jpyRate = num(jp.jpy && jp.jpy.current), jpyRoC = num(jp.jpy && jp.jpy.roc5d), jpyHV = num(jp.jpyHV && jp.jpyHV.hv10d), mcWarn = !!jp.marginCallWarning;
    const jpySig = (jpyRoC != null && jpyRoC <= -3.0) || (jpyHV != null && jpyHV >= 20) ? 'r'
      : (jpyRoC != null && jpyRoC <= -1.5) || (jpyHV != null && jpyHV >= 15) ? 'a'
      : jpyRoC == null || jpyHV == null ? 'n' : 'g';
    const jpyLevel = jpySig === 'r' ? '마진콜' : jpySig === 'a' ? '감시' : jpySig === 'n' ? '수신 실패' : '정상';
    // 커스터디 & FIMA (H.4.1)
    const custB = at('custody_treasury');
    const custD = at('custody_treasury') != null && at('custody_treasury', 1) != null ? +(at('custody_treasury') - at('custody_treasury', 1)).toFixed(1) : null;
    const fimaB = at('fima_repo');
    const fimaOn = fimaB != null && fimaB >= 0.01;
    const fimaTxt = fimaB == null ? '—' : fimaOn ? '$' + fimaB.toFixed(1) + 'B 사용 중' : '$0 (미사용)';
    const custSig = fimaOn || (custD != null && custD < -30) ? 'r' : custD != null && custD < -10 ? 'a' : custD == null || fimaB == null ? 'n' : 'g';
    const custLevel = custSig === 'r' ? '패닉' : custSig === 'a' ? '주의' : custSig === 'n' ? '수신 실패' : '정상';
    const p2 = [
      row('DXY 모멘텀', dxySig, dxyLevel,
        dxyCur != null ? `DXY ${dxyCur.toFixed(2)} · 50일선 대비 ${dxySp50 != null ? signed(dxySp50, 2) : '—'} · 200일선 대비 ${dxySp200 != null ? signed(dxySp200, 2) : '—'}` + (crossTxt ? ` · ${crossTxt}` : '') : '— (수신 실패)',
        '달러인덱스(DXY)는 주요 6개 통화에 대한 달러 값이에요. 50일 평균이 200일 평균 위로 올라서면 달러 강세가 자리 잡는 흐름으로 보고, 지수 수준까지 높으면 달러로 빚진 나라·기업의 부담이 커져요.',
        [`DXY 현재: ${dxyCur != null ? dxyCur.toFixed(4) : '—'}${dx.asOf ? ` (${dot(dx.asOf)})` : ''}`,
          `50일선 ${dxy50 != null ? dxy50.toFixed(4) : '—'} · 이격 ${dxySp50 != null ? signed(dxySp50, 2) : '—'}`,
          `200일선 ${dxy200 != null ? dxy200.toFixed(4) : '—'} · 이격 ${dxySp200 != null ? signed(dxySp200, 2) : '—'}`,
          `50일선 − 200일선 간격: ${dxyGap != null ? signed(dxyGap, 2) : '—'} (0에 가까울수록 교차가 가까워요)`,
          `교차 신호: ${crossTxt || '없음'}`,
          '기준: 달러 강세(위험) = DXY > 105이고 50일선 > 200일선',
          '　　　경계 = 50일선이 아래지만 간격 1% 이내, 또는 DXY > 103',
          '　　　중립 = 그 밖의 경우'],
        { chart: 'dxy', dxyCur }),
      row('금융 스트레스 (STLFSI4·NFCI)', fsiSig, lblSig(fsiSig),
        stl != null ? `${fsiInterp ? fsiInterp + ' · ' : ''}STLFSI4 ${sg(stl, 3)} · NFCI ${sg(nfci, 3)} · Credit ${sg(crdt, 3)}` : '— (수신 실패 · FRED 주간)',
        '금융시장의 긴장도를 한 숫자로 묶은 지수예요. 세인트루이스 연준의 STLFSI4와 시카고 연준의 NFCI 둘 다 0이 평소 수준이고, 0보다 크면 평소보다 긴장했거나 돈 빌리기가 빡빡하다는 뜻이에요.',
        [`FRED 주간 데이터${fsi.asOf ? ` (${dot(fsi.asOf)} 주간)` : ''}`,
          `① STLFSI4 ${sg(stl, 3)} · 전주 대비 ${stlDW != null ? signed(stlDW, 4, '') : '—'} · ${lblSig(sigStl(stl))} (정상 ≤ 0 · 주의 0~1.0 · 위험 > 1.0)`,
          `② NFCI ${sg(nfci, 3)} · ${lblSig(sigNfc(nfci))} (정상 ≤ −0.3 · 주의 −0.3~0 · 위험 > 0)`,
          `③ NFCI Credit ${sg(crdt, 3)} · ${lblSig(sigNfc(crdt))} (NFCI와 같은 기준)`,
          'NFCI는 0 위면 평균보다 빡빡하고, 아래면 느슨해요. 그래서 0을 넘는 순간부터 위험으로 봐요.',
          `종합 해석: ${fsiInterp || '—'} · 구간 판정은 세 지표 중 가장 나쁜 신호를 따라요.`],
        { bars, fsiAsOf: fsi.asOf || null }),
      row('엔캐리 청산 리스크', jpySig, jpyLevel,
        jpyRate != null ? `USD/JPY ${jpyRate.toFixed(2)} · 5일 ${jpyRoC != null ? signed(jpyRoC, 2) : '—'}` + (jpyHV != null ? ` · 10일 변동성 ${jpyHV.toFixed(2)}%` : '') + (mcWarn ? ' · 마진콜 경보' : '') : '— (수신 실패)',
        '싼 엔화를 빌려 다른 자산에 넣어 둔 ‘엔캐리’ 자금은, 엔화가 갑자기 강해지면 손실을 막으려 한꺼번에 빠져나갈 수 있어요. 그래서 5일 동안 USD/JPY가 얼마나 내렸는지와 최근 10일 실현 변동성을 함께 봐요. 변동성 값은 엔 옵션 변동성지수(JYVIX)를 대신해요.',
        [`USD/JPY 현재: ${jpyRate != null ? jpyRate.toFixed(3) : '—'}${jp.asOf ? ` (${dot(jp.asOf)})` : ''}`,
          `5일 변화율: ${jpyRoC != null ? signed(jpyRoC, 2) : '—'} (내릴수록 엔화가 강해진 것 — 청산 위험 쪽)`,
          `마진콜 경보: ${mcWarn ? '있음 (5일 −3% 이하)' : '없음'}`,
          `10일 실현 변동성: ${jpyHV != null ? jpyHV.toFixed(2) + '%' : '—'} = σ(로그수익률 10일) × √252 × 100`,
          '기준: 마진콜 = 5일 ≤ −3.0% 또는 변동성 ≥ 20% · 감시 = 5일 ≤ −1.5% 또는 변동성 ≥ 15% · 정상 = 그 밖(두 값이 모두 있을 때)']),
      row('커스터디 & FIMA', custSig, custLevel,
        custB != null ? `커스터디 ${usdB(custB, 1)}` + (custD != null ? ` (${signed(custD, 1, 'B')})` : '') + ` · FIMA 레포 ${fimaTxt}` : '— (H.4.1 수신 실패)',
        '외국 중앙은행이 뉴욕 연준에 맡겨 둔 미 국채(커스터디)가 크게 줄면, 달러가 급해 국채를 내다 팔고 있을 수 있어요. FIMA 레포는 그런 기관이 국채를 담보로 연준에서 바로 달러를 빌리는 창구라, 쓰기 시작했다면 해외 달러 사정이 꽤 급하다는 뜻이에요.',
        [`커스터디 국채(H.4.1 표4): ${custB != null ? usdB(custB, 1) : '—'} · 전주 대비 ${custD != null ? signed(custD, 1, 'B') : '—'}`,
          `FIMA 레포(H.4.1 자산 — 해외 공적기관 레포): ${fimaTxt}`,
          '평소 잔액은 $0이에요. 조금이라도 잡히면 해외 공적기관이 시장 대신 연준에서 달러를 구했다는 뜻이에요.',
          '기준: 패닉 = FIMA 사용($10M 이상) 또는 커스터디 주간 < −$30B · 주의 = 커스터디 주간 < −$10B · 정상 = 그 밖']),
    ];

    /* ── PIPE 3: 신용·실물 리스크 ── */
    const p3 = src.pipe3 || {};
    const sl = p3.sloos || {}, ig = p3.igOas || {}, cre = p3.creDelinquency || {}, ccc = p3.cccHy || {}, sov = p3.sovereign || {};
    const sloosV = num(sl.current), igV = num(ig.current), creV = num(cre.current), cccV = num(ccc.current), sovV = num(sov.value), sovTrack = sov.track;
    const sigSloos = sloosV == null ? 'n' : sloosV > 20 ? 'r' : sloosV > 0 ? 'a' : 'g';
    const sigIg = igV == null ? 'n' : igV > 2.0 ? 'r' : igV > 1.5 ? 'a' : 'g';
    const sigCcc = cccV == null ? 'n' : cccV > 10.0 ? 'r' : cccV > 8.0 ? 'a' : 'g';
    const sigSov = sovV == null ? 'n' : sovTrack === 1 ? (sovV > 60 ? 'r' : sovV > 40 ? 'a' : 'g') : (sovV > 6.0 ? 'r' : sovV > 4.0 ? 'a' : 'g');
    const lbl4 = s => ({ r: '위험', a: '주의', g: '정상', n: '수신 실패' }[s]);
    const FREQ = { 일별: '일간', 주간: '주간', 월간: '월간', 분기: '분기' };
    const asOfTxt = (d, freq) => (d ? ` (${dot(d)} · ${FREQ[freq] || freq})` : '');
    // SLOOS 분기: 데이터 날짜의 월로 분기 계산 (시간대에 따라 하루 밀리지 않게 문자열로 읽는다)
    const sloosQ = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? `${m[1]}년 ${Math.ceil(+m[2] / 3)}분기` : ''; };
    const sloosTxt = sl.asOf ? ` (${sloosQ(sl.asOf)}${sl.releaseDate ? ` · ${dot(ymd(sl.releaseDate))} 발표` : ''})` : '';
    const p3rows = [
      row('SLOOS 기업대출 기준', sigSloos, lbl4(sigSloos),
        sloosV != null ? `${sloosV.toFixed(1)}%${sloosTxt}` : '— (수신 실패 · 분기)',
        '연준이 분기마다 은행 대출 담당자에게 묻는 설문(SLOOS)에서, 기업 대출 조건을 깐깐하게 바꾼 은행 비율에서 느슨하게 바꾼 비율을 뺀 값이에요. 0보다 크면 대출 문이 좁아지는 중이고, 20%를 넘으면 신용 위축이 뚜렷하다고 봐요. 대개 실물 경기보다 먼저 움직여요.',
        [`SLOOS C&I(DRTSCILM) 현재: ${sloosV != null ? sloosV.toFixed(1) + '%' : '—'} (${sl.asOf ? dot(sl.asOf) : '—'})`,
          `전분기 대비: ${num(sl.delta) != null ? signed(sl.delta, 2, '%p') : '—'}`,
          '분기마다 한 번 나오는 지표라 가장 최근 발표값을 써요.',
          '기준: 위험 > 20% (대출 문이 크게 좁아짐) · 주의 0~20% (조이기 시작) · 정상 ≤ 0% (그대로거나 오히려 완화)']),
      row('우량 신용·상업용 부동산', sigIg, lbl4(sigIg),
        igV != null ? `IG OAS ${igV.toFixed(2)}%${asOfTxt(ig.asOf, '일별')}` + (creV != null ? ` · CRE 연체율 ${creV.toFixed(2)}%${asOfTxt(cre.asOf, '분기')}` : '') : '— (수신 실패)',
        '신용등급이 좋은 회사채가 국채보다 금리를 얼마나 더 얹어 주는지(IG OAS)예요. 우량 기업도 돈 빌리기가 비싸졌는지 보여 주고, 상업용 부동산(CRE) 같은 곳의 부실이 번지면 먼저 벌어지는 편이에요. CRE 연체율은 참고로만 함께 보여 줘요.',
        [`[판정] IG 회사채 OAS(BAMLC0A0CM): ${igV != null ? igV.toFixed(2) + '%' : '—'} (${ig.asOf ? dot(ig.asOf) : '—'}) · 전일 대비 ${num(ig.delta) != null ? signed(ig.delta, 2, '%p') : '—'}`,
          '기준: 위험 > 2.00% · 주의 1.50~2.00% · 정상 ≤ 1.50%',
          `[참고] 상업용 부동산 대출 연체율(DRCRELEXFACBS · 분기): ${creV != null ? creV.toFixed(2) + '%' : '—'} (${cre.asOf ? dot(cre.asOf) : '—'}) — 신호 계산에는 넣지 않아요.`]),
      row('CCC 이하 하이일드', sigCcc, lbl4(sigCcc),
        cccV != null ? `CCC HY OAS ${cccV.toFixed(2)}%${asOfTxt(ccc.asOf, '일별')}` : '— (수신 실패)',
        '신용등급 CCC 이하, 즉 가장 위험한 회사채가 국채보다 얹어 주는 금리예요. 버티기 힘든 기업들의 자금 사정이 여기 먼저 드러나요. 10%(1,000bp)를 넘으면 부도가 잇따를 수 있는 구간으로 봐요.',
        [`CCC 이하 HY OAS(BAMLH0A3HYC): ${cccV != null ? cccV.toFixed(2) + '%' : '—'} (${ccc.asOf ? dot(ccc.asOf) : '—'}) · 전일 대비 ${num(ccc.delta) != null ? signed(ccc.delta, 2, '%p') : '—'}`,
          '기준: 정상 ≤ 8.00% · 주의 8.00~10.00% · 위험 > 10.00%(1,000bp)']),
      sovTrack === 1 || sovV == null
        ? row('국가 신용 (한국 CDS 5년)', sigSov, lbl4(sigSov),
          sovV != null ? `한국 CDS ${sovV.toFixed(1)}bp (실시간 조회)` : '— (수신 실패)',
          '한국 정부가 5년 안에 빚을 못 갚을 경우에 대비한 보험료(CDS 프리미엄)예요. 해외 투자자가 한국 위험을 크게 보기 시작하면 먼저 올라요. 60bp를 넘으면 자금 이탈을 걱정할 수준으로 봐요.',
          [`한국 5년 CDS(worldgovernmentbonds.com): ${sovV != null ? sovV.toFixed(1) + 'bp' : '—'}`,
            '기준: 위험 > 60bp · 주의 40~60bp · 정상 ≤ 40bp'])
        : row('국가 신용 (EM HY 백업)', sigSov, lbl4(sigSov),
          `EM HY OAS ${sovV.toFixed(2)}%${asOfTxt(sov.emHy && sov.emHy.asOf, '일별')} · 한국 CDS 대신 표시`,
          '한국 CDS 값을 받지 못해 신흥국 하이일드 회사채의 가산금리(EM HY OAS)를 대신 보여 줘요. 신흥국 기업이 달러 빚을 감당하기 얼마나 버거운지 보여 주는 값이에요.',
          [`EM HY OAS(BAMLEMHBHYCRPIOAS): ${sovV.toFixed(2)}%`, '한국 CDS를 받지 못해 이 값으로 바꿔 판정했어요', '기준: 위험 > 6.00% · 주의 4.00~6.00% · 정상 ≤ 4.00%']),
    ];

    /* ── 종합: 구간 신호 → 개도·하류·압력 ── */
    const rowsAll = [p0, p1, p2, p3rows];
    const agg = rowsAll.map(aggregate);
    const sigs = agg.map(a => a.sig);
    const press = rowsAll.map((rows, i) => pressure(rows, sigs[i]));
    const fm = flowModel(sigs, press);
    const pct = v => (v == null ? null : Math.round(v * 100));
    const stages = fm.map((v, i) => ({
      nm: NAMES[i], sig: v.s, st: PIPE_LABEL[v.s], lv: SIG[v.s].lv,
      open: pct(v.open), flow: pct(v.outflow), est: v.est, pr: v.press == null ? null : Math.round(v.press * 100),
      partial: agg[i].partial, inds: rowsAll[i],
    }));
    // 병목: 가장 많이 닫힌 밸브(동률이면 윗단)
    let at0 = -1, worst = 0;
    fm.forEach((v, i) => { if (v.open != null && 1 - v.open > worst) { worst = 1 - v.open; at0 = i; } });
    const allN = sigs.every(s => s === 'n');
    // 배관 전체 판정: 원본엔 따로 없어 실물 도달량을 정하는 가장 좁은 밸브의 구간 판정을 쓴다
    const real = sigs.filter(s => s !== 'n');
    const wsig = real.length ? real.reduce((w, s) => (SIG[s].pri > SIG[w].pri ? s : w), real[0]) : 'n';
    const minOpen = fm.filter(v => v.open != null).reduce((a, v) => Math.min(a, v.open), 1);
    // 기준일: 매 영업일 갱신되는 시장 소스(SOFR·DXY·엔) 중 가장 오래된 날 — 하나라도 멈추면 '지연'으로 드러나게
    return {
      reach: allN ? null : pct(fm[3].outflow), reachEst: fm[3].est,
      state: PIPE_LABEL[wsig], lv: SIG[wsig].lv, sig: wsig,
      bottleneck: at0 < 0 ? null : NAMES[at0], minOpen: allN ? null : pct(minOpen),
      crisis: sigs.some(s => s === 'k'),
      stages, partial: agg.some(a => a.partial) || sigs.includes('n'),
      h41Date, nyfedOk,
      asOf: [sofrDate, dx.asOf, jp.asOf].map(ymd).filter(Boolean).sort()[0] || ymd(ig.asOf) || h41Date,
    };
  };
  Object.defineProperty(M.plumb, 'needs', { enumerable: true, get: () => PLUMB_SRC.concat(NYFED.filter(known)) });
  Object.assign(M.plumb, { SRC: PLUMB_SRC, NYFED, known, OPEN, ZONE, PIPE_LABEL });

  /* =========================================================
     변동성 — VIX · MOVE · 60일 Z-score (원본 renderGauge · calcRollingZ · renderZScore)
     ========================================================= */
  const STATS = { VIX: { mean: 19.5, std: 9.0 }, MOVE: { mean: 92, std: 35 } };
  const THRESH = { VIX: { warn: 20, danger: 30 }, MOVE: { warn: 110, danger: 150 } };
  const VOL_Q = 'quotes/^VIX,^MOVE', VOL_H = { '^VIX': 'chart/^VIX/3mo', '^MOVE': 'chart/^MOVE/3mo' };
  /** 최근 60개 종가의 모평균·모표준편차 Z (원본 calcRollingZ — 10개 미만이면 null) */
  function rollingZ(hist, cur, days = 60) {
    const closes = ((hist && hist.closes) || []).filter(v => v !== null && v !== undefined);
    if (closes.length < 10) return null;
    const w = closes.slice(-days);
    const mu = w.reduce((s, v) => s + v, 0) / w.length;
    const sd = Math.sqrt(w.reduce((s, v) => s + (v - mu) ** 2, 0) / w.length);
    return sd > 0 ? (cur - mu) / sd : 0;
  }
  const zLevel = z => (Math.abs(z) >= 2.0 ? ['경고 구간', 'bad'] : Math.abs(z) >= 1.5 ? ['주의 구간', 'warn'] : ['정상 범위', 'good']);
  M.vol = function (src) {
    const QQ = (src[VOL_Q] || {}).quotes || {};
    const one = (t, th) => {
      const q = QQ[t] || {}, v = num(q.price);
      if (v == null) return null;
      const [state, lv] = v >= th.danger ? ['위기', 'crit'] : v >= th.warn ? ['경계', 'warn'] : ['안정', 'good'];
      return { v, chgPct: num(q.pctChange != null ? q.pctChange : q.changePercent), prev: num(q.prevClose), state, lv, date: ymd(q.date) || null, warn: th.warn, danger: th.danger };
    };
    const vix = one('^VIX', THRESH.VIX), move = one('^MOVE', THRESH.MOVE);
    const hist = {};
    for (const t of ['^VIX', '^MOVE']) {
      const h = src[VOL_H[t]];
      hist[t] = h && Array.isArray(h.dates) && Array.isArray(h.closes) && h.closes.length ? { dates: h.dates, closes: h.closes } : null;
    }
    let z = null;
    if (vix && move) {   // 원본: 두 시세가 모두 있을 때만 Z-score·모드 계산
      const rv = rollingZ(hist['^VIX'], vix.v, 60), rm = rollingZ(hist['^MOVE'], move.v, 60);
      const zv = rv != null ? rv : (vix.v - STATS.VIX.mean) / STATS.VIX.std;
      const zm = rm != null ? rm : (move.v - STATS.MOVE.mean) / STATS.MOVE.std;
      const both2 = zv >= 2.0 && zm >= 2.0, any2 = zv >= 2.0 || zm >= 2.0, any15 = zv >= 1.5 || zm >= 1.5;
      const lvl = both2 ? 'crisis' : any2 ? 'warning' : any15 ? 'caution' : 'normal';
      const META = {
        normal: ['정상 모드', 'good', ''],
        caution: ['주의 모드', 'warn', 'VIX나 MOVE가 최근 60일 평균보다 1.5σ 넘게 높아요. 이럴 땐 자본 이동 비율 같은 하루 단위 신호가 잘 안 맞을 수 있어요.'],
        warning: ['경고 모드', 'bad', 'VIX나 MOVE가 최근 60일 평균보다 2.0σ 넘게 높아요. 시장이 평소보다 눈에 띄게 크게 흔들리는 중이에요.'],
        crisis: ['위기 모드', 'crit', 'VIX와 MOVE가 함께 60일 평균보다 2.0σ 넘게 높아요. 주식과 채권이 동시에 크게 흔들리는 드문 상태예요.'],
      }[lvl];
      const tags = [];
      if (zv >= 1.5) tags.push(`VIX Z ${zv.toFixed(2)}`);
      if (zm >= 1.5) tags.push(`MOVE Z ${zm.toFixed(2)}`);
      const [vs, vl] = zLevel(zv), [ms, ml] = zLevel(zm);
      z = { vix: zv, move: zm, vixSt: vs, vixLv: vl, moveSt: ms, moveLv: ml, vixFallback: rv == null, moveFallback: rm == null,
        level: lvl, mode: META[0], lv: META[1], msg: META[2], tags, hvm: lvl !== 'normal' };
    }
    return { vix, move, z, hist, stats: STATS, asOf: (vix && vix.date) || (move && move.date) || ymd((src[VOL_Q] || {}).asOf) };
  };
  M.vol.needs = [VOL_Q, VOL_H['^VIX'], VOL_H['^MOVE']];
  Object.assign(M.vol, { rollingZ, THRESH, STATS });
})();
