import type { DocScene } from '../doc/types';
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
