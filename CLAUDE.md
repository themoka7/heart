# 심장이 뛰는 1초 — 작업 규칙

seeplore 시리즈 작품(시리즈 id `heart`, 주소 예정 **heart.seeplore.com**, 분야 '생명·건강'). 뼈대는 themoka7/semiconductor(그 위는 sun · neutron). 제작 절차는 계정 스킬 `series-web-doc`, 연출 원칙은 `docs/directing.md`. 구조·명령·한계는 README.md.

- **미리보기 아티팩트**: https://claude.ai/artifact/DDwmb5P6n4KjNRVgEWcgBG — 다음 세션은 그 주소를 `url` 로 먼저 읽고(`action: "read"`) 같은 주소에 올린다. 묶기: `npm run build && npm run artifact` → `.artifact/index.html` + `files.json`(files 의 원본 경로는 `.artifact/<경로>` 로)
- **배포**: 아직 Vercel 프로젝트 없음(6단계 출시 때 만든다). `vercel.json` 으로 `main` 만 배포. 작업은 `dev`. `main` 에는 README 하나뿐(2026-12-01 생성).
- **결정 (2026-12-01, 사용자)**: 제목 「심장이 뛰는 1초」, 주소 `heart`, 저장소 themoka7/heart(사용자가 만듦). 축 = 피 한 방울이 우심방을 떠난 뒤 지난 시간(초). 박동 화면은 축을 박동 길이(쉴 때 0.8초)로 나눈 나머지.
- **숫자는 한 곳**: `src/sim/heart.ts` — 시간에 따라 굳기가 바뀌는 방(좌심방 · 좌심실) + 2요소 윈드케셀을 0.1 ms 간격으로 14박동 돌려 마지막 한 박동을 기록(브라우저에서 계산, 심박수별 캐시). 쉴 때(75회) 123/80 mmHg · 한 번에 72 mL · 1분에 5.4 L · 박출률 59%. 운동 효과(더 세게 짜기 · 근육 혈관이 넓어짐 · 돌아오는 피 증가)는 개략 계수(`exSqueeze` · `exWiden` · `exReturn`). 카드의 숫자는 `data/topics.ts` 의 `NUM` 으로 넣는다(손으로 쓰지 않음).
- **3D (`src/view/HeartView.ts`)**: 한 공간(1 단위 = 1 cm, 심장 가운데 원점, 앞에서 볼 때 화면 오른쪽 = 몸의 왼쪽). 무대는 하나(`body`) — 심장에서 물러나면 폐 · 온몸이 그대로 보인다(카메라 거리에 따라 몸 · 폐 · 가는 혈관 · 온몸 혈관을 흐리게/진하게). 방 크기 = 계산한 부피(심실은 굵기 v^0.4 · 길이 v^0.2, 근육 부피는 그대로라 짤수록 벽이 두꺼워짐), 판막 = 계산한 흐름이 있을 때 열림, 피 알갱이 빠르기 = 계산한 흐름, 근육 빛 = 굳은 정도. 오른쪽 심장은 같은 양 · 같은 때(개략). 상태는 `ViewState` → `sync()` 로만. `keep` = 장면이 끝난 뒤에도 실제 빠르기로 계속 뜀.
- **심장 모델 (2026-12-01, 사용자 제공)**: "Realistic Human Heart" — neshallads (Sketchfab, CC BY 4.0), 겉모양 메시 하나(속 없음). `node scripts/prepare-heart.mjs` → `public/models/heart.glb`(1.1 MB, 양자화). 화면에서 모델 높이 12.5 cm, `MODEL_ROT` z 0.35(심첨이 몸의 왼쪽 아래로). 박동은 정점 셰이더로 — 바닥(판막 높이) 아래는 심실 부피, 위는 심방 부피를 따라 오므린다(근육 부피 포함이라 속보다 덜 줄어듦). 출처 표기: 목차 안내(index.html · en) · 정적 목차 페이지 · README.
- **겉 ↔ 속 (`xray`)**: 장면 값 0 = 사실적인 겉, 1 = 겉이 반투명(불투명도 0.2) + 속(방 · 문 · 전기 신호 · 피 알갱이, `innerG` — 모델이 얇아 0.76 · 0.92 · 0.72 로 줄여 넣음). 장면이 이어질 때는 부드럽게, 건너뛸 때는 `view.snap()` 으로 바로. 모델이 자기 혈관 밑동을 가져서 심장에 붙은 큰 혈관 관(`nearVesselMats`)은 겉만 볼 때 숨기고, 멀리서(60 cm 넘게) 볼 때만 보인다. 방 이름표는 속을 볼 때만.
- **가슴 CT 모델 (2026-12-01, 사용자 제공 · 결정 '가슴 배경으로 손질해 쓰기')**: "3D Human Thorax: Blood volume, skeleton, kidneys" — Advanced Visualization Lab, Indiana University (Sketchfab, CC BY 4.0). 원본 75 MB(130만 정점, 정점 색 흰색 = 뼈 · 콩팥, 빨강 = 조영제가 든 피)는 커밋하지 않는다(`.gitignore`). `node scripts/prepare-thorax.mjs [비율 0.08]` → 뼈 · 피 두 메시로 나눔, 한쪽 팔(x < −46, x > 76) · 심장 덩어리(타원체 `HEART`)를 잘라 냄, meshopt 로 줄임 → `public/models/thorax.glb`(1.9 MB). 배치 `THORAX_K` 0.27 cm/단위, `THORAX_AT`(잘라 낸 심장 자리) → 원점, 척추가 x ≈ −1.5. 심장 가까이(40 cm 안)에서는 숨기고 물러나면 나타남(뼈 불투명도 0.42). CT 가 보이는 동안 가슴 높이(−28 ~ +17 cm)의 그림 혈관은 흐리게(`uBandA`). CT 혈관은 동맥 · 정맥 모두 빨강(조영제) — '더 알기'에 밝힘. 폐 타원체는 척추 기준으로 옮김(L x 10, R x −12.5).
- **장면 사이에 축을 이어 붙이지 않는다** — 박동 시간을 되감으면 심장이 수십 번 빠르게 뛰어 보인다(`main.ts` 의 `go()`, `player.ts` 의 `apply()` 둘 다 바로 새 장면 상태로).
- **그림 패널**: 장면 `panel: 'chart'` → 계산한 압력 그래프(좌심실 · 대동맥 · 좌심방) + 지금 순간 하얀 선 + '쿵' · '탁'(승모판 닫힘 · 대동맥판 닫힘).
- **피 한 방울**: `flow` 장면에서 `TRIP` 시각표대로(폐 약 2.4~3.15초, 발끝 22~23.5초, 돌아옴 60초 — 어림값). 늘 맨 위에 그린다(depthTest 끔).
- **확인**: `npm run build` 뒤 Playwright(전역 설치 없음 — `NODE_PATH=/c/Users/user/seeplore-rec/shortrecord/node_modules`)로 모바일(390×844)·데스크톱(1440×900). WebGL 은 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`, URL 에 `?test`. `__view`·`__go(n)`. 아이콘: `NODE_PATH=… node scripts/gen-icons.mjs`.
- **Windows**: 스크립트의 동적 import 는 `pathToFileURL(tmp).href` (gen-seo · gen-narration). 셸에서 `python -c` 로 한글을 넘기면 깨진다 — 한글 치환은 편집 도구나 heredoc 으로.
- localStorage 접두어 `heart.`
- **셰이더 규칙**: `pow` 의 밑은 clamp 하거나 `x*x`, `smoothstep(e0, e1)` 은 e0 < e1 로만, 길이 0 `normalize` 금지(작은 값을 더해 둠), 색 출력은 `max(c, 0.)`.
- **글쓰기 — 독자는 중학생**: 짧은 문장 3~4개, 한 장면에 한 가지, 지금 화면에서 볼 것을 짚는다.
- **음성 쉼표**: 쉼표마다 잘라 합성 + 무음 0.25초(gen-narration 이 이미 이 방식). markup `[pause]` 쓰지 않는다. TTS 키(`GOOGLE_TTS_API_KEY`)는 이 PC 환경 변수에 아직 없다(2026-12-01) — 4단계 전에 사용자에게 받는다.
- **정확도**: '건강 진단용이 아님'을 목차 안내에 둔다. 파랑 = 구분용 색(실제 정맥 피도 검붉음)을 '더 알기'에. 피날레의 빛 띠는 연출(실제 맥박 약 5~10 m/s).
- **용어표** (단어 하나에 뜻 하나): **심장** = 펌프 · **심방** = 위쪽 방(피를 받는 방) · **심실** = 아래쪽 방(피를 내보내는 방) · **우/좌** = 몸 기준(앞에서 보면 반대로 보임) · **판막** = 문(한쪽으로만 열림) · **동맥** = 심장에서 나가는 길 · **정맥** = 심장으로 돌아오는 길 · **가는 혈관**(모세혈관은 '더 알기'에만) · **산소가 많은 피(빨강) / 적은 피(파랑)** · **압력** = 피가 누르는 힘(mmHg 는 '더 알기'에만) · **대동맥** = 가장 큰 동맥 · **전기 신호**(동방 결절 · 방실 결절은 '더 알기'에만).
