// gen-seo.mjs 가 번들해서 실행하는 진입점: 앱과 같은 데이터로 검색엔진용 정적 페이지를 만든다 (한국어 + 영어).
export { OBJECTS, CHAPTERS } from '../src/data';
export { EN_TOPICS, EN_CHAPTERS, EN_SOURCES } from '../src/data/en';
export { NUM } from '../src/data/topics';
export { seriesRowHtml, loadSeriesForBuild, SERIES_REFRESH_JS } from '../src/ui/series';
