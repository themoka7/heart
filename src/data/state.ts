import type { ViewState } from '../view/HeartView';
import type { Scene } from './types';
import { HR_REST } from '../sim/heart';

/** 장면이 정하는 화면 상태 (end = 장면 끝). 일반 모드와 다큐 모드가 같이 쓴다 */
export function stateOf(sc: Scene, end: boolean): ViewState {
  return {
    stage: sc.stage, t: end ? 1 : 0, rate: sc.rate, p0: sc.p0, p1: sc.p1, d0: sc.p0, d1: sc.p1,
    flow: sc.flow ? 1 : 0, fin: sc.finale ? 1 : 0, hr: sc.hr ?? HR_REST, keep: sc.keep ? 1 : 0, xray: sc.xray ?? 1, lit: sc.dark && !end ? 0 : 1,
  };
}

/** 장면 하나를 그리는 데 걸리는 화면 시간 (초) */
export const playSec = (sc: Scene) => 1 / sc.rate;
