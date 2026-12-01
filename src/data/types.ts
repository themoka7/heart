/**
 * 데이터 구조: 장(Chapter) → 개념(Topic) → 장면(Scene). 장면 하나가 화면 하나.
 * 장면은 축 p(피 한 방울이 출발한 뒤 지난 시간, 초)의 구간 p0 → p1 을 정한다.
 * 진행 t(0 → 1)가 정해진 빠르기(rate, 진행/초)로 그 사이를 흐른다. 박동 화면은 p 를 박동 길이로 나눈 나머지로 그린다.
 */
import type { CamPreset, Shot, Stage } from '../view/HeartView';

export type ChapterId = 'open' | 'rooms' | 'beat' | 'trip' | 'change' | 'finale';

export interface Source {
  title: string;
  url: string;
}

export interface Scene {
  /** 무대는 하나 (다른 작품과 같은 틀) */
  stage: Stage;
  /** 축 구간 (초) */
  p0: number;
  p1: number;
  /** 화면 빠르기 (진행 / 초) — 1 / (p1 − p0) 이면 실제 빠르기 */
  rate: number;
  /** 1분에 뛰는 횟수 (없으면 쉴 때 75) */
  hr?: number;
  /** 끝까지 가면 가만히 있어도 다음 장면으로 넘어간다 */
  autoNext?: boolean;
  /** 끝나면 처음부터 다시 */
  loop?: boolean;
  /** 끝난 뒤에도 실제 빠르기로 계속 뛴다 */
  keep?: boolean;
  /** 0 = 사실적인 겉모양, 1 = 속 보기(반투명한 겉 + 안쪽 방 · 문 · 피 흐름). 없으면 1 */
  xray?: number;
  cam: CamPreset;
  /** 움직이는 구도 (HeartView 의 Shot) — 없으면 cam 에 멈춘 구도 + 천천히 돎 */
  shot?: Shot;
  /** 어둠에서 시작해 불이 켜진다 (첫 장면) */
  dark?: boolean;
  /** 장면 도중 카메라가 옮겨 갈 구도들 — at · dur 은 장면 진행(0 → 1) 비율이라 일반 모드와 다큐 모드에서 같은 순간에 움직인다 */
  moves?: { to: CamPreset; at: number; dur: number }[];
  /** 피 한 방울(빛나는 점)을 보인다 */
  flow?: boolean;
  /** 그림 패널: 'chart' = 계산한 압력 그래프와 지금 순간, 'hr' = 심박수 막대 + 그래프 + 계산 결과, 'pulse' = 맥박 재기 */
  panel?: 'chart' | 'hr' | 'pulse';
  /** 피날레 (카메라가 t 를 따라 물러나며 돌고, 온몸의 혈관에 맥박이 번진다) */
  finale?: boolean;
  /** HUD 를 장면이 정한다 (없으면 화면 상태에서 계산) */
  hud?: { big: string; name: string; env: string };
  /** 화면 위 메시지 줄 (피날레) — 진행 at 에서 나타난다 */
  lines?: { at: number; text: string }[];
  /** 장면이 시작될 때 띄우는 한 줄 */
  enter?: string;
  title: string;
  body: string;
  why?: string;
  after?: string;
  callout?: string;
  sources?: Source[];
}

export interface Topic {
  id: string;
  name: string;
  nameSay?: string;
  chapter: ChapterId;
  summary: string;
  scenes: Scene[];
  sources: Source[];
}

/** 영문 위키백과 (제목을 확실히 아는 문서만) */
export const enwiki = (title: string): Source => ({
  title: `Wikipedia: ${title}`,
  url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
});
