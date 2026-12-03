# 재무지표 트래커

[macromonitor.zbbg.kr](https://macromonitor.zbbg.kr/)의 공개 데이터를 모바일에서 보기 쉽게 다시 정리한 개인용 페이지예요.
숫자와 판정은 원본 사이트의 공개 데이터와 계산 방식을 그대로 옮겼고, 투자 권유가 아니에요.

- 빌드 없음: 정적 파일(`index.html`, `css/`, `js/`)만으로 동작
- 데이터 계층 `js/api.js` · 계산 `js/model/` · 화면 `js/tabs/` · 실행기 `js/app.js`
- 점검: `node test/run.js <risk|liq|real|global|chain|extra|home>`
