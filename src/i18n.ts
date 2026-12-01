/**
 * 언어: 주소가 /en 으로 시작하면 영어, 아니면 한국어(기본). (기준 구현: themoka7/myspacever1)
 * 영어판 원칙: 영어판 안에서는 한국어가 한 글자도 나오지 않는다.
 * 화면 문구는 T 하나로. 장면 글은 data/en.ts (정적 영어 페이지와 같은 파일).
 * 노드 스크립트(음성 생성·정적 페이지)는 globalThis.__LANG 으로 언어를 정한다.
 */
declare global {
  // eslint-disable-next-line no-var
  var __LANG: 'ko' | 'en' | undefined;
}
export type Lang = 'ko' | 'en';
export const LANG: Lang =
  globalThis.__LANG ?? (typeof location !== 'undefined' && /^\/en(\/|$)/.test(location.pathname) ? 'en' : 'ko');
export const EN = LANG === 'en';
/** 다큐 음성 매니페스트: 한국어 public/narration, 영어 public/narration/en (gen-narration --lang en) */
export const NARRATION_BASE = EN ? '/narration/en/' : '/narration/';

const KO = {
  appName: '심장이 뛰는 1초',
  locale: 'ko-KR',
  // HUD
  beatBig: (t: number) => `${t.toFixed(2)}초`,
  tripBig: (p: number) => `출발 후 ${Math.floor(p)}초`,
  phase: { atria: '위쪽 방(심방)이 짜는 중', toVent: '신호가 아래쪽 방으로 넘어가는 중', build: '들어가는 문이 닫히고 힘을 모으는 중 · 쿵', eject: '아래쪽 방(심실)이 피를 밀어내는 중', relax: '나가는 문이 닫히고 풀리는 중 · 탁', fill: '아래쪽 방이 피를 받아 채우는 중' } as Record<string, string>,
  pressEnv: (lv: number, ao: number, hr: number) => `좌심실 ${lv} · 대동맥 ${ao} mmHg · 1분에 ${hr}번`,
  tripSeg: ['오른쪽 심장 → 폐로', '폐로 가는 길', '폐에서 산소를 받는 중', '왼쪽 심장으로 돌아오는 중', '왼쪽 심장에서 온몸으로', '동맥을 타고 발끝으로', '발끝에서 산소를 내려놓는 중', '정맥을 타고 심장으로'],
  tripEnv: ['파랑 = 산소가 적은 피', '폐동맥', '가는 혈관 · 파랑이 빨강으로', '폐정맥', '빨강 = 산소가 많은 피', '대동맥 → 다리 동맥', '가는 혈관 · 빨강이 파랑으로', '다리 정맥 → 큰 정맥'],
  // 3D 이름표
  lRA: '우심방', lLA: '좌심방', lRV: '우심실', lLV: '좌심실',
  lAorta: '대동맥', lMitral: '왼쪽 들어가는 문', lTricuspid: '오른쪽 들어가는 문', lAorticV: '왼쪽 나가는 문', lPulmV: '오른쪽 나가는 문', lSA: '전기 신호', lAV: '잠깐 기다리는 곳',
  lLung: '폐', lHeart: '심장', lArtery: '동맥 (나가는 길)', lVein: '정맥 (돌아오는 길)', lDrop: '피 한 방울',
  // 그림 패널 (압력 그래프)
  cTitle: '계산한 압력 (mmHg)', cLV: '좌심실', cAo: '대동맥', cLA: '좌심방', cS1: '쿵', cS2: '탁', cNow: '지금',
  // 심박수 막대 · 맥박 재기
  hrLabel: (hr: number) => `1분에 ${hr}번`,
  hrPresets: [['쉴 때', 75], ['걸을 때', 100], ['달릴 때', 150]] as [string, number][],
  hrOut: (sv: number, co: string, sys: number, dia: number) => `한 번에 <b>${sv} mL</b> · 1분에 <b>${co} L</b> · 혈압 <b>${sys}/${dia}</b>`,
  pulseHow: '손목 엄지 쪽에 손가락 두 개를 대고, 맥박이 뛸 때마다 누르세요',
  pulseBtn: '♥ 누르기',
  pulseCount: (n: number) => (n < 4 ? `${4 - n}번 더 누르면 잽니다` : '계속 누르면 더 정확해집니다'),
  pulseResult: (bpm: number) => `내 맥박: 1분에 <b>${bpm}번</b> — 화면의 심장이 이 빠르기로 뜁니다`,
  pulseReset: '다시',
  // 피날레 전체 화면
  shortsBtn: '⛶ 전체 화면으로 보기',
  shortsHint: 'Esc 또는 화면을 두 번 누르면 나갑니다',
  shortsAgain: '다시 보기',
  shortsExit: '나가기',
  shortsTag: '심장이 뛰는 1초',
  // 카드
  why: '왜?',
  more: '더 알기',
  fold: '접기',
  unfold: '왜? · 더 알기 ▾',
  readMore: '더 읽기',
  envAxis: '위 숫자',
  envAxisVal: '한 박동 안의 시각, 또는 피 한 방울이 출발한 뒤 지난 시간',
  envNote: '방의 크기 · 문 · 피의 빠르기는 계산한 값으로 움직입니다 · 모양은 개략이고, 파랑은 산소가 적은 피를 구분하려고 칠한 색입니다',
  replay: '다시 보기',
  // 조작
  play: '재생',
  stop: '정지',
  chapterShort: (no: string) => no.replace('제', ''),
  // 첫 화면
  introKicker: '심장과 피의 여행',
  introTitle: '심장이 뛰는 1초',
  introLead: (n: number) => `주먹만 한 펌프가 하루 약 10만 번 뜁니다. 한 번 뛰는 1초 안에 무슨 일이 일어나는지, 피 한 방울이 온몸을 한 바퀴 도는 약 1분을 ${n}장면으로 따라갑니다. 압력과 부피는 직접 계산한 값입니다.`,
  continue: '이어 보기',
  view: '보기',
  documentary: '다큐멘터리',
  toc: '목차',
  introNote: '화면을 끌면 돌려 볼 수 있습니다. 아래 막대를 끌면 장면을 옮겨 다닙니다.',
  minutes: (m: number) => `${m}분`,
  langSwitch: '<a href="/en/" hreflang="en" lang="en">English</a>',
  // 다큐
  docExit: '다큐멘터리 모드 종료',
  restart: '처음부터',
  prev: '이전 장면',
  next: '다음 장면',
  rate: '재생 속도',
  subs: '자막',
  subsToggle: '자막 켜기/끄기',
  mute: '음소거',
  pause: '일시정지',
  restartAll: '처음부터 다시',
  backNormal: '일반 모드로',
  seriesMore: '시리즈의 다른 작품',
  endText: '한 번의 박동과, 피 한 방울의 한 바퀴를 따라왔습니다.',
  endTryQ: '',
  endTry: '',
  noVoice: '이 기기에서 한국어 음성을 찾지 못해 자막으로 진행합니다.',
  voiceFail: '음성을 불러오지 못했습니다. 자막으로 계속합니다.',
  autoplayBlocked: '브라우저가 자동 재생을 막았습니다. ▶ 를 눌러 주세요.',
  deviceVoice: (n: string) => `기기 음성(${n})으로 읽습니다.`,
  speechFail: '브라우저 음성을 쓸 수 없어 자막으로 계속합니다.',
};
type Dict = typeof KO;

const EN_DICT: Dict = {
  appName: 'One Second of a Heartbeat',
  locale: 'en-US',
  beatBig: (t) => `${t.toFixed(2)} s`,
  tripBig: (p) => `${Math.floor(p)} s since leaving`,
  phase: { atria: 'top rooms (atria) squeezing', toVent: 'signal passing to the bottom rooms', build: 'doors in shut, building force · lub', eject: 'bottom rooms (ventricles) pushing blood out', relax: 'doors out shut, relaxing · dub', fill: 'bottom rooms filling with blood' },
  pressEnv: (lv, ao, hr) => `left ventricle ${lv} · aorta ${ao} mmHg · ${hr} beats a minute`,
  tripSeg: ['right heart → to the lungs', 'on the way to the lungs', 'picking up oxygen in the lungs', 'back to the left heart', 'left heart → out to the body', 'down the arteries to the toes', 'dropping off oxygen in the toes', 'back to the heart through the veins'],
  tripEnv: ['blue = blood low in oxygen', 'pulmonary artery', 'tiny vessels · blue turns red', 'pulmonary vein', 'red = blood rich in oxygen', 'aorta → leg artery', 'tiny vessels · red turns blue', 'leg vein → big vein'],
  lRA: 'right atrium', lLA: 'left atrium', lRV: 'right ventricle', lLV: 'left ventricle',
  lAorta: 'aorta', lMitral: 'left door in', lTricuspid: 'right door in', lAorticV: 'left door out', lPulmV: 'right door out', lSA: 'electric signal', lAV: 'waiting point',
  lLung: 'lung', lHeart: 'heart', lArtery: 'artery (going out)', lVein: 'vein (coming back)', lDrop: 'a drop of blood',
  cTitle: 'calculated pressure (mmHg)', cLV: 'left ventricle', cAo: 'aorta', cLA: 'left atrium', cS1: 'lub', cS2: 'dub', cNow: 'now',
  hrLabel: (hr) => `${hr} beats a minute`,
  hrPresets: [['resting', 75], ['walking', 100], ['running', 150]],
  hrOut: (sv, co, sys, dia) => `each beat <b>${sv} mL</b> · a minute <b>${co} L</b> · pressure <b>${sys}/${dia}</b>`,
  pulseHow: 'Put two fingers on the thumb side of your wrist and tap each time it beats',
  pulseBtn: '♥ Tap',
  pulseCount: (n) => (n < 4 ? `${4 - n} more taps to measure` : 'keep tapping for a better reading'),
  pulseResult: (bpm) => `Your pulse: <b>${bpm} beats a minute</b> — the heart on screen now beats at this speed`,
  pulseReset: 'Reset',
  shortsBtn: '⛶ Watch full screen',
  shortsHint: 'Press Esc or double-tap to leave',
  shortsAgain: 'Watch again',
  shortsExit: 'Leave',
  shortsTag: 'One Second of a Heartbeat',
  why: 'Why?',
  more: 'Go further',
  fold: 'Less',
  unfold: 'Why? · Go further ▾',
  readMore: 'Read more',
  envAxis: 'Top number',
  envAxisVal: 'the moment within one beat, or the time since the drop of blood set off',
  envNote: 'Room sizes, doors and blood speed move with calculated values · shapes are rough, and blue is just a color for blood low in oxygen',
  replay: 'Replay',
  play: 'Play',
  stop: 'Pause',
  chapterShort: (no) => no.replace('Chapter ', ''),
  introKicker: 'The heart and a journey of blood',
  introTitle: 'One Second of a Heartbeat',
  introLead: (n) => `A fist-sized pump beats about 100,000 times a day. Follow what happens inside one beat, and the minute it takes a drop of blood to go once around the body, in ${n} scenes. Pressures and volumes are calculated, not drawn by hand.`,
  continue: 'Continue',
  view: 'Start',
  documentary: 'Documentary',
  toc: 'Contents',
  introNote: 'Drag the view to look around. Drag the bar at the bottom to move between scenes.',
  minutes: (m) => `${m} min`,
  langSwitch: '<a href="/" hreflang="ko" lang="ko">한국어</a>',
  docExit: 'Exit documentary',
  restart: 'From the start',
  prev: 'Previous scene',
  next: 'Next scene',
  rate: 'Playback speed',
  subs: 'CC',
  subsToggle: 'Subtitles on/off',
  mute: 'Mute',
  pause: 'Pause',
  restartAll: 'Watch again',
  backNormal: 'Explore freely',
  seriesMore: 'More in this series',
  endText: 'You followed one heartbeat, and one drop of blood once around the body.',
  endTryQ: '',
  endTry: '',
  noVoice: 'No English voice found on this device — continuing with subtitles.',
  voiceFail: 'Couldn’t load the narration — continuing with subtitles.',
  autoplayBlocked: 'Your browser blocked autoplay. Tap ▶ to start.',
  deviceVoice: (n) => `Reading with the device voice (${n}).`,
  speechFail: 'Browser speech isn’t available — continuing with subtitles.',
};

export const T: Dict = EN ? EN_DICT : KO;
