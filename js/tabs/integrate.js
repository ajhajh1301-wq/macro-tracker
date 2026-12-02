/* tabs/integrate.js — 탭 사이를 잇는 마무리 (모든 tabs/*.js 다음, app.js 전에 로드)
   - 국채 경매 섹션(extra.js 가 만든 MT.sec.liqAuction)을 유동성·금리 탭의 '국채 금리' 앞에 끼운다.
   - 점검용 임시 탭(MT.tabs.extra)은 화면에 쓰지 않는다. */
(function () {
  const L = MT.tabs.liq;
  if (L && MT.sec && MT.sec.liqAuction && !L.sections.some(s => s.id === 'liq-auction')) {
    const i = L.sections.findIndex(s => s.id === 'liq-rates');
    L.sections.splice(i < 0 ? L.sections.length : i, 0, MT.sec.liqAuction);
  }
  delete MT.tabs.extra;
})();
