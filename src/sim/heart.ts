/**
 * 숫자 한 곳 — 심장 계산 모형 · 몸속 길 시간. 3D · HUD · 카드가 모두 이 값을 쓴다.
 *
 * 왼쪽 심장(좌심방 · 좌심실)과 대동맥을 '시간에 따라 굳기가 바뀌는 방' 모형(time-varying elastance,
 * Suga · Sagawa 1973 / 정규화 곡선 Stergiopulos 외 1996)과 2요소 윈드케셀(대동맥의 늘어나는 정도 + 온몸의 저항)로 계산한다.
 * 판막은 압력이 높은 쪽에서 낮은 쪽으로만 열리는 문(다이오드)이다.
 * 값의 크기는 교과서의 건강한 어른 쉴 때 범위(약 120/80 mmHg, 한 번에 약 70 mL)에 들도록 맞춘 '공부용 작은 모형'이다.
 * 오른쪽 심장은 같은 때에 같은 양을 내보낸다고 놓고, 압력만 교과서 비율(약 1/5)로 줄여 보여 준다 (개략).
 *
 * 한 박동의 시간 0 = 심방에 전기 신호가 출발하는 때(심전도 P파 시작).
 */

export interface HeartParams {
  /** 1분에 뛰는 횟수 */
  hr: number;
}

/** 한 박동 안의 표본 (계산 결과) */
export interface Beat {
  hr: number;
  /** 한 박동 길이 (초) */
  T: number;
  /** 심실로 신호가 넘어가는 때 (초) */
  pr: number;
  n: number;
  /** 표본 시각 (초, 0 → T) */
  t: Float32Array;
  pLA: Float32Array;
  pLV: Float32Array;
  pAo: Float32Array;
  vLA: Float32Array;
  vLV: Float32Array;
  /** 좌심방 → 좌심실 (승모판), 좌심실 → 대동맥 (대동맥판) 흐름 mL/s */
  qMV: Float32Array;
  qAV: Float32Array;
  /** 정리한 값 */
  edv: number;
  esv: number;
  sv: number;
  ef: number;
  sys: number;
  dia: number;
  /** 1분에 내보내는 피 (L) */
  co: number;
  /** 판막 사건 시각 (초): 승모판 닫힘(첫 소리 '쿵') · 대동맥판 열림 · 대동맥판 닫힘(둘째 소리 '탁') · 승모판 열림 */
  ev: { mvClose: number; avOpen: number; avClose: number; mvOpen: number };
}

// ---- 모형 값 (건강한 어른, 쉴 때) ----
const P = {
  /** 좌심실: 가장 굳을 때 · 가장 말랑할 때 (mmHg/mL), 압력이 0 인 부피 (mL) */
  lvEmax: 3.2,
  lvEmin: 0.065,
  lvV0: 12,
  /** 좌심방 */
  laEmax: 0.6,
  laEmin: 0.15,
  laV0: 4,
  /** 폐에서 돌아오는 피의 압력 (mmHg) 과 그 길의 저항 */
  pPV: 9,
  rPV: 0.03,
  /** 판막이 열렸을 때의 저항 (mmHg·s/mL) */
  rMV: 0.004,
  rAV: 0.003,
  /** 대동맥이 늘어나는 정도 (mL/mmHg) · 온몸의 저항 (mmHg·s/mL) */
  cAo: 1.2,
  rSys: 1.15,
  /** 운동할 때 (가장 빨리 뛸 때 150회 기준, 개략): 더 세게 짜는 비율 · 근육 혈관이 넓어져 저항이 1/(1+값) 로 · 돌아오는 피가 느는 비율 */
  exSqueeze: 1.6,
  exWiden: 1.6,
  exReturn: 1.0,
};

/** 전기 신호 시각 (초) — 심방 출발 0, 방실 결절에서 기다림, 심실 출발 PR */
export const SIGNAL = {
  /** 심방 전체에 퍼지는 데 */
  atria: 0.08,
  /** 심실로 넘어가는 때 (PR 간격) */
  pr: 0.16,
  /** 심실 전체에 퍼지는 데 (QRS) */
  ventricles: 0.08,
  /** 심방이 짜는 시간 */
  atrialSqueeze: 0.14,
};

/** 정규화한 두 언덕 곡선 (Stergiopulos 외 1996) */
function doubleHill(tn: number) {
  const a = Math.pow(tn / 0.7, 1.9);
  const b = Math.pow(tn / 1.17, 21.9);
  return (a / (1 + a)) * (1 / (1 + b));
}
const HILL_MAX = (() => {
  let m = 0;
  for (let i = 1; i < 4000; i++) m = Math.max(m, doubleHill(i / 2000));
  return m;
})();

/** 좌심실이 굳은 정도 (0 → 1) — 박동 시각 t (초) */
export function lvActivation(t: number, T: number, pr = SIGNAL.pr) {
  const tv = (((t - pr) % T) + T) % T;
  const tmax = 0.1 + 0.25 * T; // 빨리 뛸수록 짜는 시간도 짧아진다 (쉴 때 0.3초)
  return doubleHill(tv / tmax) / HILL_MAX;
}
/** 좌심방이 굳은 정도 (0 → 1) */
export function laActivation(t: number, T: number) {
  const ta = ((t % T) + T) % T;
  const d = SIGNAL.atrialSqueeze;
  return ta < d ? 0.5 * (1 - Math.cos((2 * Math.PI * ta) / d)) : 0;
}

const cache = new Map<number, Beat>();
/** 점검용 (모형 값 맞추기) */
export const __P = P;
export const __clear = () => cache.clear();

/** 심박수 hr 에서 한 박동을 계산한다 (여러 박동을 돌려 자리 잡은 뒤 마지막 한 박동을 기록) */
export function simulate(hr = HR_REST): Beat {
  const key = Math.round(hr);
  const hit = cache.get(key);
  if (hit) return hit;
  const T = 60 / key;
  // 운동하면 신경 · 호르몬이 심장을 더 세게 짜게 하고(굳기 ↑), 근육의 혈관이 넓어져 온몸의 저항이 준다 (개략)
  const ex = Math.max(0, (key - HR_REST) / (HR_RUN - HR_REST));
  const lvEmax = P.lvEmax * (1 + P.exSqueeze * ex);
  const rSys = P.rSys / (1 + P.exWiden * ex);
  const pr = SIGNAL.pr * (1 - 0.3 * ex);
  // 걷고 뛰면 다리 근육이 정맥을 짜 주어 심장으로 돌아오는 피가 늘어난다 (개략)
  const pPV = P.pPV * (1 + P.exReturn * ex);
  const dt = 0.0001;
  const n = 400;
  let vLA = 60, vLV = 120, pAo = 85;
  const out = {
    t: new Float32Array(n), pLA: new Float32Array(n), pLV: new Float32Array(n), pAo: new Float32Array(n),
    vLA: new Float32Array(n), vLV: new Float32Array(n), qMV: new Float32Array(n), qAV: new Float32Array(n),
  };
  const beats = 14;
  const steps = Math.round((beats * T) / dt);
  const recFrom = steps - Math.round(T / dt);
  let rec = 0;
  for (let s = 0; s <= steps; s++) {
    const t = s * dt;
    const eLV = P.lvEmin + (lvEmax - P.lvEmin) * lvActivation(t, T, pr);
    const eLA = P.laEmin + (P.laEmax - P.laEmin) * laActivation(t, T);
    const pLV = eLV * (vLV - P.lvV0);
    const pLA = eLA * (vLA - P.laV0);
    const qPV = (pPV - pLA) / P.rPV;
    const qMV = pLA > pLV ? (pLA - pLV) / P.rMV : 0;
    const qAV = pLV > pAo ? (pLV - pAo) / P.rAV : 0;
    const qSys = pAo / rSys;
    if (s >= recFrom && rec < n) {
      const tr = (s - recFrom) * dt;
      if (tr >= (rec * T) / n) {
        out.t[rec] = tr; out.pLA[rec] = pLA; out.pLV[rec] = pLV; out.pAo[rec] = pAo;
        out.vLA[rec] = vLA; out.vLV[rec] = vLV; out.qMV[rec] = qMV; out.qAV[rec] = qAV;
        rec++;
      }
    }
    vLA += (qPV - qMV) * dt;
    vLV += (qMV - qAV) * dt;
    pAo += ((qAV - qSys) / P.cAo) * dt;
  }
  let edv = 0, esv = Infinity, sys = 0, dia = Infinity;
  for (let i = 0; i < n; i++) {
    edv = Math.max(edv, out.vLV[i]);
    esv = Math.min(esv, out.vLV[i]);
    sys = Math.max(sys, out.pAo[i]);
    dia = Math.min(dia, out.pAo[i]);
  }
  // 판막 사건: 열림 → 닫힘이 바뀌는 표본
  const edge = (q: Float32Array, open: boolean) => {
    for (let i = 0; i < n; i++) {
      const a = q[(i - 1 + n) % n] > 0, b = q[i] > 0;
      if (open ? !a && b : a && !b) return out.t[i];
    }
    return 0;
  };
  // 승모판이 닫히는 때 = 심실이 짜기 시작해 (심방이 다 짠 뒤 흐름이 먼저 멎어도 문이 '쿵' 닫히는 소리는 심실이 짤 때) 좌심실 압력이 좌심방을 넘는 때 (대동맥판이 열리기 직전의 마지막 닫힘)
  const avOpenT = edge(out.qAV, true);
  let mvClose = 0;
  for (let i = 0; i < n; i++) {
    const a = out.qMV[(i - 1 + n) % n] > 0 || out.pLA[(i - 1 + n) % n] > out.pLV[(i - 1 + n) % n];
    const b = out.qMV[i] > 0 || out.pLA[i] > out.pLV[i];
    if (a && !b && out.t[i] <= avOpenT) mvClose = out.t[i];
  }
  const sv = edv - esv;
  const beat: Beat = {
    hr: key, T, pr, n, ...out, edv, esv, sv, ef: sv / edv, sys, dia, co: (sv * key) / 1000,
    ev: { mvClose: Math.max(mvClose, pr + 0.015), avOpen: avOpenT, avClose: edge(out.qAV, false), mvOpen: edge(out.qMV, true) },
  };
  cache.set(key, beat);
  return beat;
}

/** 박동 시각 t(초, 박동 안이 아니어도 됨)의 값 — 표본 사이는 곧게 잇는다 */
export function sampleAt(b: Beat, t: number) {
  const u = ((((t % b.T) + b.T) % b.T) / b.T) * b.n;
  const i = Math.floor(u) % b.n, j = (i + 1) % b.n, f = u - Math.floor(u);
  const L = (a: Float32Array) => a[i] + (a[j] - a[i]) * f;
  return { pLA: L(b.pLA), pLV: L(b.pLV), pAo: L(b.pAo), vLA: L(b.vLA), vLV: L(b.vLV), qMV: L(b.qMV), qAV: L(b.qAV), mvOpen: b.qMV[i] > 0, avOpen: b.qAV[i] > 0 };
}

/** 쉴 때 심박수 (교과서 어른 60~100, 모형은 75 → 한 박동 0.8초) */
export const HR_REST = 75;
export const HR_WALK = 100;
export const HR_RUN = 150;

/** 오른쪽 심장 압력 비율 (우심실 약 25 mmHg / 좌심실 약 120 mmHg, 개략) */
export const RIGHT_RATIO = 0.2;

/**
 * 피 한 방울의 한 바퀴 (초, 쉴 때 · 개략). 출발 = 우심방.
 * 한 바퀴 약 1분은 교과서의 어림값이다 — 실제로는 어느 길(머리 · 다리)로 가느냐에 따라 다르다. 여기서는 발끝까지 다녀오는 긴 길.
 * 폐를 지나는 데 약 4~8초(그중 폐의 가는 혈관 안에 약 0.75초)도 어림값.
 */
export const TRIP = {
  /** 우심방 → 우심실 → 폐동맥 (첫 박동에 밀려 나간다) */
  ra: 0,
  pa: 0.45,
  /** 폐의 가는 혈관 (산소를 받는 곳) */
  lungCap0: 2.4,
  lungCap1: 3.15,
  /** 폐정맥 → 좌심방 도착 */
  la: 5.4,
  /** 좌심실에서 대동맥으로 (다음 박동) */
  ao: 6.6,
  /** 발끝의 가는 혈관 (산소를 내려놓는 곳) */
  legCap0: 22,
  legCap1: 23.5,
  /** 정맥을 타고 우심방으로 돌아옴 */
  back: 60,
};

/** 하루 · 평생 박동 수 (쉴 때 75회 기준 어림) */
export const BEATS_DAY = HR_REST * 60 * 24;
/** 평생 (80년, 어림) */
export const LIFE_YEARS = 80;
export const BEATS_LIFE = BEATS_DAY * 365 * LIFE_YEARS;
/** 어른 몸의 피 (약 5 L) · 혈관 전체 길이 (약 10만 km, 흔한 어림) */
export const BLOOD_L = 5;
export const VESSEL_KM = 100000;
/** 심장 무게 (약 300 g) · 크기 (자기 주먹만 함) */
export const HEART_G = 300;
