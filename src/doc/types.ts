/**
 * 다큐멘터리 모드 데이터 형식 (ai-neural · build 와 같은 구조).
 *
 * 시간 지정(At)은 두 가지:
 *  - 숫자: 장면 시작부터의 초
 *  - { s, f }: s번째 문장 시작 + 그 문장 길이의 f 비율 (기본 0)
 * 문장 기준으로 적어 두면, 실제 음성 파일의 문장 시작 시각(marks)에 자동으로 맞춰진다.
 */
export type At = number | { s: number; f?: number };

export interface Sentence {
  /** 자막과 원고 */
  text: string;
  /** TTS 에 읽힐 표현 (발음 보정용). 없으면 text */
  say?: string;
  /** 이 문장 앞에서 더 쉬는 시간(초) — 침묵 비트 */
  pause?: number;
}

/** 카메라 목표: 'scene' = 장면의 구도(데이터의 cam), 'to' = 첫 번째 장면 도중 구도, 'm0'·'m1'… = 데이터 moves 의 구도, 'wide' = 전체 */
export type CameraTarget = 'scene' | 'wide' | 'to' | `m${number}`;

export type Cue =
  | { at: At; camera: CameraTarget; dur?: number }
  /** 장면의 비행(계산 시간)을 이 때부터 흘린다 */
  | { at: At; ramp: true; dur?: number }
  /** 침묵 비트: 이 때 직전 0.9초 동안 음악을 끊고, 이 때 종소리 (영상 전체에 한 번만 — docs/directing.md) */
  | { at: At; silence: true }
  /** 숨 고르기: 이 때 직전 0.9초 동안 배경음만 낮춘다 (종소리 없음 — 화면의 소리 '쿵'이 들어올 자리) */
  | { at: At; hush: true };

export interface DocScene {
  sentences: Sentence[];
  cues: Cue[];
}

/** scripts/gen-narration 이 만드는 음성 매니페스트 (public/narration/manifest.json) */
export interface NarrationAudio {
  src: string;
  /** 초 */
  duration: number;
  /** 각 문장 시작 시각(초) */
  marks: number[];
}
export type NarrationManifest = Record<string, NarrationAudio>;

/** 계산이 끝난 장면 타임라인 */
export interface ResolvedScene {
  key: string;
  sentences: Sentence[];
  marks: number[];
  duration: number;
  audio: NarrationAudio | null;
  cameras: { at: number; dur: number; target: CameraTarget }[];
  ramp: { at: number; dur: number };
  /** 침묵 비트 시각(초) */
  silences: number[];
  /** 숨 고르기 시각(초) */
  hushes: number[];
}
