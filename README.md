# 심장이 뛰는 1초

주먹만 한 펌프가 하루 약 10만 번 뛴다. 한 번 뛰는 1초 안에 위쪽 방과 아래쪽 방이 차례로 짜고 문이 닫히는 순간을 슬로모션으로, 피 한 방울이 폐와 온몸을 한 바퀴 도는 약 1분을 3D로 따라가는 웹 다큐멘터리. seeplore 시리즈(id `heart`).

- 미리보기 아티팩트: https://claude.ai/artifact/DDwmb5P6n4KjNRVgEWcgBG
- 주소(예정): https://heart.seeplore.com
- 뼈대: themoka7/semiconductor · 연출 원칙: `docs/directing.md`

## 명령

```bash
npm install
npm run dev        # 개발 서버
npm run build      # 타입 검사 + 빌드 + 정적 페이지(한국어·영어)
npm run artifact   # .artifact/ 에 아티팩트 미리보기 묶음
npm run icons      # 아이콘 · 공유 이미지 (Playwright 필요)
```

## 구조

- `src/sim/heart.ts` — 숫자 한 곳: 심장 계산 모형(압력 · 부피 · 흐름 · 판막 사건), 전기 신호 시각, 피 한 방울 시각표 `TRIP`, 하루 · 평생 박동 수
- `src/view/HeartView.ts` — 3D. 한 공간(1 단위 = 1 cm): 심장(방 넷 · 판막 넷 · 큰 혈관 · 전기 신호 길) · 폐 · 유리 같은 몸 · 온몸 혈관 · 가는 혈관 그물 · 피 알갱이 · 피 한 방울
- `src/main.ts` — 장면 흐름 · 카드 · 압력 그래프 패널 · 전체 화면(피날레)
- `src/data/topics.ts`(한국어) · `en.ts`(영어) — 장면 글
- `src/doc/` — 다큐멘터리 모드

## 진행

1. **골격** ✅ (2026-12-01) — 4장면: 주먹만 한 펌프 · 0.8초 안의 박동(압력 그래프) · 피 한 방울의 한 바퀴 · 피날레
2. **데이터** ✅ (2026-12-01) — 15장면: 먼저(펌프) · 1장 펌프의 생김새(방 넷 · 문 넷 · 전기 신호) · 2장 1초 안의 박동(계산한 판막 사건 시각으로 나눈 네 단계: 위쪽 방 · 쿵 · 피가 나감 · 탁) · 3장 피 한 방울의 여행(폐 · 온몸 · 가는 혈관 · 정맥) · 4장 달라지는 심장(심박수 막대 — 움직이면 다시 계산, 맥박 재기 — 누른 간격의 가운데 값으로 심박수) · 피날레
3. **다큐멘터리 모드**
4. **음성** (한국어 · 영어)
5. **검색 · 공유 + 영어판**
6. **출시**

## 계산 모형과 정확도

- **모형**: 좌심실 · 좌심방을 '시간에 따라 굳기가 바뀌는 방'(Suga · Sagawa 1974, 정규화 곡선 Stergiopulos 외 1996)으로, 대동맥과 온몸을 2요소 윈드케셀(늘어나는 정도 1.2 mL/mmHg · 저항 1.15 mmHg·s/mL)로 놓고 0.1 ms 간격으로 계산. 판막은 압력이 높은 쪽에서 낮은 쪽으로만 열리는 문.
- **결과 (쉴 때 75회)**: 혈압 123/80 mmHg · 한 번에 72 mL(이완기 말 122 mL, 수축기 말 50 mL) · 박출률 59% · 1분에 5.4 L. 교과서의 건강한 어른 범위에 들도록 값을 맞춘 '공부용 작은 모형'이다.
- **운동 (개략)**: 심박수가 오르면 더 세게 짜고(굳기 최대 ×2.6), 근육의 혈관이 넓어져 저항이 줄고(÷2.6), 돌아오는 피가 는다고 놓았다. 150회에서 141/84 · 105 mL · 15.8 L/분. 실제 운동 중 수축기 혈압은 이보다 더 오르는 경우가 많다.
- **오른쪽 심장**: 같은 때에 같은 양을 내보낸다고 놓았다(압력만 약 1/5).
- **첫 소리 '쿵'**: 심실이 짜기 시작하는 때(신호가 넘어간 직후)로 표시. 모형에서는 심방이 다 짠 뒤 흐름이 먼저 멎는다.
- **피 한 방울의 한 바퀴 약 1분**: 교과서 어림값. 길(머리 · 다리)마다 다르다. 화면은 발끝까지 가는 긴 길.
- **그림**: 심장 · 몸의 모양과 비율은 개략. 파랑은 산소가 적은 피를 구분하려고 칠한 색(실제로는 검붉음). 피날레의 빛 띠는 연출.
- 건강 상태를 진단하는 데 쓰지 않는다.

## 3D 모델 (쓰는 것)

| 파일 | 모델 | 작가 | 라이선스 | 손본 것 |
|---|---|---|---|---|
| `public/models/heart.glb` | [Realistic Human Heart](https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089) | neshallads | CC BY 4.0 | 텍스처 줄임(색 1024 px · 나머지 512 px), 양자화 — `node scripts/prepare-heart.mjs` (원본 `assets-src/realistic_human_heart.glb`). 화면에서 계산한 부피에 맞춰 심실 · 심방 부분을 오므리는 변형(정점 셰이더) |

| `public/models/thorax.glb` | [3D Human Thorax: Blood volume, skeleton, kidneys](https://sketchfab.com/3d-models/3d-human-thorax-blood-volume-skeleton-kidneys-0623203b23644fb29279ded83b540cbf) | Advanced Visualization Lab, Indiana University | CC BY 4.0 | 정점 색으로 뼈(흰색) · 피(빨강)를 나눔, 한쪽 팔과 어깨 바깥 · 심장 덩어리를 잘라 냄, 130만 → 약 6.7만 정점으로 줄임(meshopt), 양자화 — `node scripts/prepare-thorax.mjs` (원본 75 MB 는 커밋하지 않음 — `.gitignore`) |

겉모양 하나뿐인 모델이라 속(방 넷 · 판막 넷 · 전기 신호 · 피 알갱이)은 코드로 만들어 그 안에 넣었다(`xray` 값으로 겉을 반투명하게).
