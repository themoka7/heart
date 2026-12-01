import { BEATS_DAY, BEATS_LIFE, HEART_G, HR_REST, HR_RUN, HR_WALK, TRIP, VESSEL_KM, simulate } from '../sim/heart';
import { enwiki, type Source, type Topic } from './types';

/**
 * 장면 데이터. 카드의 숫자는 손으로 쓰지 않고 sim/heart.ts 의 계산값에서 넣는다.
 * 용어(단어 하나에 뜻 하나)는 CLAUDE.md 의 용어표를 따른다. 독자는 중학생.
 * 실 한 가닥: 피 한 방울이 우심방을 떠난 뒤 지난 시간 (축). 박동 장면은 한 박동 안의 시각.
 */

const ko = (n: number) => n.toLocaleString('ko-KR');
const REST = simulate(HR_REST);
const WALK = simulate(HR_WALK);
const RUN = simulate(HR_RUN);
const E = REST.ev;
/** 위쪽 방이 짜기 직전 아래쪽 방의 부피 → 위쪽 방이 짜서 더 넣는 몫 */
const V_BEFORE_KICK = REST.vLV[0];

export const NUM = {
  HR: HR_REST,
  BEAT_SEC: REST.T.toFixed(1),
  SV: Math.round(REST.sv),
  EDV: Math.round(REST.edv),
  ESV: Math.round(REST.esv),
  EF: Math.round(REST.ef * 100),
  SYS: Math.round(REST.sys),
  DIA: Math.round(REST.dia),
  CO: REST.co.toFixed(1),
  /** 하루에 내보내는 피 (L, 백 단위로) */
  DAY_L: ko(Math.round((REST.co * 60 * 24) / 100) * 100),
  HEART_G,
  BEATS_DAY_MAN: Math.round(BEATS_DAY / 10000),
  BEATS_LIFE_EOK: Math.round(BEATS_LIFE / 1e8 / 10) * 10,
  TRIP_SEC: TRIP.back,
  LUNG_SEC: Math.round(TRIP.la),
  PR: REST.pr.toFixed(2),
  /** 힘 모으는 시간 (두 문이 다 닫힌 때) · 피가 나가는 시간 · 아래쪽 방이 쉬는 시간 (초) */
  IVC: (E.avOpen - E.mvClose).toFixed(2),
  EJECT: (E.avClose - E.avOpen).toFixed(2),
  DIASTOLE: (REST.T - (E.avClose - REST.pr)).toFixed(2),
  /** 위쪽 방이 짜서 더 넣는 몫 (%) */
  KICK: Math.round(((REST.edv - V_BEFORE_KICK) / REST.sv) * 100),
  HR_WALK,
  HR_RUN,
  WALK_CO: WALK.co.toFixed(1),
  RUN_SV: Math.round(RUN.sv),
  RUN_CO: RUN.co.toFixed(1),
  RUN_X: (RUN.co / REST.co).toFixed(1),
  VESSEL_MAN: Math.round(VESSEL_KM / 10000),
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

/** 박동 장면: 한 박동 안의 구간 p0 → p1 을 slow 배 느리게 */
const beat = (p0: number, p1: number, slow: number) => ({ p0, p1, rate: 1 / ((p1 - p0) * slow) });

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
        stage: 'body', p0: 0, p1: 8, rate: 1 / 8, keep: true, xray: 0, cam: 'heartFront', shot: 'reveal', dark: true,
        title: '주먹만 한 펌프',
        body: `가슴 한가운데에서 심장이 뛰고 있습니다. 크기는 자기 주먹만 하고, 무게는 약 ${NUM.HEART_G} g입니다. 지금은 1분에 ${NUM.HR}번, 실제 빠르기로 뜁니다. 한 번 뛸 때마다 피를 약 ${NUM.SV} mL씩 밀어냅니다.`,
        why: '몸의 세포는 피가 실어 오는 산소와 영양분이 있어야 살 수 있습니다. 그래서 피는 잠시도 멈추지 않고 돌아야 합니다. 심장은 그 피를 밀어 보내는 펌프입니다.',
        after: `한 번에 ${NUM.SV} mL면 작은 우유 팩(200 mL)의 3분의 1쯤입니다. 1분이면 약 ${NUM.CO} L, 하루면 약 ${NUM.DAY_L} L입니다. 이 숫자는 이 작품의 작은 계산 모형이 낸 값이고, 사람마다 다릅니다.`,
      },
    ],
  },
  // ===================================================================
  // 제1장: 펌프의 생김새
  // ===================================================================
  {
    id: 'rooms',
    name: '방 네 개',
    chapter: 'rooms',
    summary: '위쪽 방 둘은 받고, 아래쪽 방 둘은 내보낸다',
    sources: [enwiki('Heart chamber'), enwiki('Ventricle (heart)')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: 8, rate: 1 / 8, keep: true, xray: 1, cam: 'heartFront', shot: 'orbit',
        title: '속에는 방이 네 개',
        body: '겉을 투명하게 하면 속이 보입니다. 위쪽에 작은 방 두 개, 아래쪽에 큰 방 두 개가 있습니다. 위쪽 방(심방)은 돌아온 피를 받고, 아래쪽 방(심실)은 피를 밀어 내보냅니다. 파란 쪽이 오른쪽, 빨간 쪽이 왼쪽입니다.',
        why: '오른쪽과 왼쪽은 몸 주인을 기준으로 정합니다. 그래서 마주 보는 화면에서는 오른쪽 심장이 왼쪽에 보입니다. 거울 앞에서 오른손을 들면 거울 속에서는 왼쪽에 보이는 것과 같습니다.',
        after: `아래쪽 방이 더 큰 것은 피를 멀리 밀어 보내야 하기 때문입니다. 특히 온몸으로 보내는 왼쪽 아래 방(좌심실)은 벽이 가장 두껍습니다. 이 모형에서 왼쪽 아래 방은 가득 찼을 때 약 ${NUM.EDV} mL, 다 짰을 때 약 ${NUM.ESV} mL입니다.`,
      },
    ],
  },
  {
    id: 'doors',
    name: '한쪽으로만 열리는 문',
    chapter: 'rooms',
    summary: '들어가는 문 둘, 나가는 문 둘',
    sources: [enwiki('Heart valve')],
    scenes: [
      {
        stage: 'body', ...beat(0, REST.T, 8), loop: true, xray: 1, cam: 'valves', shot: 'doors',
        title: '문 네 개',
        body: '방과 방 사이, 방과 혈관 사이에 문이 모두 네 개 있습니다. 위쪽 방에서 아래쪽 방으로 들어가는 문 두 개, 아래쪽 방에서 혈관으로 나가는 문 두 개입니다. 하얀 날개가 열렸다 닫혔다 하는 것을 보세요. 8배 느리게 보고 있습니다.',
        why: '문은 피가 미는 쪽으로만 열리고, 거꾸로 밀면 꽉 닫힙니다. 한쪽에서만 밀어 열 수 있는 방문을 떠올리면 됩니다. 그래서 피는 늘 한 방향으로만 흐릅니다.',
        after: '이 문들을 판막이라고 부릅니다. 들어가는 문은 오른쪽이 삼첨판, 왼쪽이 승모판이고, 나가는 문은 폐동맥판과 대동맥판입니다. 화면에서 문이 열리고 닫히는 순간은 계산한 압력으로 정해집니다.',
      },
    ],
  },
  {
    id: 'signal',
    name: '전기 신호가 먼저',
    chapter: 'rooms',
    summary: '신호가 위에서 출발해, 잠깐 기다렸다가, 아래로',
    sources: [enwiki('Electrical conduction system of the heart')],
    scenes: [
      {
        stage: 'body', ...beat(0, 0.32, 30), loop: true, xray: 1, cam: 'signal', shot: 'signal',
        title: '짜기 전에 전기 신호부터',
        body: '노란 빛이 전기 신호입니다. 오른쪽 위쪽 방 꼭대기에서 출발해 위쪽 방에 퍼지고, 가운데에서 잠깐 기다렸다가, 아래쪽 방으로 내려갑니다. 신호를 받은 곳이 차례로 짭니다. 30배 느리게 보고 있습니다.',
        why: '가운데에서 잠깐 기다리는 덕분에, 위쪽 방이 피를 다 넘긴 뒤에 아래쪽 방이 짭니다. 순서가 뒤바뀌면 피가 제대로 넘어가지 않습니다.',
        after: `신호가 출발하는 곳을 동방 결절, 기다리는 곳을 방실 결절이라고 부릅니다. 출발에서 아래쪽 방에 닿기까지 이 모형에서는 ${NUM.PR}초입니다. 심장은 이 신호를 스스로 만들기 때문에 뇌가 일일이 시키지 않아도 뜁니다. 병원의 심전도는 이 전기 신호를 몸 겉에서 잰 그래프입니다.`,
      },
    ],
  },
  // ===================================================================
  // 제2장: 1초 안의 박동 — 한 박동을 네 단계로 (계산한 판막 사건 시각으로 나눔)
  // ===================================================================
  {
    id: 'atria',
    name: '① 위쪽 방이 짠다',
    chapter: 'beat',
    summary: '아래쪽 방을 마저 채운다',
    sources: [enwiki('Cardiac cycle'), enwiki('Wiggers diagram')],
    scenes: [
      {
        stage: 'body', ...beat(0, REST.pr, NUM.SLOW), xray: 1, cam: 'heartFront', shot: 'push', panel: 'chart',
        title: '① 위쪽 방이 짠다',
        body: `여기서부터는 한 번 뛰는 ${NUM.BEAT_SEC}초를 단계별로 ${NUM.SLOW}배 느리게 봅니다. 먼저 위쪽 방이 짜서, 남아 있던 피를 아래쪽 방으로 마저 밀어 넣습니다. 아래쪽 방은 이미 대부분 차 있어서 조금 더 부풀 뿐입니다. 위 그래프의 하얀 선이 지금 순간입니다.`,
        why: '아래쪽 방은 위쪽 방이 짜기 전에도, 열린 문으로 피가 저절로 흘러 들어와 대부분 찹니다. 위쪽 방이 짜는 것은 마지막에 한 번 더 채우는 일입니다.',
        after: `교과서에서는 위쪽 방이 짜서 더 넣는 몫을 흔히 전체의 4분의 1쯤으로 봅니다. 이 작은 모형에서는 약 ${NUM.KICK}%로 조금 크게 나옵니다. 그래프의 파란 선이 왼쪽 위쪽 방(좌심방)의 압력입니다.`,
        sources: [SRC.suga, SRC.stergio],
      },
    ],
  },
  {
    id: 'lub',
    name: '② 쿵, 들어가는 문이 닫힌다',
    chapter: 'beat',
    summary: '두 문이 다 닫힌 채 힘을 모은다',
    sources: [enwiki('Heart sounds'), enwiki('Isovolumetric contraction')],
    scenes: [
      {
        stage: 'body', ...beat(REST.pr, E.avOpen, 40), xray: 1, cam: 'valves', shot: 'lub', panel: 'chart',
        title: '② 쿵 — 들어가는 문이 닫힌다',
        body: '신호를 받은 아래쪽 방이 짜기 시작하면, 안쪽 압력이 위쪽 방보다 높아져 들어가는 문이 닫힙니다. 이것이 첫 번째 소리 "쿵"입니다. 잠깐 동안은 나가는 문도 닫혀 있어서, 방은 피를 꽉 쥔 채 힘만 모읍니다. 40배 느리게 보고 있습니다.',
        why: '나가는 문은 방 안 압력이 혈관보다 높아져야 열립니다. 그래서 그 높이까지 압력이 오르는 동안, 짧게 힘을 모으는 시간이 있습니다.',
        after: `이 힘 모으는 시간은 이 모형에서 약 ${NUM.IVC}초입니다. 그래프에서 빨간 선(좌심실)이 가파르게 올라가 주황 선(대동맥)과 만나는 곳까지입니다.`,
      },
    ],
  },
  {
    id: 'eject',
    name: '③ 피가 나간다',
    chapter: 'beat',
    summary: `나가는 문이 열리고 약 ${NUM.SV} mL`,
    sources: [enwiki('Ejection fraction'), enwiki('Windkessel effect')],
    scenes: [
      {
        stage: 'body', ...beat(E.avOpen, E.avClose, NUM.SLOW), xray: 1, cam: 'heartFront', shot: 'tilt', panel: 'chart',
        title: '③ 나가는 문이 열리고, 피가 나간다',
        body: `아래쪽 방의 압력이 혈관보다 높아지는 순간 나가는 문이 열리고 피가 힘차게 나갑니다. 오른쪽은 폐로, 왼쪽은 온몸으로 보냅니다. 약 ${NUM.EJECT}초 동안 약 ${NUM.SV} mL가 나갑니다. 왼쪽 아래 방의 압력은 약 ${NUM.SYS}까지 오릅니다.`,
        why: '대동맥은 고무처럼 늘어나서, 한꺼번에 들어온 피를 잠시 품었다가 문이 닫힌 뒤에도 조금씩 앞으로 밀어 줍니다. 그래서 피는 끊기지 않고 흐릅니다.',
        after: `가득 찼던 피 가운데 나가는 몫은 이 모형에서 약 ${NUM.EF}%입니다. 다 나가지 않고 남는 피가 있는 것이 정상입니다. 오른쪽 아래 방은 같은 양을 훨씬 낮은 압력(약 5분의 1)으로 폐에 보냅니다.`,
      },
    ],
  },
  {
    id: 'dub',
    name: '④ 탁, 쉬면서 채운다',
    chapter: 'beat',
    summary: '나가는 문이 닫히고 다시 채운다',
    sources: [enwiki('Diastole')],
    scenes: [
      {
        stage: 'body', ...beat(E.avClose, REST.T, NUM.SLOW), xray: 1, cam: 'heartFront', shot: 'pull', panel: 'chart',
        title: '④ 탁 — 쉬면서 다시 채운다',
        body: '아래쪽 방이 풀리기 시작하면 압력이 떨어져 나가는 문이 닫힙니다. 이것이 두 번째 소리 "탁"입니다. 곧 들어가는 문이 다시 열리고, 위쪽 방의 피가 흘러 들어와 아래쪽 방이 부풉니다. 아래쪽 방은 한 번 뛰는 시간의 절반 넘게 이렇게 쉬며 채웁니다.',
        why: '심장도 근육이라 쉬어야 합니다. 쉬는 동안 아래쪽 방이 피로 넉넉히 차야, 다음에 충분히 내보낼 수 있습니다.',
        after: `쉴 때는 한 번 뛰는 ${NUM.BEAT_SEC}초 가운데 약 ${NUM.DIASTOLE}초가 아래쪽 방이 쉬며 채우는 시간입니다. 빨리 뛸수록 이 쉬는 시간이 가장 많이 줄어듭니다.`,
      },
    ],
  },
  // ===================================================================
  // 제3장: 피 한 방울의 여행
  // ===================================================================
  {
    id: 'lungs',
    name: '폐에 다녀오기',
    chapter: 'trip',
    summary: '파란 피가 빨갛게',
    sources: [enwiki('Pulmonary circulation')],
    scenes: [
      {
        stage: 'body', p0: TRIP.ra, p1: TRIP.la, rate: 1 / 14, flow: true, xray: 0, cam: 'lungs', shot: 'follow',
        title: '폐에 다녀오기',
        body: `빛나는 점이 피 한 방울입니다. 오른쪽 아래 방에서 밀려나 폐로 갑니다. 폐 속 가는 혈관을 지나는 동안 산소를 받아 파란색이 빨간색으로 바뀝니다. 그리고 왼쪽 위쪽 방으로 돌아옵니다. 여기까지 약 ${NUM.LUNG_SEC}초입니다.`,
        why: '폐 속 가는 혈관의 벽은 아주 얇아서, 숨으로 들이마신 공기의 산소가 피로 건너옵니다. 피가 싣고 온 이산화탄소는 반대로 공기로 건너가 숨으로 나갑니다.',
        after: '폐를 한 번 지나는 데는 몇 초, 그중 가장 가는 혈관 안에 머무는 시간은 1초도 안 됩니다(쉴 때 약 0.75초). 화면 속 시간은 어림값입니다.',
      },
    ],
  },
  {
    id: 'out',
    name: '온몸으로 가는 긴 길',
    chapter: 'trip',
    summary: '대동맥에서 갈라지고 또 갈라진다',
    sources: [enwiki('Aorta'), enwiki('Artery')],
    scenes: [
      {
        stage: 'body', p0: TRIP.la, p1: TRIP.legCap0, rate: 1 / 11, flow: true, xray: 0, cam: 'chest', shot: 'out',
        title: '왼쪽 심장에서 온몸으로',
        body: '이제 왼쪽 아래 방이 피 한 방울을 대동맥으로 힘껏 밀어냅니다. 대동맥은 몸에서 가장 굵은 혈관입니다. 혈관은 갈라질 때마다 가늘어지며 머리, 팔, 다리로 퍼집니다. 피 한 방울은 지금 발끝을 향해 내려갑니다.',
        why: '오른쪽 심장은 바로 옆 폐에만 보내면 되지만, 왼쪽 심장은 머리끝에서 발끝까지 보내야 합니다. 그래서 왼쪽 아래 방의 벽이 더 두껍고 힘이 셉니다.',
        after: '심장에서 나가는 피가 다니는 길을 동맥, 심장으로 돌아오는 길을 정맥이라고 부릅니다. 가슴의 뼈와 혈관은 실제 사람을 찍은 CT 자료로 만든 모형인데, 혈관이 잘 보이게 넣는 약(조영제)이 든 피라 동맥과 정맥이 모두 빨갛게 보입니다.',
      },
    ],
  },
  {
    id: 'cap',
    name: '머리카락보다 가는 길',
    chapter: 'trip',
    summary: '세포 곁에서 산소를 내려놓는다',
    sources: [enwiki('Capillary')],
    scenes: [
      {
        stage: 'body', p0: TRIP.legCap0, p1: TRIP.legCap1, rate: 1 / 9, flow: true, xray: 0, cam: 'leg', shot: 'foot',
        title: '발끝에서 산소를 내려놓기',
        body: '발끝에서 혈관은 머리카락보다 가늘어집니다. 이 가는 혈관을 지나는 동안 피는 산소와 영양분을 세포에 내려놓고, 대신 이산화탄소를 받습니다. 그래서 빨간색이 파란색으로 바뀝니다.',
        why: '혈관이 이렇게 가늘고 많아야 몸의 거의 모든 세포 바로 곁을 피가 지나갈 수 있습니다. 택배 차가 큰길에서 골목으로 들어가 집집마다 들르는 것과 같습니다.',
        after: `이 가장 가는 혈관을 모세혈관이라고 부릅니다. 몸의 혈관을 모두 이으면 약 ${NUM.VESSEL_MAN}만 km라는 어림값이 흔히 쓰이는데, 대부분이 이 가는 혈관입니다. 화면의 그물은 그림입니다.`,
      },
    ],
  },
  {
    id: 'back',
    name: '정맥을 타고 돌아오기',
    chapter: 'trip',
    summary: '다시 오른쪽 심장으로, 한 바퀴 약 1분',
    sources: [enwiki('Vein'), enwiki('Skeletal-muscle pump')],
    scenes: [
      {
        stage: 'body', p0: TRIP.legCap1, p1: TRIP.back, rate: 1 / 12, flow: true, xray: 0, cam: 'body', shot: 'back',
        title: '다시 심장으로',
        body: '파래진 피는 정맥을 타고 심장으로 돌아옵니다. 다리에서는 피가 아래에서 위로 올라가야 합니다. 걸을 때 다리 근육이 정맥을 짜 주고, 정맥 속 작은 문이 피가 거꾸로 내려가지 않게 막아 줍니다. 오른쪽 위쪽 방에 닿으면 한 바퀴, 약 1분입니다.',
        why: '정맥에는 심장처럼 한쪽으로만 열리는 작은 문이 군데군데 있습니다. 근육이 짜면 피는 문이 열리는 위쪽으로만 밀려 올라갑니다. 치약 튜브를 아래에서부터 짜 올리는 것과 비슷합니다.',
        after: '오래 서 있거나 앉아만 있으면 다리가 붓는 것도 이 때문입니다. 근육이 짜 주지 않으면 피가 다리에 머물기 쉽습니다. 한 바퀴 약 1분은 어림값입니다.',
      },
    ],
  },
  // ===================================================================
  // 제4장: 달라지는 심장
  // ===================================================================
  {
    id: 'run',
    name: '달리면 빨라진다',
    chapter: 'change',
    summary: '더 자주, 더 세게',
    sources: [enwiki('Cardiac output'), enwiki('Heart rate')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: 8, rate: 1 / 8, keep: true, hr: HR_RUN, xray: 1, cam: 'heartFront', shot: 'run', panel: 'hr',
        title: '달리면 심장은 어떻게 할까',
        body: `막대를 움직여 빠르기를 바꿔 보세요. 달릴 때(1분에 ${NUM.HR_RUN}번) 이 모형은 한 번에 약 ${NUM.RUN_SV} mL, 1분에 약 ${NUM.RUN_CO} L를 내보냅니다. 쉴 때(${NUM.CO} L)의 약 ${NUM.RUN_X}배입니다. 빨리 뛸 뿐 아니라 한 번에 더 세게 짭니다.`,
        why: '달리면 근육이 산소를 훨씬 많이 씁니다. 그래서 심장은 더 자주, 더 세게 뛰어 피를 더 많이 보냅니다. 숨이 가빠지는 것도 같은 까닭입니다.',
        after: '운동할 때는 신경과 호르몬이 심장을 더 세게 짜게 하고, 근육 속 혈관이 넓어지며, 다리 근육이 정맥을 짜 주어 돌아오는 피도 늘어납니다. 이 작품의 모형은 이 효과를 어림한 값으로 넣었습니다. 그래프와 숫자는 막대를 움직일 때마다 다시 계산합니다.',
      },
    ],
  },
  {
    id: 'pulse',
    name: '혈압과 내 맥박',
    chapter: 'change',
    summary: `${NUM.SYS}/${NUM.DIA}의 뜻, 그리고 손목의 박동`,
    sources: [enwiki('Blood pressure'), enwiki('Pulse')],
    scenes: [
      {
        stage: 'body', p0: 0, p1: 8, rate: 1 / 8, keep: true, xray: 0, cam: 'heartFront', shot: 'sway', panel: 'pulse',
        title: '혈압 120/80과 내 맥박',
        body: `병원에서 재는 혈압 "120/80"은 동맥 속 압력의 가장 높은 값과 가장 낮은 값입니다. 이 모형에서는 약 ${NUM.SYS}/${NUM.DIA}입니다. 손목 엄지 쪽에 손가락 두 개를 대면 맥박이 느껴집니다. 맥박이 뛸 때마다 단추를 눌러 보세요. 화면의 심장이 내 빠르기로 뜁니다.`,
        why: '가장 높은 값은 심장이 피를 밀어낼 때, 가장 낮은 값은 심장이 쉬는 동안의 압력입니다. 쉬는 동안에도 압력이 0이 되지 않는 것은, 늘어났던 대동맥이 오므라들며 피를 계속 밀어 주기 때문입니다.',
        after: '손목에서 느끼는 맥박은 심장이 피를 밀어낼 때 동맥을 따라 퍼지는 떨림입니다. 그래서 맥박 수는 심장이 뛰는 횟수와 같습니다. 혈압과 맥박은 사람과 때에 따라 다르니, 이 화면으로 건강을 판단하지 마세요.',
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
