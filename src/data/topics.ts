import { BEATS_DAY, BEATS_LIFE, HEART_G, HR_REST, TRIP, simulate } from '../sim/heart';
import { enwiki, type Source, type Topic } from './types';

/**
 * 장면 데이터. 카드의 숫자는 손으로 쓰지 않고 sim/heart.ts 의 계산값에서 넣는다.
 * 용어(단어 하나에 뜻 하나)는 CLAUDE.md 의 용어표를 따른다. 독자는 중학생.
 * 실 한 가닥: 피 한 방울이 우심방을 떠난 뒤 지난 시간 (축).
 */

const ko = (n: number) => n.toLocaleString('ko-KR');
const REST = simulate(HR_REST);

export const NUM = {
  HR: HR_REST,
  BEAT_SEC: REST.T.toFixed(1),
  SV: Math.round(REST.sv),
  EDV: Math.round(REST.edv),
  SYS: Math.round(REST.sys),
  DIA: Math.round(REST.dia),
  CO: REST.co.toFixed(1),
  /** 하루에 내보내는 피 (L, 백 단위로) */
  DAY_L: ko(Math.round((REST.co * 60 * 24) / 100) * 100),
  HEART_G,
  BEATS_DAY_MAN: Math.round(BEATS_DAY / 10000),
  BEATS_LIFE_EOK: Math.round(BEATS_LIFE / 1e8 / 10) * 10,
  TRIP_SEC: TRIP.back,
  SLOW: 20,
};

export const SRC: Record<string, Source> = {
  suga: { title: 'Suga, Sagawa (1974) — 좌심실의 시간에 따라 바뀌는 굳기 (Circulation Research)', url: 'https://doi.org/10.1161/01.RES.35.1.117' },
  stergio: { title: 'Stergiopulos 외 (1996) — 심실 굳기 곡선의 정규화 (American Journal of Physiology)', url: 'https://doi.org/10.1152/ajpheart.1996.270.6.H2050' },
};

/** 피날레의 메시지 네 줄(화면 위) + 마무리 두 문장 — 본문과 다큐 원고가 이 문장을 그대로 쓴다 */
export const FINALE_LINES = [
  `주먹만 한 펌프가, 1분에 ${NUM.HR}번 뜁니다.`,
  `한 번에 약 ${NUM.SV} mL, 피는 약 1분 만에 온몸을 한 바퀴 돕니다.`,
  `하루 약 ${NUM.BEATS_DAY_MAN}만 번, 쉬는 날은 하루도 없습니다.`,
  `평생 약 ${NUM.BEATS_LIFE_EOK}억 번, 지금 이 순간에도 뛰고 있습니다.`,
];
export const FINALE_CLOSE = ['우리가 잠든 밤에도, 심장은 한 번도 쉬지 않았습니다.', '오늘 한 번, 손목에 손가락을 대고 그 박동을 느껴 보세요.'];
export const FIN_AT = [0.04, 0.28, 0.52, 0.76];

export const TOPICS: Topic[] = [
  // ===================================================================
  // 먼저: 주먹만 한 펌프
  // ===================================================================
  {
    id: 'pump',
    name: '주먹만 한 펌프',
    chapter: 'open',
    summary: `1분에 ${NUM.HR}번, 한 번에 약 ${NUM.SV} mL`,
    sources: [enwiki('Heart'), enwiki('Stroke volume')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: 8, rate: 1 / 8, keep: true, xray: 0, cam: 'heartFront',
        title: '주먹만 한 펌프',
        body: `가슴 한가운데에서 심장이 뛰고 있습니다. 크기는 자기 주먹만 하고, 무게는 약 ${NUM.HEART_G} g입니다. 지금은 1분에 ${NUM.HR}번, 실제 빠르기로 뜁니다. 한 번 뛸 때마다 피를 약 ${NUM.SV} mL씩 밀어냅니다.`,
        why: '몸의 세포는 피가 실어 오는 산소와 영양분이 있어야 살 수 있습니다. 그래서 피는 잠시도 멈추지 않고 돌아야 합니다. 심장은 그 피를 밀어 보내는 펌프입니다.',
        after: `한 번에 ${NUM.SV} mL면 작은 우유 팩(200 mL)의 3분의 1쯤입니다. 1분이면 약 ${NUM.CO} L, 하루면 약 ${NUM.DAY_L} L입니다. 이 숫자는 이 작품의 작은 계산 모형이 낸 값이고, 사람마다 다릅니다.`,
      },
    ],
  },
  // ===================================================================
  // 제1장: 1초 안의 박동
  // ===================================================================
  {
    id: 'beat',
    name: '0.8초 안의 박동',
    chapter: 'beat',
    summary: '위쪽 방이 짜고, 아래쪽 방이 짜고, 문이 닫힌다',
    sources: [enwiki('Cardiac cycle'), enwiki('Wiggers diagram')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: REST.T, rate: 1 / (REST.T * NUM.SLOW), loop: true, cam: 'valves', panel: 'chart',
        title: `한 번 뛰는 ${NUM.BEAT_SEC}초를 느리게`,
        body: `한 번 뛰는 ${NUM.BEAT_SEC}초를 ${NUM.SLOW}배 느리게 봅니다. 먼저 위쪽 방(심방)이 짜서 피를 아래쪽 방(심실)으로 넘깁니다. 이어 아래쪽 방이 세게 짜면 아래 문이 닫히고, 위의 문이 열려 피가 나갑니다. 위 그래프의 하얀 선이 지금 순간입니다.`,
        why: '심장의 문(판막)은 한쪽으로만 열립니다. 그래서 피는 거꾸로 흐르지 않고 늘 한 방향으로 갑니다. 심장 소리 "쿵, 탁"은 이 문들이 닫히는 소리입니다.',
        after: `그래프의 숫자는 압력, 곧 피가 누르는 힘입니다. 단위 mmHg는 그 힘이 수은을 몇 mm 밀어 올리는지로 잰 것입니다. 왼쪽 아래 방(좌심실)은 가장 셀 때 약 ${NUM.SYS}까지 올라갑니다. 이 값은 교과서의 '시간에 따라 굳기가 바뀌는 방' 모형으로 이 작품이 직접 계산했습니다.`,
        sources: [SRC.suga, SRC.stergio],
      },
    ],
  },
  // ===================================================================
  // 제2장: 피 한 방울의 여행
  // ===================================================================
  {
    id: 'trip',
    name: '피 한 방울의 한 바퀴',
    chapter: 'trip',
    summary: '폐에서 산소를 받고, 온몸에 내려놓고, 약 1분',
    sources: [enwiki('Circulatory system'), enwiki('Pulmonary circulation')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: TRIP.back, rate: 1 / 40, flow: true, xray: 0, cam: 'lungs',
        moves: [{ to: 'body', at: TRIP.ao / TRIP.back, dur: 0.07 }, { to: 'leg', at: 0.28, dur: 0.06 }, { to: 'body', at: 0.42, dur: 0.07 }],
        title: '피 한 방울이 몸을 한 바퀴',
        body: `빛나는 점이 피 한 방울입니다. 오른쪽 심장에서 출발해 폐에 다녀오면, 파란색이 빨간색으로 바뀝니다. 산소를 받은 것입니다. 이어 왼쪽 심장이 온몸으로 밀어 보내고, 발끝에서 산소를 내려놓으면 다시 파래져 돌아옵니다. 한 바퀴에 약 1분이 걸립니다.`,
        why: '폐는 산소를 받는 곳이고, 몸의 세포는 산소를 쓰는 곳입니다. 그래서 피는 폐와 온몸을 번갈아 돌아야 합니다. 심장은 사실 펌프 두 개가 붙어 있는 것입니다. 오른쪽은 폐로, 왼쪽은 온몸으로 보냅니다.',
        after: '파란색은 구분하려고 칠한 색입니다. 실제로는 산소가 적은 피도 검붉은색입니다. 한 바퀴 약 1분은 어림값으로, 머리로 가는 짧은 길과 발끝까지 가는 긴 길은 걸리는 시간이 다릅니다. 이 화면은 발끝까지 가는 긴 길을 개략적으로 그렸습니다. 가슴의 뼈와 혈관은 실제 사람을 찍은 CT 자료로 만든 모형인데, 혈관이 잘 보이게 넣는 약(조영제)이 든 피라 동맥과 정맥이 모두 빨갛게 보입니다.',
      },
    ],
  },
  // ===================================================================
  // 피날레
  // ===================================================================
  {
    id: 'finale',
    name: `평생 약 ${NUM.BEATS_LIFE_EOK}억 번`,
    chapter: 'finale',
    summary: '온몸의 혈관에 번지는 맥박',
    sources: [],
    scenes: [
      {
        stage: 'body', p0: 0, p1: 26, rate: 1 / 26, xray: 0, cam: 'finale', finale: true,
        hud: { big: `약 ${NUM.BEATS_LIFE_EOK}억 번`, name: '평생 뛰는 횟수 (80년, 쉴 때 빠르기로 어림)', env: '심장 · 폐 · 온몸의 혈관' },
        title: `평생 약 ${NUM.BEATS_LIFE_EOK}억 번`,
        body: [...FINALE_LINES, ...FINALE_CLOSE].join(' '),
        lines: FINALE_LINES.map((text, i) => ({ at: FIN_AT[i], text })),
        why: '심장에서 물러나면, 피가 다니는 길이 온몸에 퍼져 있는 것이 보입니다. 굵은 혈관은 점점 갈라져 가늘어지고, 결국 온몸의 세포 하나하나 곁을 지납니다.',
        after: '혈관을 따라 번지는 빛의 띠는 연출입니다. 실제 맥박은 1초에 약 5~10 m 빠르기로 퍼져, 눈 깜짝할 사이에 발끝까지 닿습니다. 평생 횟수는 80년 동안 늘 쉴 때 빠르기(1분에 75번)로 뛴다고 놓고 어림한 값입니다.',
      },
    ],
  },
];
