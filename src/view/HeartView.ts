import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { HR_REST, TRIP, laActivation, lvActivation, sampleAt, simulate, type Beat } from '../sim/heart';
import { T } from '../i18n';

/**
 * 심장 3D (three.js + GSAP). ai-neural 계열 — 화면은 계산한 값으로 그린다.
 * 한 공간(1 단위 = 1 cm, 심장 가운데가 원점)에 심장 · 폐 · 온몸의 혈관이 함께 있다 —
 * 심장에서 물러나면 그대로 폐와 온몸이 보인다(무대를 바꾸지 않는다).
 *
 * 상태: 축 p = 피 한 방울이 우심방을 떠난 뒤 지난 시간(초). p = p0 + (p1 − p0)·t.
 *  - 박동 시각 = p mod 박동 길이 → sim/heart.ts 의 계산값(부피 · 압력 · 판막)으로 방의 크기 · 문 · 피 알갱이 빠르기를 정한다.
 *  - flow = 1 이면 피 한 방울(빛나는 점)이 TRIP 의 시각표대로 몸을 한 바퀴 돈다.
 *  - keep = 1 이면 장면이 끝난 뒤에도 실제 빠르기로 계속 뛴다.
 *  - fin = 1 이면 피날레: 카메라가 진행 t 를 따라 물러나며 돌고, 온몸의 혈관에 맥박이 번진다.
 * 모양과 크기 비율은 개략(공부용 그림)이다. 색: 산소가 많은 피 = 빨강, 적은 피 = 파랑(구분하려고 칠한 색).
 */

export interface Pose {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}
export type Stage = 'body';
export type CamPreset = 'heartFront' | 'heartSide' | 'valves' | 'signal' | 'lungs' | 'chest' | 'body' | 'leg' | 'finale' | 'wide';
/**
 * 움직이는 구도 (장면마다 하나). 매 프레임 화면 상태(진행 t · 박동 시각 · 피 한 방울 자리 · 조명)로 카메라를 정한다 — 건너뛰어도 같은 순간이면 같은 구도.
 *  reveal 어둠 속 가까이 → 불이 켜지며 물러나 심장 전체 · orbit 겉이 투명해지는 동안 돌아 들어감 · doors 지금 열린 문 쪽으로 시선
 *  signal 전기 신호를 따라감 · push 위쪽 방으로 다가감 · lub 들어가는 문 가까이 · tilt 뿜어 나가는 피를 따라 위로 · pull 나가는 문에서 물러남
 *  follow / out / foot / back 피 한 방울을 따라감(심장에서 멀어질수록 물러나 몸의 크기가 드러남) · run 빠르게 흔들리며 돎 · sway 천천히 흔들림
 */
export type Shot = 'reveal' | 'orbit' | 'doors' | 'signal' | 'push' | 'lub' | 'tilt' | 'pull' | 'follow' | 'out' | 'foot' | 'back' | 'run' | 'sway';

export interface ViewState {
  stage: Stage;
  /** 장면 진행 0 → 1 */
  t: number;
  /** 화면 빠르기 (진행 / 초) */
  rate: number;
  /** 축: 피 한 방울이 출발한 뒤 지난 시간 (초) — 장면 시작 → 끝 */
  p0: number;
  p1: number;
  /** (다른 작품과 같은 틀을 쓰려고 둔 칸 — 쓰지 않음) */
  d0: number;
  d1: number;
  /** 1 이면 피 한 방울을 보인다 */
  flow: number;
  /** 1 이면 피날레 */
  fin: number;
  /** 1분에 뛰는 횟수 */
  hr: number;
  /** 1 이면 장면이 끝난 뒤에도 계속 뛴다 */
  keep: number;
  /** 0 = 사실적인 겉모양(모델), 1 = 겉이 반투명해지고 안쪽 방 · 문 · 피 흐름이 보인다 */
  xray: number;
  /** 조명 0 = 어둠(박동마다 테두리 빛만 번쩍), 1 = 보통 — 첫 장면이 어둠에서 드러난다 */
  lit: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const sstep = (a: number, b: number, x: number) => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mod = (a: number, b: number) => ((a % b) + b) % b;

// ---- 색 ----
const RED = new THREE.Color('#e3343c');
const BLUE = new THREE.Color('#3f63e0');
const MUSCLE = new THREE.Color('#c9575a');
const SPARK = new THREE.Color('#ffd76a');

// ---- 심장 (cm, 앞에서 볼 때 화면 오른쪽 = 몸의 왼쪽 = +x, 몸의 앞 = +z) ----
/** 심실의 긴 축: 위쪽 바닥(판막 쪽)에서 아래 끝(심첨)으로 — 몸의 왼쪽 아래로 기울어 있다 */
const AXIS = V(0.55, -0.83, 0.1).normalize();
const LV = { base: V(0.6, 1.0, -0.9), len: 6.6, r: 2.35, rz: 2.35, vRef: 122, muscle: 150 };
const RV = { base: V(-1.3, 0.8, 1.3), len: 5.6, r: 2.1, rz: 1.35, vRef: 122, muscle: 60 };
const LA = { c: V(1.3, 3.1, -2.5), r: V(2.2, 1.7, 1.7), vRef: 65 };
const RA = { c: V(-2.9, 2.2, 0.4), r: V(2.0, 2.3, 1.9), vRef: 65 };
/** 판막: 자리 · 피가 나가는 방향 */
const VALVES = {
  tri: { c: V(-1.75, 0.75, 1.05), dir: V(0.45, -1, 0.15) },
  pul: { c: V(-0.35, 2.5, 1.75), dir: V(0.05, 1, -0.1) },
  mit: { c: V(1.15, 1.35, -1.45), dir: V(0.25, -1, 0.35) },
  aor: { c: V(0.1, 1.9, -0.25), dir: V(-0.1, 1, 0) },
};
/** 전기 신호의 길: 동방 결절(우심방 위) → 방실 결절 → 심실 사이 벽을 따라 심첨으로 */
const SA = V(-2.6, 4.2, 0.6);
const AV = V(-0.6, 0.75, 0.4);
const APEX = V(2.2, -4.5, 0.6);

// ---- 몸 (심장 가운데 = 원점, 키 약 175 cm: 발 −128, 머리 꼭대기 +47) ----
const LUNG_L = V(10, 3, -3);
const LUNG_R = V(-12.5, 3, -3);
const LUNG_SIZE = V(6.5, 12, 7.5);
const FOOT_CAP = V(9.5, -120, 3);

/** 동맥 (심장에서 멀어지는 방향으로 점을 적는다 — 맥박이 그 방향으로 번진다) */
const ARTERIES: THREE.Vector3[][] = [
  // 대동맥 → 배 → 왼다리 · 오른다리
  [VALVES.aor.c, V(-0.4, 5.5, -0.4), V(0.8, 8.3, -1.6), V(2.8, 7.4, -3.4), V(3, 2, -4.6), V(2, -12, -5), V(0.6, -26, -5), V(0, -38, -4)],
  [V(0, -38, -4), V(4.5, -45, -2.5), V(7.5, -70, -0.5), V(9, -96, -1.5), V(9.5, -116, 1.5), FOOT_CAP],
  [V(0, -38, -4), V(-4.5, -45, -2.5), V(-7.5, -70, -0.5), V(-9, -96, -1.5), V(-9.5, -116, 1.5), V(-9.5, -120, 3)],
  // 목 → 머리
  [V(0.3, 8.6, -1.4), V(-1.8, 18, -1), V(-2.8, 30, 0.5), V(-2, 38, 1)],
  [V(1.8, 8.6, -2.4), V(2.6, 18, -1.2), V(3, 30, 0.5), V(2.2, 38, 1)],
  // 팔
  [V(2.6, 8.2, -2.8), V(11, 15, -2.5), V(19.5, 14, -2), V(23.5, -10, 0), V(26, -40, 2), V(27.5, -54, 2.5)],
  [V(-0.8, 8.4, -1), V(-11, 15, -2), V(-19.5, 14, -2), V(-23.5, -10, 0), V(-26, -40, 2), V(-27.5, -54, 2.5)],
];
/** 정맥 (몸 끝에서 심장으로 오는 방향으로 적는다) */
const VEINS: THREE.Vector3[][] = [
  [V(11.5, -121, 4.2), V(11.5, -116, 2.8), V(11, -96, -0.2), V(9.5, -70, 0.8), V(6.5, -45, -1.2), V(-1.5, -38, -2.6)],
  [V(-11.5, -121, 4.2), V(-11.5, -116, 2.8), V(-11, -96, -0.2), V(-9.5, -70, 0.8), V(-6.5, -45, -1.2), V(-1.5, -38, -2.6)],
  [V(-1.5, -38, -2.6), V(-2.5, -24, -3.2), V(-2.8, -12, -2.6), V(-2.6, -3.2, -0.6), V(-2.6, -0.2, 0.2)],
  [V(-4.5, 38, 1.8), V(-5, 30, 1.6), V(-4.2, 18, 0.4), V(-3.4, 10, 0), V(-2.9, 4.3, 0.3)],
  [V(4.6, 38, 1.8), V(5, 30, 1.6), V(4.2, 18, 0.4), V(-1.5, 11.2, 0), V(-3.4, 10, 0)],
  [V(29.5, -54, 3.5), V(28, -40, 3.4), V(25.5, -10, 1.6), V(21, 15.5, -0.6), V(10, 13.5, -0.6), V(-1.5, 11.2, 0)],
  [V(-29.5, -54, 3.5), V(-28, -40, 3.4), V(-25.5, -10, 1.6), V(-21, 15.5, -0.6), V(-10, 13.5, -0.6), V(-3.4, 10, 0)],
];
/** 폐로 가는 길(산소가 적은 피) · 폐에서 오는 길(산소가 많은 피) */
const PULM_A: THREE.Vector3[][] = [
  [VALVES.pul.c, V(-0.1, 5, 1.4), V(-2, 6.2, 0), V(-6, 5.2, -1), LUNG_R.clone().add(V(1.5, 0, 0))],
  [V(-0.1, 5, 1.4), V(2.5, 6.4, -0.5), V(6.5, 5.4, -1.5), LUNG_L.clone().add(V(-1.5, 0, 0))],
];
const PULM_V: THREE.Vector3[][] = [
  [LUNG_R.clone().add(V(1.5, -3, -0.5)), V(-5, 1, -2.8), V(-1.5, 2.4, -3), LA.c.clone().add(V(-1, 0, 0))],
  [LUNG_L.clone().add(V(-1.5, -3, -0.5)), V(6.5, 1.5, -2.8), LA.c.clone().add(V(1, 0, 0))],
];

/** 피 한 방울의 길 (TRIP 시각표의 구간마다 하나) */
function tripCurves() {
  const C = (pts: THREE.Vector3[]) => new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const rvMid = RV.base.clone().addScaledVector(AXIS, RV.len * 0.45);
  const lvMid = LV.base.clone().addScaledVector(AXIS, LV.len * 0.45);
  const lungR = LUNG_R.clone().add(V(1.5, 0, 0));
  const legA = ARTERIES[1];
  const legV = VEINS[0];
  return [
    { t0: TRIP.ra, t1: TRIP.pa, c: C([RA.c, VALVES.tri.c, rvMid, VALVES.pul.c]) },
    { t0: TRIP.pa, t1: TRIP.lungCap0, c: C(PULM_A[0]) },
    { t0: TRIP.lungCap0, t1: TRIP.lungCap1, c: C([lungR, lungR.clone().add(V(-1.6, -1.2, 0.8)), lungR.clone().add(V(-0.6, -2.4, -0.6)), PULM_V[0][0]]) },
    { t0: TRIP.lungCap1, t1: TRIP.la, c: C(PULM_V[0]) },
    { t0: TRIP.la, t1: TRIP.ao, c: C([LA.c, VALVES.mit.c, lvMid, VALVES.aor.c]) },
    { t0: TRIP.ao, t1: TRIP.legCap0, c: C([...ARTERIES[0], ...legA.slice(1)]) },
    { t0: TRIP.legCap0, t1: TRIP.legCap1, c: C([FOOT_CAP, FOOT_CAP.clone().add(V(0.8, -0.8, 1.2)), legV[0]]) },
    { t0: TRIP.legCap1, t1: TRIP.back, c: C([...legV, ...VEINS[2].slice(1), RA.c]) },
  ];
}

export class HeartView {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private scene = new THREE.Scene();
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private labelsEl: HTMLElement;
  private labels = new Map<string, HTMLElement>();
  private time = 0;

  private heartG = new THREE.Group();
  /** 속(방 · 문 · 전기 신호 · 피 알갱이) — 모델 겉모양 안에 들어가게 줄여 둔다 (모델이 앞뒤로 얇다) */
  private innerG = new THREE.Group();
  /** 심장에 붙은 큰 혈관 (모델에 자기 혈관 밑동이 있어, 겉모양만 볼 때는 흐리게) */
  private nearVesselMats: THREE.ShaderMaterial[] = [];
  private bodyG = new THREE.Group();
  private ch: Record<'lv' | 'rv' | 'la' | 'ra', { blood: THREE.Mesh; wall: THREE.Mesh; wallMat: THREE.MeshStandardMaterial }> = {} as never;
  private leaflets: Record<keyof typeof VALVES, THREE.Group[]> = { tri: [], pul: [], mit: [], aor: [] };
  private sigPulse!: THREE.Sprite;
  private saGlow!: THREE.Sprite;
  private avGlow!: THREE.Sprite;
  private sigPath!: THREE.Mesh;
  private vesselMats: THREE.ShaderMaterial[] = [];
  /** 온몸의 혈관 (심장 가까이에서는 흐리게 — 심장을 가리지 않게) */
  private bodyVesselMats: THREE.ShaderMaterial[] = [];
  private glassMats: THREE.ShaderMaterial[] = [];
  private lungMats: THREE.ShaderMaterial[] = [];
  private capNets: THREE.LineSegments[] = [];
  private drop!: THREE.Sprite;
  private dropCore!: THREE.Mesh;
  private trip = tripCurves();
  private parts!: THREE.Points;
  private partU: Float32Array = new Float32Array(0);
  private partSide: Uint8Array = new Uint8Array(0);
  private partOff: Float32Array = new Float32Array(0);
  private paths: { right: THREE.CatmullRomCurve3; left: THREE.CatmullRomCurve3 };

  /** 사실적인 심장 겉모양 — "Realistic Human Heart" (neshallads, Sketchfab, CC BY 4.0) */
  private model = new THREE.Group();
  private modelMats: THREE.MeshStandardMaterial[] = [];
  private modelU = { uBase: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, -1, 0) }, uLen: { value: 1 }, uSR: { value: 1 }, uSL: { value: 1 }, uFA: { value: 1 }, uAC: { value: new THREE.Vector3() } };
  private modelReady = false;
  /** 실제 가슴 CT (뼈 · 혈관) — "3D Human Thorax: Blood volume, skeleton, kidneys" (Advanced Visualization Lab, Indiana University, Sketchfab, CC BY 4.0) */
  private thorax = new THREE.Group();
  private thoraxMats: THREE.MeshStandardMaterial[] = [];
  /** 지금 보이는 '속 보기' 정도 (장면 값 xray 로 부드럽게 따라간다) */
  private xrayK = 1;
  private interior: THREE.Object3D[] = [];

  private beat: Beat = simulate(HR_REST);
  /** 지난 프레임의 박동 시각 (피 알갱이를 그만큼 옮긴다) */
  private lastBeatT = 0;
  private extra = 0;

  private st: ViewState = { stage: 'body', t: 0, rate: 1 / 10, p0: 0, p1: 0, d0: 0, d1: 0, flow: 0, fin: 0, hr: HR_REST, keep: 0, xray: 1, lit: 1 };
  private tweens: Record<string, gsap.core.Tween | null> = {};
  private camTween: { t0: number; dur: number; from: Pose; to: Pose; live: boolean } | null = null;
  private insets = { left: 0, bottom: 0 };
  private noTop = false;
  private needSync = false;
  private last = performance.now();
  private still = new URLSearchParams(location.search).has('still');
  private low: boolean;
  private drift = 0;
  onChange: (() => void) | null = null;
  /** '쿵'(들어가는 문이 닫힘) · '탁'(나가는 문이 닫힘) 순간 — 다큐 모드 소리 */
  onThump: ((kind: 'lub' | 'dub') => void) | null = null;
  private shot: Shot | null = null;
  private shotCam: CamPreset = 'heartFront';
  /** 사용자가 화면을 끌면 그 장면이 끝날 때까지 구도를 따라가지 않는다 */
  private shotHold = false;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private ambLight!: THREE.AmbientLight;
  /** 쿵 · 탁 의 흔들림 */
  private shakeOff = new THREE.Vector3();
  private shakeT0 = -99;
  private shakeAmp = 0;
  private poseFresh = false;

  constructor(private root: HTMLElement) {
    const qs = new URLSearchParams(location.search);
    this.low = qs.has('lq') || (Math.min(innerWidth, innerHeight) < 600 && devicePixelRatio > 2.5);
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.low ? 1.5 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.setClearColor(0x06070c, 1);
    root.append(this.renderer.domElement);
    this.labelsEl = document.createElement('div');
    this.labelsEl.className = 'labels3d';
    root.append(this.labelsEl);

    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 2000);
    this.scene.add(this.camera);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 900;
    this.controls.addEventListener('start', () => {
      this.camTween = null;
      this.shotHold = true;
    });

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: qs.has('lq') ? 0 : this.low ? 2 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.5, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    const key = new THREE.DirectionalLight(0xfff2ea, 1.6);
    key.position.set(8, 14, 16);
    const rimL = new THREE.DirectionalLight(0x8fb4ff, 0.9);
    rimL.position.set(-12, 6, -10);
    this.ambLight = new THREE.AmbientLight(0x3a3040, 0.7);
    this.keyLight = key;
    this.rimLight = rimL;
    this.scene.add(key, rimL, this.ambLight);

    const rvMid = RV.base.clone().addScaledVector(AXIS, RV.len * 0.5);
    const lvMid = LV.base.clone().addScaledVector(AXIS, LV.len * 0.5);
    this.paths = {
      right: new THREE.CatmullRomCurve3([V(-2.6, -3, -0.4), RA.c.clone().add(V(-0.4, 0, 0)), VALVES.tri.c, rvMid, RV.base.clone().addScaledVector(AXIS, RV.len * 0.2).add(V(0.3, 0, 0.3)), VALVES.pul.c, V(-0.1, 5, 1.4)], false, 'centripetal'),
      left: new THREE.CatmullRomCurve3([LA.c.clone().add(V(1.6, 0, -0.2)), LA.c, VALVES.mit.c, lvMid, LV.base.clone().addScaledVector(AXIS, LV.len * 0.2).add(V(-0.4, 0, 0.3)), VALVES.aor.c, V(-0.4, 5.5, -0.4)], false, 'centripetal'),
    };

    this.buildHeart();
    this.loadModel();
    this.buildBody();
    this.loadThorax();
    this.buildParticles();
    this.buildDrop();
    this.scene.add(this.heartG, this.bodyG);

    new ResizeObserver(() => this.resize()).observe(root);
    this.resize();
    this.sync();
    this.flyTo(this.pose('heartFront'), true);
    // GSAP 를 이 그리기 루프에서 함께 돌린다 — 따로 돌면 상태(t)가 바뀌는 때와 카메라를 정하는 때가 프레임마다 엇갈려 움직이는 구도가 떨린다
    gsap.ticker.remove(gsap.updateRoot);
    const loop = () => {
      this.frame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // =====================================================================
  // 재료
  // =====================================================================

  /** 둥글고 부드러운 점 (PointsMaterial 기본은 네모 점) */
  private dotTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.75)');
    gr.addColorStop(0.65, 'rgba(255,255,255,0.15)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  private glow(color: THREE.Color, size: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    s.scale.setScalar(size);
    return s;
  }

  /** 혈관: 빛 + 가장자리 밝게 + 맥박 띠(피날레) — 셰이더 규칙: pow 없음, 색은 max(c, 0.) */
  private vesselMat(color: THREE.Color, len: number, dir: number, alpha = 1) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uC: { value: color.clone() }, uTime: { value: 0 }, uGlow: { value: 0 }, uLen: { value: len }, uDir: { value: dir }, uA: { value: alpha }, uBandA: { value: 1 } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vWy;
        void main(){ vUv = uv; vN = normalMatrix * normal; vWy = (modelMatrix * vec4(position, 1.)).y; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uTime; uniform float uGlow; uniform float uLen; uniform float uDir; uniform float uA; uniform float uBandA;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vWy;
        void main(){
          vec3 n = normalize(vN + vec3(0., 0., 1e-4)); vec3 v = normalize(vV + vec3(0., 0., 1e-4));
          float lam = 0.38 + 0.62 * max(dot(n, normalize(vec3(0.35, 0.75, 0.55))), 0.);
          float rim = 1. - clamp(abs(dot(n, v)), 0., 1.); rim = rim * rim;
          float d = (uDir > 0. ? vUv.x : 1. - vUv.x) * uLen;
          float ph = fract(d / 60. - uTime);
          float w = (ph - 0.5) * 12.; float wave = 1. / (1. + w * w);
          vec3 col = uC * lam + uC * rim * 0.45 + uC * wave * uGlow * 2.2 + vec3(1.) * wave * uGlow * 0.25;
          // 가슴 CT 가 보이는 동안: 가슴 높이(아래 −28 ~ 위 +17 cm)의 그림 혈관은 흐리게 (실제 혈관과 겹치지 않게)
          float band = smoothstep(-31., -26., vWy) * (1. - smoothstep(15., 19., vWy));
          gl_FragColor = vec4(max(col, 0.), uA * mix(1., uBandA, band));
        }`,
      transparent: true,
      depthWrite: alpha >= 1,
    });
    this.vesselMats.push(m);
    return m;
  }

  /** 유리 같은 몸 · 폐: 가장자리만 은은하게 */
  private glassMat(color: THREE.Color, k: number, list: THREE.ShaderMaterial[]) {
    const m = new THREE.ShaderMaterial({
      uniforms: { uC: { value: color.clone() }, uA: { value: 0 }, uK: { value: k } },
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; uniform float uA; uniform float uK; varying vec3 vN; varying vec3 vV;
        void main(){ vec3 n = normalize(vN + vec3(0., 0., 1e-4)); vec3 v = normalize(vV + vec3(0., 0., 1e-4));
          float rim = 1. - clamp(abs(dot(n, v)), 0., 1.); float a = (rim * rim * 0.9 + uK) * uA;
          gl_FragColor = vec4(max(uC * a, 0.), 1.); }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      side: THREE.DoubleSide,
    });
    list.push(m);
    return m;
  }

  private tube(pts: THREE.Vector3[], r: number, mat: THREE.Material) {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    return new THREE.Mesh(new THREE.TubeGeometry(c, Math.max(24, Math.round(c.getLength() * 1.2)), r, 10, false), mat);
  }
  private curveLen(pts: THREE.Vector3[]) {
    return new THREE.CatmullRomCurve3(pts, false, 'centripetal').getLength();
  }

  // =====================================================================
  // 심장: 방 네 개 · 판막 네 개 · 큰 혈관 · 전기 신호 길
  // =====================================================================

  /** 심실 모양: 위가 판막 쪽(둥근 바닥), 아래로 갈수록 가늘어져 끝(심첨). 원점 = 바닥, 길이 1, −y 방향 */
  private ventricleGeo() {
    const pts: THREE.Vector2[] = [];
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const y = -0.22 + (1.22 * i) / n; // −0.22(바닥 위 둥근 곳) → 1(끝)
      const r = y < 0 ? Math.sqrt(Math.max(0, 1 - (y / 0.22) * (y / 0.22))) : Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.3 * y);
      pts.push(new THREE.Vector2(Math.max(r, 0.0001), -y));
    }
    pts.reverse();
    const g = new THREE.LatheGeometry(pts, 48);
    g.computeVertexNormals();
    return g;
  }

  private buildHeart() {
    const vg = this.ventricleGeo();
    const sg = new THREE.SphereGeometry(1, 48, 32);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), AXIS);
    const mk = (geo: THREE.BufferGeometry, blood: THREE.Color, order: number) => {
      const bMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: blood, roughness: 0.35, metalness: 0.05, emissive: blood, emissiveIntensity: 0.18 }));
      const wallMat = new THREE.MeshStandardMaterial({ color: MUSCLE, roughness: 0.55, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, emissive: SPARK, emissiveIntensity: 0 });
      const wall = new THREE.Mesh(geo, wallMat);
      wall.renderOrder = order;
      return { blood: bMesh, wall, wallMat };
    };
    this.ch.lv = mk(vg, RED, 3);
    this.ch.rv = mk(vg, BLUE, 4);
    this.ch.la = mk(sg, RED, 2);
    this.ch.ra = mk(sg, BLUE, 2);
    for (const k of ['lv', 'rv'] as const) {
      const d = k === 'lv' ? LV : RV;
      for (const m of [this.ch[k].blood, this.ch[k].wall]) {
        m.position.copy(d.base);
        m.quaternion.copy(q);
      }
    }
    for (const k of ['la', 'ra'] as const) {
      const d = k === 'la' ? LA : RA;
      for (const m of [this.ch[k].blood, this.ch[k].wall]) m.position.copy(d.c);
    }
    for (const k of ['lv', 'rv', 'la', 'ra'] as const) {
      this.innerG.add(this.ch[k].blood, this.ch[k].wall);
      this.interior.push(this.ch[k].blood, this.ch[k].wall);
    }

    // 판막: 고리 + 날개 (열림 = 피가 나가는 쪽으로 젖혀짐)
    const ringMat = new THREE.MeshStandardMaterial({ color: '#f3e6da', roughness: 0.5, emissive: '#f3e6da', emissiveIntensity: 0.15 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#fff4ea', roughness: 0.45, side: THREE.DoubleSide, transparent: true, opacity: 0.92, emissive: '#fff4ea', emissiveIntensity: 0.2 });
    for (const [k, v] of Object.entries(VALVES) as [keyof typeof VALVES, (typeof VALVES)['tri']][]) {
      const g = new THREE.Group();
      g.position.copy(v.c);
      g.quaternion.setFromUnitVectors(V(0, 1, 0), v.dir.clone().normalize());
      const R = k === 'tri' || k === 'mit' ? 1.15 : 0.95;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.11, 10, 40), ringMat);
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      const nLeaf = k === 'mit' ? 2 : 3;
      for (let i = 0; i < nLeaf; i++) {
        const a = (i / nLeaf) * Math.PI * 2;
        const hinge = new THREE.Group();
        hinge.position.set(Math.cos(a) * R, 0, Math.sin(a) * R);
        hinge.rotation.y = -a;
        // 날개: 고리에서 가운데로 향하는 부채꼴 (hinge 기준 −x 방향)
        const leaf = new THREE.Mesh(new THREE.CircleGeometry(R, 16, Math.PI - Math.PI / nLeaf, (2 * Math.PI) / nLeaf), leafMat);
        leaf.rotation.x = -Math.PI / 2;
        leaf.position.x = 0;
        hinge.add(leaf);
        g.add(hinge);
        this.leaflets[k].push(hinge);
      }
      this.innerG.add(g);
      this.interior.push(g);
    }

    // 큰 혈관 (심장 근처)
    const nearA = this.vesselMat(RED, 30, 1);
    const nearV = this.vesselMat(BLUE, 30, -1);
    const pa = this.vesselMat(BLUE, 20, 1);
    const pv = this.vesselMat(RED, 20, -1);
    this.nearVesselMats.push(nearA, nearV, pa, pv);
    this.heartG.add(this.tube(ARTERIES[0].slice(0, 5), 1.15, nearA));
    this.heartG.add(this.tube(VEINS[2].slice(2), 1.05, nearV));
    this.heartG.add(this.tube(VEINS[3].slice(3), 0.95, nearV));
    for (const p of PULM_A) this.heartG.add(this.tube(p, 0.85, pa));
    for (const p of PULM_V) this.heartG.add(this.tube(p, 0.55, pv));

    // 전기 신호: 동방 결절 · 방실 결절 · 길
    this.saGlow = this.glow(SPARK, 1.6);
    this.saGlow.position.copy(SA);
    this.avGlow = this.glow(SPARK, 1.3);
    this.avGlow.position.copy(AV);
    this.sigPulse = this.glow(SPARK, 2.2);
    const sp = new THREE.CatmullRomCurve3([SA, V(-1.8, 2.4, 0.6), AV, V(0.6, -1.4, 0.6), APEX]);
    this.sigPath = new THREE.Mesh(new THREE.TubeGeometry(sp, 60, 0.07, 6), new THREE.MeshBasicMaterial({ color: SPARK, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.innerG.add(this.saGlow, this.avGlow, this.sigPulse, this.sigPath);
    // 속을 모델 안으로: 판막 높이 근처를 가운데로 두고 좌우 · 앞뒤를 줄인다
    const piv = V(0, 0.8, -0.3);
    this.innerG.scale.set(0.76, 0.92, 0.72);
    this.innerG.position.copy(piv).sub(piv.clone().multiply(this.innerG.scale));
    this.heartG.add(this.innerG);
    this.innerG.updateMatrixWorld(true);
    this.interior.push(this.saGlow, this.avGlow, this.sigPath);
  }

  /** 모델 회전 (모델 좌표 → 심장 좌표). 앞(+z)에서 보면 심첨이 화면 오른쪽 아래(몸의 왼쪽) */
  static MODEL_ROT = new THREE.Euler(0, 0, 0.35, 'YXZ');
  /** 모델 높이 (cm) — 어른 심장 약 12 cm */
  static MODEL_H = 12.5;
  static MODEL_POS = new THREE.Vector3(0, 0, 0);

  private loadModel() {
    this.model.visible = false;
    this.heartG.add(this.model);
    new GLTFLoader()
      .loadAsync('/models/heart.glb')
      .then((g) => {
        const root = g.scene;
        // 크기 · 가운데 맞추기
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const c = box.getCenter(new THREE.Vector3());
        const k = HeartView.MODEL_H / Math.max(size.x, size.y, size.z);
        const inner = new THREE.Group();
        root.position.sub(c);
        inner.add(root);
        inner.scale.setScalar(k);
        inner.rotation.copy(HeartView.MODEL_ROT);
        inner.position.copy(HeartView.MODEL_POS);
        this.model.add(inner);
        this.model.updateMatrixWorld(true);
        root.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const m = (mesh.material as THREE.MeshStandardMaterial).clone();
          m.transparent = true;
          m.envMapIntensity = 0.6;
          m.emissive = new THREE.Color('#ffb070');
          m.emissiveIntensity = 0;
          // 박동: 심실 쪽(바닥 아래)은 심실 부피대로, 심방 쪽(바닥 위)은 심방 부피대로 오므린다 — 모델 좌표에서 계산
          const inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
          const toL = (v: THREE.Vector3) => v.clone().applyMatrix4(inv);
          const base = LV.base.clone().lerp(RV.base, 0.4);
          const bL = toL(base);
          const aL = toL(base.clone().add(AXIS)).sub(bL);
          const lenL = aL.length();
          this.modelU.uBase.value.copy(bL);
          this.modelU.uAxis.value.copy(aL).normalize();
          this.modelU.uLen.value = LV.len * 1.1 * lenL;
          this.modelU.uAC.value.copy(toL(LA.c.clone().lerp(RA.c, 0.5)));
          m.onBeforeCompile = (sh) => {
            Object.assign(sh.uniforms, this.modelU);
            sh.vertexShader = sh.vertexShader
              .replace('#include <common>', `#include <common>
                uniform vec3 uBase; uniform vec3 uAxis; uniform float uLen; uniform float uSR; uniform float uSL; uniform float uFA; uniform vec3 uAC;`)
              .replace('#include <begin_vertex>', `#include <begin_vertex>
                { vec3 d = transformed - uBase; float a = dot(d, uAxis); vec3 r = d - uAxis * a;
                  float wv = smoothstep(-0.08 * uLen, 0.25 * uLen, a);
                  vec3 pv = uBase + uAxis * (a * mix(1.0, uSL, wv)) + r * mix(1.0, uSR, wv);
                  float wa = 1.0 - smoothstep(-0.2 * uLen, 0.02 * uLen, a);
                  pv += (pv - uAC) * (uFA - 1.0) * wa;
                  transformed = pv; }`);
          };
          mesh.material = m;
          mesh.renderOrder = 6;
          this.modelMats.push(m);
        });
        this.modelReady = true;
        this.xrayK = this.st.xray;
        this.needSync = true;
      })
      .catch((e) => console.warn('[heart] 모델을 불러오지 못함', e));
  }

  /** 가슴 CT 배치: 원본 단위 → cm (갈비뼈 폭 약 112 단위 ≈ 30 cm), 잘라 낸 심장 자리(prepare-thorax 의 HEART)를 원점 근처에 */
  static THORAX_K = 0.27;
  static THORAX_AT = new THREE.Vector3(28, 110, 46);
  static THORAX_SHIFT = new THREE.Vector3(1.8, 0, 0);

  private loadThorax() {
    this.thorax.visible = false;
    this.bodyG.add(this.thorax);
    new GLTFLoader()
      .loadAsync('/models/thorax.glb')
      .then((g) => {
        const root = g.scene;
        root.scale.setScalar(HeartView.THORAX_K);
        root.position.copy(HeartView.THORAX_AT).multiplyScalar(-HeartView.THORAX_K).add(HeartView.THORAX_SHIFT);
        root.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const bone = mesh.name === 'bone' || (mesh.material as THREE.Material).name === 'bone';
          const m = new THREE.MeshStandardMaterial({
            color: bone ? '#e8e1d6' : '#c8222a',
            roughness: bone ? 0.55 : 0.4,
            metalness: 0,
            emissive: bone ? '#000000' : '#5a0508',
            emissiveIntensity: bone ? 0 : 0.35,
            transparent: true,
            opacity: 1,
            depthWrite: !bone,
          });
          m.name = bone ? 'bone' : 'blood';
          mesh.material = m;
          mesh.renderOrder = bone ? 8 : 4;
          this.thoraxMats.push(m);
        });
        this.thorax.add(root);
        this.thorax.visible = true;
      })
      .catch((e) => console.warn('[heart] 가슴 모델을 불러오지 못함', e));
  }

  // =====================================================================
  // 몸: 유리 같은 사람 · 폐 · 온몸의 혈관 · 가는 혈관(폐 · 발끝)
  // =====================================================================

  private buildBody() {
    const glassC = new THREE.Color('#7fa6d8');
    const gm = this.glassMat(glassC, 0.015, this.glassMats);
    const add = (g: THREE.BufferGeometry, p: THREE.Vector3, s = V(1, 1, 1), rz = 0) => {
      const m = new THREE.Mesh(g, gm);
      m.position.copy(p);
      m.scale.copy(s);
      m.rotation.z = rz;
      m.renderOrder = 10;
      this.bodyG.add(m);
    };
    add(new THREE.CapsuleGeometry(13, 34, 8, 24), V(0, -10, -1.5), V(1.3, 1, 0.72));
    add(new THREE.SphereGeometry(10, 32, 24), V(0, 36, 1), V(0.85, 1.08, 0.95));
    add(new THREE.CylinderGeometry(4.5, 5.5, 10, 20), V(0, 24, 0));
    for (const s of [1, -1]) {
      add(new THREE.CapsuleGeometry(3.8, 62, 6, 16), V(s * 25, -20, 1), V(1, 1, 1), s * 0.08);
      add(new THREE.CapsuleGeometry(6.2, 78, 6, 16), V(s * 9.5, -85, 0), V(1, 1, 1), s * -0.02);
    }

    // 폐
    const lungC = new THREE.Color('#ff9fb0');
    for (const c of [LUNG_L, LUNG_R]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), this.glassMat(lungC, 0.05, this.lungMats));
      m.position.copy(c);
      m.scale.copy(LUNG_SIZE);
      m.renderOrder = 9;
      this.bodyG.add(m);
    }

    // 온몸의 혈관 (심장 근처 굵은 부분은 heartG 에)
    ARTERIES.forEach((pts, i) => {
      const r = i === 0 ? 1.0 : i < 3 ? 0.62 : 0.45;
      const m = this.vesselMat(RED, this.curveLen(pts) + (i === 1 || i === 2 ? 60 : i > 4 ? 18 : 0), 1);
      this.bodyVesselMats.push(m);
      this.bodyG.add(this.tube(i === 0 ? pts.slice(3) : pts, r, m));
    });
    VEINS.forEach((pts, i) => {
      const r = i === 2 ? 1.0 : i < 2 ? 0.7 : 0.5;
      const m = this.vesselMat(BLUE, this.curveLen(pts), -1);
      this.bodyVesselMats.push(m);
      this.bodyG.add(this.tube(i === 2 ? pts.slice(0, 4) : pts, r, m));
    });

    // 가는 혈관 그물: 폐(파랑 → 빨강) · 발끝(빨강 → 파랑)
    const net = (center: THREE.Vector3, size: THREE.Vector3, from: THREE.Color, to: THREE.Color, n: number) => {
      const pos: number[] = [];
      const col: number[] = [];
      for (let i = 0; i < n; i++) {
        const a = V((Math.random() * 2 - 1) * size.x, (Math.random() * 2 - 1) * size.y, (Math.random() * 2 - 1) * size.z).add(center);
        const b = a.clone().add(V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(size.length() * 0.35));
        pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
        const k = i / n;
        const c1 = from.clone().lerp(to, k), c2 = from.clone().lerp(to, Math.min(1, k + 0.1));
        col.push(c1.r, c1.g, c1.b, c2.r, c2.g, c2.b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.capNets.push(l);
      this.bodyG.add(l);
    };
    net(LUNG_R.clone().add(V(0, -1, 0)), V(3.5, 6, 3.5), BLUE, RED, 220);
    net(LUNG_L.clone().add(V(0, -1, 0)), V(3.5, 6, 3.5), BLUE, RED, 220);
    net(FOOT_CAP.clone().add(V(1, -0.5, 0.6)), V(1.6, 1.2, 1.4), RED, BLUE, 90);
    net(V(-10.5, -120.5, 3.6), V(1.6, 1.2, 1.4), RED, BLUE, 90);
  }

  // =====================================================================
  // 피 알갱이 (심장 안): 오른쪽 길(파랑) · 왼쪽 길(빨강) — 빠르기 = 계산한 흐름
  // =====================================================================

  private buildParticles() {
    const n = this.low ? 220 : 360;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    this.partU = new Float32Array(n);
    this.partSide = new Uint8Array(n);
    this.partOff = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.partU[i] = Math.random();
      this.partSide[i] = i % 2;
      this.partOff.set([(Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.4], i * 3);
      const c = i % 2 ? RED : BLUE;
      col.set([c.r * 1.3, c.g * 1.3, c.b * 1.3], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.42, map: this.dotTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    this.parts.frustumCulled = false;
    this.parts.renderOrder = 5;
    this.innerG.add(this.parts);
  }

  private buildDrop() {
    // 피 한 방울은 심장 · 혈관 안에 있어도 늘 보이게 (가려지지 않게 맨 위에 그린다)
    this.drop = this.glow(new THREE.Color('#ffffff'), 3.2);
    (this.drop.material as THREE.SpriteMaterial).depthTest = false;
    this.dropCore = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
    this.drop.renderOrder = 30;
    this.dropCore.renderOrder = 31;
    this.scene.add(this.drop, this.dropCore);
  }

  // =====================================================================
  // 상태
  // =====================================================================

  get(): ViewState {
    return { ...this.st };
  }
  /** 축: 출발 후 지난 시간 (초) */
  p() {
    return this.st.p0 + (this.st.p1 - this.st.p0) * this.st.t;
  }
  /** 박동 안의 시각 (초) */
  beatT() {
    return mod(this.p() + this.extra, this.beat.T);
  }
  set(p: Partial<ViewState>) {
    for (const k of Object.keys(p) as (keyof ViewState)[]) this.tweens[k]?.kill();
    Object.assign(this.st, p);
    if (p.t !== undefined || p.p0 !== undefined) this.extra = 0;
    this.sync();
  }
  animate(p: Partial<ViewState>, dur = 1.4, ease = 'power2.inOut', onDone?: () => void) {
    let first = true;
    for (const k of Object.keys(p) as (keyof ViewState)[]) {
      if (k === 'stage') continue;
      this.tweens[k]?.kill();
      const done = first ? onDone : undefined;
      first = false;
      this.tweens[k] = gsap.to(this.st, { [k]: p[k] as number, duration: dur, ease, onUpdate: () => (this.needSync = true), onComplete: done });
    }
  }
  stop() {
    for (const k of Object.keys(this.tweens)) this.tweens[k]?.kill();
  }
  /** 지금 화면의 계산값 (그림 패널 · HUD) */
  sample() {
    return sampleAt(this.beat, this.beatT());
  }
  beatInfo() {
    return this.beat;
  }

  private sync() {
    const hr = Math.round(this.st.hr);
    if (hr !== this.beat.hr) this.beat = simulate(hr);
    this.syncHeart();
    this.syncDrop();
    this.onChange?.();
  }

  private syncHeart() {
    const b = this.beat;
    const tb = this.beatT();
    const s = sampleAt(b, tb);
    // 심실: 부피가 줄면 굵기가 많이, 길이가 조금 준다. 벽(근육)은 부피가 그대로라 짤수록 두꺼워진다
    const vent = (k: 'lv' | 'rv', d: typeof LV, v: number) => {
      const kIn = v / d.vRef;
      const sr = Math.pow(kIn, 0.4), sl = Math.pow(kIn, 0.2);
      this.ch[k].blood.scale.set(d.r * sr, d.len * sl, d.rz * sr);
      const kOut = (v + d.muscle) / (d.vRef + d.muscle);
      const or = Math.pow(kOut, 0.4) * 1.28, ol = Math.pow(kOut, 0.2) * 1.08;
      this.ch[k].wall.scale.set(d.r * or, d.len * ol, d.rz * or);
    };
    vent('lv', LV, s.vLV);
    vent('rv', RV, s.vLV); // 오른쪽은 같은 양을 같은 때에 (개략)
    const atr = (k: 'la' | 'ra', d: typeof LA, v: number) => {
      const f = Math.cbrt(Math.max(0.2, v / d.vRef));
      this.ch[k].blood.scale.copy(d.r).multiplyScalar(f * 0.86);
      this.ch[k].wall.scale.copy(d.r).multiplyScalar(f * 0.86 + 0.32);
    };
    atr('la', LA, s.vLA);
    atr('ra', RA, s.vLA);
    // 겉모양(모델): 심실 두 개 + 근육 부피가 그대로라 겉은 속보다 덜 줄어든다
    const kOut = (2 * s.vLV + LV.muscle + RV.muscle) / (2 * LV.vRef + LV.muscle + RV.muscle);
    this.modelU.uSR.value = Math.pow(kOut, 0.4);
    this.modelU.uSL.value = Math.pow(kOut, 0.2);
    this.modelU.uFA.value = Math.cbrt(Math.max(0.3, s.vLA / LA.vRef)) * 0.35 + 0.65;
    // 짜는 동안 근육이 빛난다 (전기 신호를 받은 곳)
    const lvA = lvActivation(tb, b.T, b.pr), laA = laActivation(tb, b.T);
    this.ch.lv.wallMat.emissiveIntensity = this.ch.rv.wallMat.emissiveIntensity = 0.55 * lvA;
    this.ch.la.wallMat.emissiveIntensity = this.ch.ra.wallMat.emissiveIntensity = 0.55 * laA;
    this.modelMats.forEach((m) => (m.emissiveIntensity = 0.18 * Math.max(lvA, laA * 0.6)));
    // 판막: 열림 각도 (열리고 닫히는 순간을 아주 짧게 부드럽게)
    const near = (q: Float32Array) => {
      const u = (tb / b.T) * b.n;
      let k = 0;
      for (let d = -3; d <= 3; d++) k += q[mod(Math.floor(u) + d, b.n)] > 0 ? 1 : 0;
      return k / 7;
    };
    const mitK = near(b.qMV), aorK = near(b.qAV);
    const open = (k: keyof typeof VALVES, x: number) => this.leaflets[k].forEach((h) => (h.rotation.z = -1.25 * x));
    open('mit', mitK);
    open('tri', mitK);
    open('aor', aorK);
    open('pul', aorK);
    // 전기 신호
    const sig = this.signalPos(tb);
    this.sigPulse.visible = sig !== null;
    if (sig) this.sigPulse.position.copy(sig);
    const saK = tb < 0.06 ? 1 - tb / 0.06 : 0;
    (this.saGlow.material as THREE.SpriteMaterial).opacity = 0.35 + 0.65 * saK;
    const avK = tb > 0.04 && tb < b.pr + 0.02 ? 1 : 0.3;
    (this.avGlow.material as THREE.SpriteMaterial).opacity = avK;
  }

  /** 전기 신호의 위치: 동방 결절 → (심방에 퍼짐) 방실 결절에서 기다림 → 심실 사이 벽을 따라 심첨으로 */
  private signalPos(tb: number): THREE.Vector3 | null {
    const pr = this.beat.pr;
    if (tb < 0.05) return SA.clone().lerp(V(-1.8, 2.4, 0.6), tb / 0.05);
    if (tb < 0.08) return V(-1.8, 2.4, 0.6).lerp(AV, (tb - 0.05) / 0.03);
    if (tb < pr) return AV.clone();
    if (tb < pr + 0.05) return AV.clone().lerp(APEX, (tb - pr) / 0.05);
    return null;
  }

  /** 피 한 방울의 자리 · 색 (TRIP 시각표) */
  dropAt(p: number) {
    const tp = mod(p, TRIP.back);
    const seg = this.trip.find((s) => tp >= s.t0 && tp < s.t1) ?? this.trip[this.trip.length - 1];
    const k = clamp01((tp - seg.t0) / (seg.t1 - seg.t0));
    const si = this.trip.indexOf(seg);
    const pos = seg.c.getPointAt(k);
    // 심장 안을 지나는 구간은 속(innerG)과 같은 크기로
    if (si === 0 || si === 4) pos.applyMatrix4(this.innerG.matrix);
    let red = 0;
    if (tp < TRIP.lungCap0) red = 0;
    else if (tp < TRIP.lungCap1) red = (tp - TRIP.lungCap0) / (TRIP.lungCap1 - TRIP.lungCap0);
    else if (tp < TRIP.legCap0) red = 1;
    else if (tp < TRIP.legCap1) red = 1 - (tp - TRIP.legCap0) / (TRIP.legCap1 - TRIP.legCap0);
    return { pos, red, seg: si };
  }
  private syncDrop() {
    const on = this.st.flow > 0.5;
    this.drop.visible = this.dropCore.visible = on;
    if (!on) return;
    const d = this.dropAt(this.p());
    this.drop.position.copy(d.pos);
    this.dropCore.position.copy(d.pos);
    const c = BLUE.clone().lerp(RED, d.red);
    (this.drop.material as THREE.SpriteMaterial).color.copy(c).multiplyScalar(1.6);
    (this.dropCore.material as THREE.MeshBasicMaterial).color.copy(c).lerp(new THREE.Color('#ffffff'), 0.35);
  }

  /** 장면으로 건너뛸 때: 속 보기 정도를 장면 값으로 바로 (서서히 바뀌는 것은 장면이 이어질 때만) */
  snap() {
    this.xrayK = this.modelReady ? this.st.xray : 1;
  }

  /** 박동 단계 (HUD · 그림 패널) */
  phase(): 'atria' | 'toVent' | 'build' | 'eject' | 'relax' | 'fill' {
    const b = this.beat, tb = this.beatT(), e = b.ev;
    if (tb < 0.14) return 'atria';
    if (tb < e.mvClose) return 'toVent';
    if (tb < e.avOpen) return 'build';
    if (tb < e.avClose) return 'eject';
    if (tb < e.mvOpen) return 'relax';
    return 'fill';
  }

  hud(): { big: string; name: string; env: string } {
    const p = this.p();
    const s = this.sample();
    if (this.st.flow > 0.5) {
      const d = this.dropAt(p);
      return { big: T.tripBig(p), name: T.tripSeg[d.seg], env: T.tripEnv[d.seg] };
    }
    const ph = this.phase();
    return { big: T.beatBig(this.beatT()), name: T.phase[ph], env: T.pressEnv(Math.round(s.pLV), Math.round(s.pAo), this.beat.hr) };
  }

  // =====================================================================
  // 카메라
  // =====================================================================

  pose(preset: CamPreset): Pose {
    const portrait = this.root.clientWidth < this.root.clientHeight;
    const f = portrait ? 1.55 : 1;
    switch (preset) {
      case 'heartFront':
        return { pos: V(5, 4, 30).multiplyScalar(portrait ? 1.22 : 1), look: V(0.2, 0, 0) };
      case 'heartSide':
        return { pos: V(22, 6, 18).multiplyScalar(f), look: V(0.4, 0, -0.5) };
      case 'valves':
        return { pos: V(3, 15, 17).multiplyScalar(f), look: V(-0.2, 1.4, 0) };
      case 'signal':
        return { pos: V(-9, 6, 22).multiplyScalar(f), look: V(-0.6, 0, 0.3) };
      case 'lungs':
        return { pos: V(4, 12, 72).multiplyScalar(f), look: V(0, 2, 0) };
      case 'chest':
        return { pos: V(10, 14, 120).multiplyScalar(f), look: V(0, 0, 0) };
      case 'leg':
        return { pos: FOOT_CAP.clone().add(V(22, 12, 30).multiplyScalar(f)), look: FOOT_CAP.clone().add(V(0, 2, 0)) };
      case 'finale':
        return this.finPose(0);
      case 'body':
      case 'wide':
      default:
        return portrait ? { pos: V(70, -15, 470), look: V(0, -42, 0) } : { pos: V(60, -10, 300), look: V(0, -40, 0) };
    }
  }
  /** 지금 장면의 구도 — 움직이는 구도(shot)면 지금 순간의 자리 */
  scenePose(): Pose {
    if (!this.shot) return this.pose(this.shotCam);
    const portrait = this.root.clientWidth < this.root.clientHeight;
    const pn = portrait ? 1.3 : 1;
    const pw = portrait ? 1.5 : 1;
    const t = clamp01(this.st.t);
    const sway = Math.sin(this.time * 0.21);
    const tb = this.beatT();
    const e = this.beat.ev;
    const mid = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b).multiplyScalar(0.5);
    const at = (look: THREE.Vector3, dist: number, az: number, el: number): Pose => {
      const dir = V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      return { pos: look.clone().addScaledVector(dir, dist), look };
    };
    const C = V(0.2, 0, 0);
    switch (this.shot) {
      case 'reveal': {
        // 「죠스」의 숨기기: 어둠 속 가까이(심장 일부) → 불이 켜지며 물러나 전체
        const k = sstep(0, 1, this.st.lit);
        return at(C, (11 + 20 * k) * pn, -0.62 + 0.79 * k + 0.04 * sway, 0.32 - 0.19 * k);
      }
      case 'orbit':
        return at(C, 31 * pn, -0.5 + 0.85 * sstep(0, 1, t) + 0.04 * sway, 0.14);
      case 'doors': {
        // 시선이 지금 열린 문으로: 들어가는 문(채우는 동안) ↔ 나가는 문(뿜는 동안)
        const w = sstep(e.avOpen - 0.06, e.avOpen + 0.1, tb) * (1 - sstep(e.avClose - 0.04, e.avClose + 0.12, tb));
        const look = this.inner(mid(VALVES.tri.c, VALVES.mit.c)).lerp(this.inner(mid(VALVES.pul.c, VALVES.aor.c)), w);
        return at(look, 20 * pn, 0.06 + 0.12 * w + 0.03 * sway, 0.7);
      }
      case 'signal': {
        const pr = this.beat.pr;
        const sig = SA.clone().lerp(AV, sstep(0, 0.09, tb)).lerp(APEX, sstep(pr - 0.01, pr + 0.09, tb));
        return at(this.inner(sig).lerp(C, 0.35), 19 * pn, -0.42 + 0.25 * sstep(0, 0.3, tb), 0.26);
      }
      case 'push':
        return at(this.inner(mid(LA.c, RA.c)).lerp(C, 0.3), (31 - 11 * sstep(0, 1, t)) * pn, 0.1 + 0.04 * sway, 0.24);
      case 'lub':
        return at(this.inner(mid(VALVES.tri.c, VALVES.mit.c)), (23 - 6 * sstep(0, 1, t)) * pn, -0.12, 0.42);
      case 'tilt': {
        const k = sstep(0.05, 0.95, t);
        const lvMid = LV.base.clone().addScaledVector(AXIS, LV.len * 0.5);
        return at(this.inner(lvMid).lerp(this.inner(VALVES.aor.c).add(V(0, 3.5, 0)), k), 26 * pn, 0.3 - 0.1 * k, 0.06 + 0.26 * k);
      }
      case 'pull': {
        const k = sstep(0.1, 1, t);
        return at(this.inner(VALVES.aor.c).lerp(C, k), (16 + 15 * k) * pn, 0.08 + 0.1 * k, 0.42 - 0.28 * k);
      }
      case 'follow': {
        const d = this.dropLook();
        return at(d.multiplyScalar(0.8), 68 * pn, 0.1 + 0.06 * sway, 0.16);
      }
      case 'out':
      case 'back': {
        // 피 한 방울을 따라가며, 심장에서 멀어질수록 물러난다 → 몸 전체의 크기가 드러난다
        const d = this.dropLook();
        const r = d.length();
        return at(d.multiplyScalar(0.72), ((this.shot === 'out' ? 60 : 44) + 1.3 * r) * pw, 0.22 + 0.05 * sway, 0.06);
      }
      case 'foot':
        return at(this.dropLook(), 36 * pw, 0.5 + 0.35 * t, 0.3);
      case 'run':
        return at(C, 31 * pn, 0.17 + 0.18 * Math.sin(this.time * 0.25), 0.15 + 0.03 * Math.sin(this.time * 0.3));
      case 'sway':
      default:
        return at(C, 31 * pn, 0.17 + 0.14 * Math.sin(this.time * 0.15), 0.13 + 0.04 * Math.sin(this.time * 0.11));
    }
  }
  /** 속(innerG) 크기로 줄인 자리 */
  private inner(v: THREE.Vector3) {
    return v.clone().applyMatrix4(this.innerG.matrix);
  }
  /** 피 한 방울 자리를 조금 뒤쪽까지 평균 — 카메라가 덜컹이지 않게 (상태만으로 계산) */
  private dropLook() {
    const span = Math.max(0.2, (this.st.p1 - this.st.p0) * 0.03);
    const p = this.p();
    const acc = V(0, 0, 0);
    for (let i = 0; i < 7; i++) acc.add(this.dropAt(p - (span * i) / 6).pos);
    return acc.multiplyScalar(1 / 7);
  }

  /** 무대가 하나라 다가가 바꾸는 전환이 없다 (다른 작품과 같은 틀) */
  zoomPair(_from: Stage, _to: Stage, _toP = 0): { out: Pose; in: Pose } {
    void _from; void _to; void _toP;
    return { out: this.currentPose(), in: this.currentPose() };
  }

  /** 피날레: 심장 바로 앞 → 돌면서 물러나 온몸이 한 화면에 */
  finPose(t: number): Pose {
    const portrait = this.root.clientWidth < this.root.clientHeight;
    const k = sstep(0.03, 0.75, t);
    const look = V(0.2, 0, 0).lerp(V(0, -38, 0), sstep(0.2, 0.8, t));
    const d0 = portrait ? 40 : 28, d1 = portrait ? 440 : 290;
    const dist = d0 * Math.pow(d1 / d0, k);
    const a = 0.35 - 0.55 * k + 0.05 * Math.sin(t * 3);
    const el = 0.16 - 0.1 * k;
    const dir = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
    return { pos: look.clone().addScaledVector(dir, dist), look };
  }

  flyTo(p: Pose, instant = false, dur = 1800) {
    if (instant) {
      this.camera.position.copy(p.pos);
      this.controls.target.copy(p.look);
      this.camTween = null;
      this.poseFresh = true;
      return;
    }
    this.camTween = { t0: performance.now(), dur, from: this.currentPose(), to: p, live: false };
  }
  /** 장면의 구도를 정한다 (움직이는 구도가 있으면 그것) */
  setShot(shot: Shot | null, cam: CamPreset) {
    this.shot = shot;
    this.shotCam = cam;
    this.shotHold = false;
  }
  /** 장면의 구도로 — 움직이는 구도면 움직이는 목표를 따라가며 */
  flyToScene(instant = false, dur = 1800) {
    if (instant) return this.flyTo(this.scenePose(), true);
    this.camTween = { t0: performance.now(), dur, from: this.currentPose(), to: this.scenePose(), live: true };
  }
  setPoseBetween(a: Pose, b: Pose, k: number) {
    this.poseFresh = true;
    this.poseBetween(a, b, k);
  }
  private poseBetween(a: Pose, b: Pose, k: number) {
    const look = a.look.clone().lerp(b.look, k);
    const oa = a.pos.clone().sub(a.look), ob = b.pos.clone().sub(b.look);
    const la = Math.max(oa.length(), 1e-6), lb = Math.max(ob.length(), 1e-6);
    const dir = oa.multiplyScalar(1 / la).lerp(ob.multiplyScalar(1 / lb), k);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0.3, 1);
    dir.normalize();
    this.controls.target.copy(look);
    this.camera.position.copy(look).addScaledVector(dir, la * Math.pow(lb / la, k));
  }
  currentPose(): Pose {
    return { pos: this.camera.position.clone(), look: this.controls.target.clone() };
  }
  setDocMode(on: boolean) {
    this.controls.enabled = !on;
    this.camTween = null;
  }
  setInsets(left: number, bottom: number) {
    this.insets = { left, bottom };
    this.applyInsets();
  }
  private applyInsets() {
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const top = this.noTop ? 0 : w < 900 ? 96 + this.panelH : 40;
    this.camera.setViewOffset(w, h, -this.insets.left / 2, (this.insets.bottom - top) / 2, w, h);
    this.camera.fov = w < h ? 58 : 42;
    this.camera.updateProjectionMatrix();
  }
  private panelH = 0;
  setPanelInset(px: number) {
    if (Math.abs(px - this.panelH) < 1) return;
    this.panelH = px;
    this.applyInsets();
  }
  setTopInset(on: boolean) {
    this.noTop = !on;
    this.applyInsets();
  }
  private resize() {
    const w = Math.max(2, this.root.clientWidth);
    const h = Math.max(2, this.root.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.applyInsets();
  }

  // =====================================================================
  // 이름표
  // =====================================================================

  private label(key: string, text: string, world: THREE.Vector3 | null, cls = '', opacity = 1) {
    let el = this.labels.get(key);
    if (!world || opacity < 0.05) {
      if (el) el.style.display = 'none';
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.className = `lbl3d ${cls}`;
      this.labelsEl.append(el);
      this.labels.set(key, el);
    }
    if (el.textContent !== text) el.textContent = text;
    const p = world.clone().project(this.camera);
    if (p.z > 1 || p.z < -1) {
      el.style.display = 'none';
      return;
    }
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    const y = ((1 - p.y) / 2) * h;
    if (y < (this.noTop ? 8 : w < 900 ? 132 + this.panelH : 20) || y > h - this.insets.bottom - 8) {
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    el.style.opacity = String(opacity);
    const ew = el.offsetWidth;
    const x = Math.min(w - 6 - ew / 2, Math.max(6 + ew / 2, ((p.x + 1) / 2) * w));
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  private drawLabels() {
    const dist = this.camera.position.distanceTo(V(0, 0, 0));
    const heart = this.st.fin < 0.5 && dist < 55;
    const mid = this.st.fin < 0.5 && dist >= 45 && dist < 160;
    const far = this.st.fin < 0.5 && dist >= 160;
    const tip = (d: typeof LV, k: number) => d.base.clone().addScaledVector(AXIS, d.len * k);
    const I = (v: THREE.Vector3) => v.applyMatrix4(this.innerG.matrix);
    // 방 이름은 속을 볼 때만, 겉모양만 볼 때는 '심장'과 큰 혈관만
    const inner = heart && this.xrayK > 0.5;
    this.label('ra', T.lRA, inner ? I(RA.c.clone().add(V(-2.6, 0.6, 1))) : null, 'lbl-tag');
    this.label('la', T.lLA, inner ? I(LA.c.clone().add(V(2.4, 0.8, 0))) : null, 'lbl-tag');
    this.label('rv', T.lRV, inner ? I(tip(RV, 0.55).add(V(-2.6, -0.4, 1.4))) : null, 'lbl-tag');
    this.label('lv', T.lLV, inner ? I(tip(LV, 0.6).add(V(2.8, 0, 0))) : null, 'lbl-tag');
    const vOn = inner && dist < 32;
    this.label('aor', T.lAorta, inner ? V(1.2, 8.6, -1.6) : null, 'lbl-tag');
    this.label('mit', T.lMitral, vOn ? I(VALVES.mit.c.clone().add(V(1.8, 0.2, 0.6))) : null, 'lbl-tag lbl-small');
    this.label('tri', T.lTricuspid, vOn ? I(VALVES.tri.c.clone().add(V(-1.6, -0.4, 0.8))) : null, 'lbl-tag lbl-small');
    this.label('aorV', T.lAorticV, vOn ? I(VALVES.aor.c.clone().add(V(1.2, 0.9, 0.4))) : null, 'lbl-tag lbl-small');
    this.label('pulV', T.lPulmV, vOn ? I(VALVES.pul.c.clone().add(V(-1.4, 1.0, 0.6))) : null, 'lbl-tag lbl-small');
    this.label('av', T.lAV, inner && this.sigPulse.visible && this.beatT() > 0.07 ? I(AV.clone().add(V(-1.6, -0.8, 0.6))) : null, 'lbl-tag lbl-small');
    this.label('sa', T.lSA, inner && this.sigPulse.visible ? I(SA.clone().add(V(-1.2, 0.9, 0))) : null, 'lbl-tag on lbl-small');
    this.label('lungR', T.lLung, mid ? LUNG_R.clone().add(V(-3, 9, 0)) : null, 'lbl-tag');
    this.label('lungL', T.lLung, mid ? LUNG_L.clone().add(V(3, 9, 0)) : null, 'lbl-tag');
    this.label('heart', T.lHeart, mid || far || (heart && this.xrayK < 0.5) ? V(heart ? 5.5 : 4, heart ? 4.5 : 2, 2) : null, 'lbl-tag on');
    this.label('artery', T.lArtery, far ? V(17, -62, 0) : null, 'lbl-tag');
    this.label('vein', T.lVein, far ? V(-19, -95, 0) : null, 'lbl-tag');
    if (this.st.flow > 0.5) {
      const d = this.dropAt(this.p());
      this.label('drop', T.lDrop, d.pos.clone().add(V(0, Math.max(1.2, dist * 0.03), 0)), 'lbl-tag on');
    } else this.label('drop', '', null);
  }

  // =====================================================================
  // 한 프레임
  // =====================================================================

  private frame() {
    const now = performance.now();
    gsap.updateRoot(now / 1000);
    const dt = this.still ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    // 지난 프레임에 더한 흔들림을 빼 둔다 (다큐 플레이어가 구도를 새로 정했으면 이미 빠져 있음)
    if (!this.poseFresh) this.camera.position.sub(this.shakeOff);
    this.poseFresh = false;
    this.shakeOff.set(0, 0, 0);
    // 장면이 끝난 뒤에도 실제 빠르기로 계속 뛴다 (keep)
    if (this.st.keep > 0.5 && this.st.t >= 1 && !this.still) {
      this.extra += dt;
      this.needSync = true;
    }
    if (this.needSync) {
      this.needSync = false;
      this.sync();
    }
    // 피 알갱이: 박동 시각이 흐른 만큼 — 심방 → 심실 구간은 승모판 흐름, 심실 → 동맥 구간은 대동맥판 흐름의 빠르기로
    const tb = this.beatT();
    let dtb = tb - this.lastBeatT;
    if (dtb < -this.beat.T / 2) dtb += this.beat.T;
    if (dtb < 0 || dtb > 0.2) dtb = 0;
    // 쿵(들어가는 문이 닫힘) · 탁(나가는 문이 닫힘): 그 순간을 지나면 흔들림 + 소리
    if (dtb > 0) {
      const prev = tb - dtb;
      const cross = (x: number) => (prev < x && tb >= x) || (prev < x - this.beat.T && tb >= x - this.beat.T);
      // 느리게 볼 때(실제의 1/5 보다 느림)만 화면이 흔들린다 — 실제 빠르기에서는 1초에 몇 번씩 흔들려 어지럽다
      const slow = dt > 0 && dtb / dt < 0.2;
      if (cross(this.beat.ev.mvClose)) this.thump('lub', slow);
      else if (cross(this.beat.ev.avClose)) this.thump('dub', slow);
    }
    this.lastBeatT = tb;
    const s = this.sample();
    const pos = this.parts.geometry.getAttribute('position') as THREE.BufferAttribute;
    const n = this.partU.length;
    for (let i = 0; i < n; i++) {
      let u = this.partU[i];
      const inflow = u < 0.5;
      const q = inflow ? s.qMV : s.qAV;
      // 흐름 600 mL/s 일 때 구간 절반을 약 0.12초에 (빠르기 비율은 계산값, 크기는 화면용)
      u += dtb * (0.04 + (q / 600) * 4) * (inflow ? 1 : 1.2);
      if (u > 1) u -= 1;
      this.partU[i] = u;
      const c = (this.partSide[i] ? this.paths.left : this.paths.right).getPointAt(u);
      const spread = Math.sin(u * Math.PI) * 0.8 + 0.2;
      pos.setXYZ(i, c.x + this.partOff[i * 3] * spread, c.y + this.partOff[i * 3 + 1] * spread, c.z + this.partOff[i * 3 + 2] * spread);
    }
    pos.needsUpdate = true;

    if (this.camTween) {
      const { t0, dur, from, live } = this.camTween;
      const to = live ? this.scenePose() : this.camTween.to;
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.poseBetween(from, to, e);
      if (k >= 1) this.camTween = null;
    } else if (this.shot && !this.shotHold && this.controls.enabled) {
      const sp = this.scenePose();
      this.camera.position.copy(sp.pos);
      this.controls.target.copy(sp.look);
    } else if (this.controls.enabled && !this.still) {
      // 켄 번스: 멈춘 장면도 아주 천천히 돈다
      this.drift += dt;
      const off = this.camera.position.clone().sub(this.controls.target);
      off.applyAxisAngle(V(0, 1, 0), 0.02 * dt * Math.sin(this.drift * 0.05 + 1.2));
      this.camera.position.copy(this.controls.target).add(off);
    }
    this.controls.update();
    if (this.st.fin > 0.5) {
      const fp = this.finPose(this.st.t);
      this.camera.position.copy(fp.pos);
      this.controls.target.copy(fp.look);
      this.camTween = null;
    }

    // 흔들림: 쿵은 크게, 탁은 작게 — 가까이 볼 때만. 카메라를 옆 · 위로 잠깐 떨게 한다
    const camDist = this.camera.position.distanceTo(this.controls.target);
    const decay = Math.exp(-(this.time - this.shakeT0) * 8);
    // 빛 번쩍: 느리게 볼 때 + 어둠 속(첫 장면 — 박동마다 테두리만 보이게)
    const sk = (this.shakeSlow || this.st.lit < 0.6 ? this.shakeAmp : 0) * decay;
    const shk = (this.shakeSlow ? this.shakeAmp : 0) * decay;
    if (shk > 0.002 && camDist < 90 && !this.still) {
      const tau = this.time - this.shakeT0;
      const right = V(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const up = V(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.shakeOff.addScaledVector(right, Math.sin(tau * 31) * shk * camDist * 0.004).addScaledVector(up, Math.cos(tau * 26) * shk * camDist * 0.006);
      this.camera.position.add(this.shakeOff);
    }
    // 조명: 어둠(lit 0)에서는 박동마다 테두리 빛만 번쩍 → 불이 켜지며 심장이 드러난다
    const lit = clamp01(this.st.lit);
    this.keyLight.intensity = 1.6 * (0.02 + 0.98 * lit) + 0.5 * sk;
    this.rimLight.intensity = 0.9 * (0.3 + 0.7 * lit) + (2.4 - 1.8 * lit) * sk;
    this.ambLight.intensity = 0.7 * (0.05 + 0.95 * lit);
    this.scene.environmentIntensity = 0.55 * (0.03 + 0.97 * lit) + 0.15 * sk;
    // 혈관 · 배경까지 함께 어둡게: 노출을 낮추고, 박동(쿵 · 탁)마다 잠깐 밝아진다
    this.renderer.toneMappingExposure = 0.95 * (0.12 + 0.88 * lit) * (1 + 2.5 * sk * (1 - lit));

    // 속 보기: 장면 값으로 부드럽게 (겉 → 반투명 → 안쪽 방 · 문 · 피 흐름)
    const want = this.modelReady ? this.st.xray : 1;
    this.xrayK += (want - this.xrayK) * (this.still ? 1 : Math.min(1, dt * 2.2));
    const xk = this.xrayK;
    this.model.visible = this.modelReady;
    this.modelMats.forEach((m) => {
      m.opacity = 1 - 0.8 * sstep(0, 1, xk);
      m.depthWrite = xk < 0.05;
    });
    const inside = xk > 0.02;
    this.interior.forEach((o) => (o.visible = inside));
    for (const k of ['lv', 'rv', 'la', 'ra'] as const) {
      (this.ch[k].blood.material as THREE.MeshStandardMaterial).transparent = xk < 0.98;
      (this.ch[k].blood.material as THREE.MeshStandardMaterial).opacity = sstep(0.1, 0.8, xk);
      this.ch[k].wallMat.opacity = 0.3 * sstep(0.3, 1, xk);
    }
    // 카메라 거리에 따라: 가까우면 심장, 멀어지면 몸 · 폐 · 혈관
    // 흐리게/진하게는 '심장에서 카메라까지 거리'로 (발끝을 가까이 볼 때도 몸 · 혈관은 보이게)
    const dist = this.camera.position.length();
    const bodyA = sstep(45, 160, dist);
    const lungA = sstep(42, 80, dist) * (1 - 0.6 * sstep(200, 400, dist));
    this.glassMats.forEach((m) => (m.uniforms.uA.value = bodyA * 0.5));
    this.lungMats.forEach((m) => (m.uniforms.uA.value = lungA * 0.5));
    const netA = sstep(45, 80, dist) * 0.6;
    this.capNets.forEach((l, i) => {
      // 0 · 1 = 폐(심장 가까이에서는 숨김), 2 · 3 = 발끝(늘 보임)
      const a = i < 2 ? netA : 0.75;
      (l.material as THREE.LineBasicMaterial).opacity = a;
      l.visible = a > 0.01;
    });
    const nearA = Math.max(0.2 * sstep(0.25, 0.85, xk), sstep(60, 130, dist));
    this.nearVesselMats.forEach((m) => {
      m.uniforms.uA.value = nearA;
      m.depthWrite = nearA > 0.97;
    });
    // 가슴 CT: 심장 가까이(갈비뼈가 심장을 가림)에서는 숨기고, 물러나면 나타난다. 뼈는 반투명
    const thA = this.thoraxMats.length ? sstep(40, 75, dist) : 0;
    this.thorax.visible = thA > 0.01;
    this.thoraxMats.forEach((m) => {
      m.opacity = m.name === 'bone' ? thA * 0.42 : thA;
      m.depthWrite = m.name !== 'bone' && thA > 0.97;
    });
    [...this.bodyVesselMats, ...this.nearVesselMats].forEach((m) => (m.uniforms.uBandA.value = 1 - 0.85 * thA));
    const vesA = 0.1 + 0.9 * sstep(40, 110, dist);
    this.bodyVesselMats.forEach((m) => {
      m.uniforms.uA.value = vesA;
      m.depthWrite = vesA > 0.97;
    });
    // 혈관 맥박 띠: 피날레에서 크게, 평소에는 박동마다 아주 옅게
    const fin = this.st.fin > 0.5 ? sstep(0.1, 0.4, this.st.t) : 0;
    const beatK = tb / this.beat.T;
    this.vesselMats.forEach((m) => {
      m.uniforms.uTime.value = this.st.fin > 0.5 ? this.time * 0.8 : beatK;
      m.uniforms.uGlow.value = 0.08 + fin * 0.9;
    });
    // 피 한 방울은 멀리서도 보이게 크기를 거리에 맞춘다
    if (this.drop.visible) {
      const dd = this.camera.position.distanceTo(this.drop.position);
      this.drop.scale.setScalar(Math.max(2.4, dd * 0.05));
      this.dropCore.scale.setScalar(Math.max(0.8, dd * 0.007));
    }
    this.parts.visible = dist < 140 && xk > 0.4;
    this.sigPulse.visible = this.sigPulse.visible && xk > 0.4;
    this.bloom.strength = (this.st.fin > 0.5 ? 0.55 : 0.35) + 0.25 * sk;
    this.camera.updateMatrixWorld();
    this.drawLabels();
    this.composer.render();
  }

  private shakeSlow = false;
  private thump(kind: 'lub' | 'dub', slow: boolean) {
    this.shakeT0 = this.time;
    this.shakeSlow = slow;
    this.shakeAmp = kind === 'lub' ? 1 : 0.6;
    this.onThump?.(kind);
  }

  info() {
    return { ...this.st, p: this.p(), beatT: this.beatT(), phase: this.phase(), hud: this.hud(), sample: this.sample() };
  }
}
