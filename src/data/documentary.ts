import type { Cue, DocScene } from '../doc/types';
import { FINALE_CLOSE, FINALE_LINES, NUM } from './topics';

/**
 * 다큐멘터리 원고·큐 (원고를 직접 쓴 장면만). 나머지 장면은 본문을 그대로 읽는다(개념 이름을 먼저).
 * 원고에는 본문·왜?·더 알기에 있는 내용만 쓰고 새 사실을 넣지 않는다. CLAUDE.md 의 용어표를 지킨다.
 * 연출 원칙(docs/directing.md): 도착점(뛰는 심장)을 먼저 보이고 과정은 뒤에. 침묵 비트는 영상 전체에 한 번(피날레 넷째 줄 앞).
 * 키: '개념 id/장면 번호(1부터)'
 */
export const DOC_SCENES: Record<string, DocScene> = {
  // 피날레: 이름 + 메시지 네 줄(lines) + 마무리 두 문장. 전체 화면 보기의 끝 화면도 이 마무리 문장을 쓴다 (문장 1~4 = lines, 5~6 = 마무리)
  'finale/1': {
    sentences: [`평생 약 ${NUM.BEATS_LIFE_EOK}억 번.`, ...FINALE_LINES, ...FINALE_CLOSE].map((text, i) => (i === 4 ? { text, pause: 0.9 } : { text })),
    cues: [{ at: { s: 4 }, silence: true }],
  },
};

/**
 * 본문을 그대로 읽는 장면에 연출만 더한다 (문장은 본문 그대로 — 한국어 · 영어 문장 수가 같아 큐가 두 언어에 같이 맞는다).
 *  hook: 소개 문장 바로 뒤에 넣는 한 문장(첫 장면의 '결과부터') · pauses: 문장 번호 → 그 앞에서 더 쉬는 초 · cues: 문장 번호는 hook 을 넣은 뒤 기준
 */
export interface DocPatch {
  hook?: { ko: string; en: string };
  pauses?: Record<number, number>;
  cues: Cue[];
}
export const DOC_PATCH: Record<string, DocPatch> = {
  // 첫 장면: 어둠 속에서 쿵 · 탁 소리와 테두리 빛만 — 결과(지금도 뛰고 있다)를 먼저 던진 뒤, 본문에서 불이 켜지며 심장이 드러난다
  'pump/1': {
    hook: { ko: '이 문장을 듣는 몇 초 사이에도, 당신의 심장은 벌써 몇 번 뛰었습니다.', en: 'In the few seconds it takes to hear this, your heart has already beaten several times.' },
    cues: [{ at: { s: 2 }, ramp: true }],
  },
  // 쿵: 문이 닫히는 순간을 문장 사이 숨 고르기에 맞춘다 (배경음을 낮추고, 화면의 '쿵'이 그 자리에 들어온다)
  'lub/1': {
    pauses: { 2: 0.8 },
    cues: [{ at: { s: 1, f: 0.8 }, ramp: true, dur: 6 }, { at: { s: 2 }, hush: true }],
  },
};
