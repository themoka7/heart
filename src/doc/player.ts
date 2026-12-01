import { chapterOf } from '../data';
import { stateOf } from '../data/state';
import type { Topic, Scene as DataScene } from '../data/types';
import type { Pose, HeartView, ViewState } from '../view/HeartView';
import { AudioClock, pickVoice, SpeechClock, VirtualClock, voicesReady, type Clock } from './clock';
import { EN, LANG, NARRATION_BASE, T } from '../i18n';
import { estimateSec, LEAD_IN, sceneKey, sceneScript, TAIL } from './script';
import { centerSeries, seriesRowHtml } from '../ui/series';
import { DocSound } from './sound';
import type { At, CameraTarget, NarrationManifest, ResolvedScene, Sentence } from './types';

const JUMP = 1.4;
/** 무대가 바뀔 때 앞 무대에서 다가가는 시간 (초) */
const DIVE = 1.5;

/**
 * 다큐멘터리 모드 (ai-neural · build 의 doc/player.ts 와 같은 구조).
 * 기준 시계는 하나(음성 파일 → 브라우저 TTS → 가상 시계)이고,
 * 매 프레임 그 시계의 t 하나로 자막·카메라·화면 상태(속도·날개 기울기·무대·색…)·HUD 숫자를 계산한다.
 * 장면이 시작되면 앞 장면의 상태에서 이 장면으로 건너오고(약 1.4초),
 * 낭독하는 동안 파도가 왼쪽(사건)부터 오른쪽(일주일)까지 그려진다(ramp).
 */

export interface DocStep {
  obj: Topic;
  i: number;
  scene: DataScene;
}

export interface DocHost {
  view: HeartView;
  /** 위쪽 큰 숫자 · 보조 줄 (일반 모드 HUD 와 같은 글) */
  hud: () => [string, string];
  steps: DocStep[];
  /** 종료 시 일반 모드로 — 마지막으로 보던 장면 순번 */
  onExit: (stepIndex: number) => void;
  /** 장면이 바뀔 때 (통계·주소 갱신 등) */
  onScene?: (stepIndex: number) => void;
  /** 끝 화면의 '드론 쇼 그리기' — 일반 모드로 나간 뒤 쇼 장면으로 */
  onTry?: () => void;

}

const RATES = [0.8, 1, 1.25];
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 무시 */ } },
};
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** 0.1초 무음 WAV — iOS 에서 사용자 동작 안에 오디오 요소를 깨워 두는 용도 */
function silentWavUrl(): string {
  const n = 800;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

export class DocPlayer {
  private idx = -1;
  private scene: ResolvedScene | null = null;
  private clock: Clock | null = null;
  private audio = new Audio();
  private sound = new DocSound();
  private manifest: NarrationManifest | null = null;
  private manifestLoaded: Promise<void> | null = null;
  private raf = 0;
  private lastT = -1;
  private rateIdx = Math.max(0, RATES.indexOf(Number(store.get('heart.docRate')) || 1));
  private subsOn = store.get('heart.docSubs') !== 'off';
  private muted = false;
  private voice: SpeechSynthesisVoice | null = null;
  private voiceAnnounced = false;
  private wantPlay = false;
  /** 장면 시작 때의 카메라 (첫 카메라 큐의 출발점) */
  private startPose: Pose | null = null;
  /** 장면 시작 때의 화면 상태 (건너오기의 출발점) */
  private from: ViewState | null = null;
  private poses: Record<string, Pose> | null = null;
  /** 무대가 바뀌는 장면: 처음 dive 초 동안 앞 무대에서 다가가 화면을 채운 뒤 새 무대로 (끊기지 않게) */
  private dive = 0;
  private diveFrom: Pose | null = null;
  private diveOut: Pose | null = null;
  private el!: { root: HTMLElement; title: HTMLElement; dist: HTMLElement; distSub: HTMLElement; sub: HTMLElement; bar: HTMLElement; progress: HTMLElement; play: HTMLButtonElement; rate: HTMLButtonElement; cc: HTMLButtonElement; mute: HTMLButtonElement; toast: HTMLElement; end: HTMLElement };

  constructor(
    private host: DocHost,
    private app: HTMLElement,
  ) {
    this.audio.preload = 'auto';
    this.audio.setAttribute('playsinline', '');
    this.buildUi();
    if (new URLSearchParams(location.search).has('test')) {
      const w = window as unknown as Record<string, unknown>;
      w.__docAudio = this.audio;
      w.__docState = () => ({ idx: this.idx, t: this.clock?.time(), key: this.scene?.key, paused: this.clock?.paused });
    }
  }

  /** 쿵 · 탁 (화면에서 문이 닫히는 순간) */
  thump(kind: 'lub' | 'dub') {
    if (this.active && this.clock && !this.clock.paused) this.sound.thump(kind);
  }

  get active() {
    return this.idx >= 0;
  }

  /** 음성 매니페스트를 미리 받아 둔다 (없으면 빈 매니페스트 — 브라우저 음성·자막으로 진행) */
  prefetch() {
    this.manifestLoaded ??= fetch(`${NARRATION_BASE}manifest.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((m: NarrationManifest) => void (this.manifest = m))
      .catch(() => void (this.manifest = {}));
  }

  /** 사용자 클릭 핸들러 안에서 호출해야 한다 (모바일 자동재생 정책) */
  async start(stepIndex: number) {
    this.idx = stepIndex;
    this.app.classList.add('doc-mode');
    this.el.root.hidden = false;
    this.host.view.setDocMode(true);
    this.sound.start();
    this.sound.setMuted(this.muted);
    // iOS: 사용자 동작 안에서 오디오 요소·브라우저 음성을 한 번 깨워 둔다
    this.audio.src = silentWavUrl();
    this.audio.play().catch(() => {});
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
    this.prefetch();
    await Promise.all([this.manifestLoaded, voicesReady()]);
    this.voice = pickVoice(LANG);
    this.voiceAnnounced = false;
    await this.load(stepIndex, true);
  }

  exit() {
    if (!this.active) return;
    const i = this.idx;
    this.stopLoop();
    this.sound.stop();
    this.clock?.dispose();
    this.clock = null;
    this.audio.removeAttribute('src');
    this.audio.load();
    this.idx = -1;
    this.scene = null;
    this.app.classList.remove('doc-mode');
    this.el.root.hidden = true;
    this.el.end.hidden = true;
    this.host.view.setDocMode(false);
    this.host.onExit(i);
  }

  // ===================================================================
  // 장면 불러오기
  // ===================================================================

  private async load(n: number, autoplay: boolean) {
    const step = this.host.steps[n];
    this.idx = n;
    this.el.end.hidden = true;
    this.clock?.dispose();
    this.stopLoop();
    const key = sceneKey(step.obj, step.i);
    const audio = this.manifest?.[key] ?? null;
    this.scene = this.resolve(step, audio);
    this.sound.sceneStart(key);

    // 3D: 카메라·상태는 그대로 둔 채 출발점을 기억
    const view = this.host.view;
    view.stop();
    this.startPose = view.currentPose();
    this.from = view.get();
    view.setShot(step.scene.shot ?? null, step.scene.cam);
    const moves = step.scene.moves ?? [];
    this.poses = { scene: view.pose(step.scene.cam), wide: view.pose('wide'), to: view.pose(moves[0]?.to ?? step.scene.cam) };
    moves.forEach((m, j) => (this.poses![`m${j}`] = view.pose(m.to)));
    this.dive = 0;
    if (this.from.stage !== step.scene.stage) {
      const z = view.zoomPair(this.from.stage, step.scene.stage, step.scene.p0);
      this.dive = DIVE;
      this.diveFrom = this.startPose;
      this.diveOut = z.out;
      this.startPose = z.in;
    }

    const z = chapterOf(step.obj);
    const parts = [step.obj.name !== z.title ? esc(step.obj.name) : '', step.obj.scenes.length > 1 ? `${step.i + 1}/${step.obj.scenes.length}` : '', esc(step.scene.title)].filter(Boolean);
    this.el.title.innerHTML = `<b style="color:${z.color}">${esc(z.title)}</b> · ${parts.join(' · ')}`;
    this.lastT = -1;
    this.host.onScene?.(n);

    // 시계: 음성 파일 → 브라우저 TTS → 가상 시계(자막만)
    if (audio) {
      this.clock = this.makeAudioClock(audio.src, this.scene.duration);
    } else if (this.voice) {
      const sc = this.scene;
      const clock = new SpeechClock(sc.sentences.map((x) => x.say ?? x.text), sc.marks, sc.duration, this.voice);
      clock.setVolume(this.muted ? 0 : this.audio.volume);
      clock.onFail = () => {
        if (this.clock === clock) this.fallbackToVirtual(T.speechFail);
      };
      this.clock = clock;
      if (!this.voiceAnnounced) {
        this.voiceAnnounced = true;
        this.toast(T.deviceVoice(this.voice.name));
      }
    } else {
      this.clock = new VirtualClock(this.scene.duration);
      this.toast(T.noVoice);
    }
    this.clock.setRate(RATES[this.rateIdx]);
    this.clock.onEnded = () => this.next(true);
    this.apply(0, true);
    this.startLoop();
    if (autoplay) await this.play();
    else this.syncPlayButton();
    this.preloadNext();
  }

  private makeAudioClock(src: string, duration: number): Clock {
    const a = this.audio;
    a.src = src;
    a.currentTime = 0;
    a.muted = this.muted;
    const clock = new AudioClock(a, duration);
    a.onerror = () => {
      if (this.clock === clock) this.fallbackToVirtual();
    };
    return clock;
  }

  /** 음성 실패: 멈추지 않고 같은 시점부터 자막(가상 시계)으로 계속 */
  private fallbackToVirtual(message = T.voiceFail) {
    const old = this.clock;
    if (!old || old instanceof VirtualClock) return;
    const t = old.time();
    old.dispose();
    const v = new VirtualClock(this.scene!.duration);
    v.setRate(RATES[this.rateIdx]);
    v.onEnded = () => this.next(true);
    v.seek(t);
    this.clock = v;
    this.toast(message);
    if (this.wantPlay) void v.play().then(() => this.syncPlayButton());
    else this.syncPlayButton();
  }

  private preloadNext() {
    const nx = this.host.steps[this.idx + 1];
    const src = nx && this.manifest?.[sceneKey(nx.obj, nx.i)]?.src;
    if (src) fetch(src).catch(() => {});
  }

  /** 원고·큐·음성 정보를 시간표로 */
  private resolve(step: DocStep, audio: ResolvedScene['audio']): ResolvedScene {
    const key = sceneKey(step.obj, step.i);
    const doc = sceneScript(step.obj, step.i);
    const sentences: Sentence[] = doc.sentences;
    let marks: number[];
    let duration: number;
    if (audio && audio.marks.length !== sentences.length) console.warn(`[doc] ${key}: 음성 문장 수(${audio.marks.length})와 원고 문장 수(${sentences.length})가 다름 — 음성을 다시 생성할 것`);
    if (audio && audio.marks.length === sentences.length) {
      marks = audio.marks;
      duration = audio.duration;
    } else {
      marks = [];
      let t = LEAD_IN;
      for (const s of sentences) {
        t += s.pause ?? 0;
        marks.push(t);
        t += estimateSec(s.text);
      }
      duration = audio?.duration ?? t + TAIL;
    }
    const sentEnd = (s: number) => marks[s + 1] ?? duration - TAIL / 2;
    const at = (a: At) => (typeof a === 'number' ? a : (marks[a.s] ?? 0) + (a.f ?? 0) * (sentEnd(a.s) - (marks[a.s] ?? 0)));

    const cameras: ResolvedScene['cameras'] = [];
    let ramp: ResolvedScene['ramp'] | null = null;
    const silences: number[] = [];
    const hushes: number[] = [];
    for (const c of doc.cues) {
      const t = at(c.at);
      if ('camera' in c) cameras.push({ at: t, dur: c.dur ?? 2, target: c.camera });
      else if ('silence' in c) silences.push(t);
      else if ('hush' in c) hushes.push(t);
      else ramp = { at: t, dur: c.dur ?? 3 };
    }
    cameras.sort((a, b) => a.at - b.at);
    if (!cameras.length || cameras[0].at > 0.05) cameras.unshift({ at: 0, dur: 2.6, target: 'scene' });
    // 기본: 앞 장면 상태에서 건너온 뒤(JUMP), 소개 문장이 끝나면 끝까지 흐른다
    if (!ramp) {
      const a = Math.max(JUMP + 0.4, step.i === 0 ? (marks[1] ?? JUMP) : JUMP + 0.4);
      ramp = { at: a, dur: Math.max(1, duration - TAIL - a) };
    }
    // 장면 도중의 카메라 이동(moves): 원고에 카메라 큐가 없으면, 공정 진행(ramp)의 같은 비율 지점에서 — 일반 모드와 같은 순간
    if (!cameras.some((c) => c.target !== 'scene')) {
      const span = ramp.dur * 0.85;
      (step.scene.moves ?? []).forEach((m, j) => cameras.push({ at: ramp!.at + m.at * span, dur: Math.max(1, m.dur * span), target: `m${j}` }));
      cameras.sort((a, b) => a.at - b.at);
    }
    return { key, sentences, marks, duration, audio, cameras, ramp, silences, hushes };
  }

  // ===================================================================
  // 매 프레임: t 하나로 화면 상태를 계산
  // ===================================================================

  private startLoop() {
    const tick = () => {
      if (this.clock) this.apply(this.clock.time());
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }
  private stopLoop() {
    cancelAnimationFrame(this.raf);
  }

  private apply(t: number, force = false) {
    const sc = this.scene;
    const view = this.host.view;
    if (!sc || !this.poses || (!force && Math.abs(t - this.lastT) < 1e-4)) return;
    this.lastT = t;
    const step = this.host.steps[this.idx];

    // 화면 상태: 앞 장면 상태 → 장면 시작 상태(JUMP 동안) → 장면 동안 흐르는 값(ramp)
    const A = stateOf(step.scene, false);
    const from = this.from ?? A;
    // 무대가 바뀌는 장면: 앞 무대에서 다가가는 동안(dive)은 앞 무대 그대로, 그 뒤부터 이 장면의 시간 tt
    if (this.dive > 0 && t < this.dive) {
      view.set(from);
      if (this.diveFrom && this.diveOut) view.setPoseBetween(this.diveFrom, this.diveOut, ease(t / this.dive));
    }
    const diving = this.dive > 0 && t < this.dive;
    const tt = Math.max(0, t - this.dive);
    const k = ease(tt / JUMP);
    const r = clamp01((tt - sc.ramp.at) / sc.ramp.dur);
    // 공정 진행: 소개 문장이 끝나면(ramp) 낭독 길이에 맞춰 흐른다 — 낭독의 85% 지점에서 끝까지 가고, 남은 동안 다 된 모습을 보여 준다
    const simT = clamp01(r / 0.85);
    // 같은 무대면 앞 장면이 끝난 모습에서 이 장면의 처음 모습으로 건너온다 (JUMP 동안). 무대가 바뀌면 바로
    void k;
    if (diving) { /* 앞 무대 그대로 */ }
    // (이 작품은 장면 사이에 축을 이어 붙이지 않는다 — 박동 시간을 되감으면 심장이 수십 번 빠르게 뛰어 보인다)
    // 실제 빠르기 장면(keep)은 처음부터 실제 빠르기로 뛴다 — 어둠 속 첫 문장 동안에도 박동(쿵 · 탁)이 들리게
    // 어둠에서 시작하는 장면(dark)은 소개가 끝나면(ramp) 5초 동안 불이 켜진다
    else {
      const t = step.scene.keep ? tt * step.scene.rate : simT;
      const lit = step.scene.dark ? ease(clamp01((tt - sc.ramp.at) / 5)) : 1;
      view.set({ ...A, t, lit });
    }

    // 위쪽 HUD
    const [big, small] = this.host.hud();
    this.el.dist.textContent = big;
    this.el.distSub.textContent = small;

    // 카메라: 마지막으로 시작된 큐의 목표로, 직전 목표(또는 장면 시작 구도)에서 보간
    let ci = -1;
    sc.cameras.forEach((c, j) => {
      if (c.at <= tt) ci = j;
    });
    if (!diving && ci >= 0 && this.startPose) {
      // 'scene' = 장면의 구도 — 움직이는 구도면 지금 순간의 자리
      const poseOf = (tg: CameraTarget) => (tg === 'scene' ? view.scenePose() : this.poses![tg]);
      const from = ci === 0 ? this.startPose : poseOf(sc.cameras[ci - 1].target);
      const to = poseOf(sc.cameras[ci].target);
      view.setPoseBetween(from, to, ease(clamp01((tt - sc.cameras[ci].at) / sc.cameras[ci].dur)));
    }

    // 자막
    let si = 0;
    sc.marks.forEach((m, j) => {
      if (m <= t + 0.05) si = j;
    });
    const subKey = `${sc.key}:${si}`;
    if (this.el.sub.dataset.key !== subKey) {
      this.el.sub.dataset.key = subKey;
      const prev = si > 0 ? `<div class="doc-sub-prev">${esc(sc.sentences[si - 1].text)}</div>` : '';
      this.el.sub.innerHTML = `${prev}<div class="doc-sub-cur">${esc(sc.sentences[si].text)}</div>`;
    }
    this.el.progress.style.width = `${(clamp01(t / sc.duration) * 100).toFixed(2)}%`;
    this.sound.update(t, sc, !!this.clock && !this.clock.paused, this.idx < this.host.steps.length - 1);
  }

  // ===================================================================
  // 조작
  // ===================================================================

  async play() {
    if (!this.clock) return;
    this.wantPlay = true;
    try {
      await this.clock.play();
    } catch (err) {
      if ((err as DOMException)?.name === 'NotAllowedError') {
        this.wantPlay = false;
        this.toast(T.autoplayBlocked);
      } else if ((err as DOMException)?.name !== 'AbortError') {
        this.fallbackToVirtual();
      }
    }
    this.syncPlayButton();
  }
  pause() {
    this.wantPlay = false;
    this.clock?.pause();
    this.syncPlayButton();
  }
  toggle() {
    if (!this.clock) return;
    if (this.clock.paused) void this.play();
    else this.pause();
  }
  next(auto = false) {
    if (!this.active) return;
    if (this.idx >= this.host.steps.length - 1) {
      if (auto) this.showEnd();
      return;
    }
    const wasPlaying = auto || !this.clock?.paused;
    void this.load(this.idx + 1, wasPlaying);
  }
  prev() {
    if (!this.active) return;
    const wasPlaying = !this.clock?.paused;
    // 장면 앞부분이 지났으면 그 장면 처음으로, 아니면 이전 장면으로
    if ((this.clock?.time() ?? 0) > 3 || this.idx === 0) void this.load(this.idx, wasPlaying);
    else void this.load(this.idx - 1, wasPlaying);
  }
  restart() {
    void this.load(0, true);
  }

  private syncPlayButton() {
    const paused = this.clock?.paused ?? true;
    this.el.play.textContent = paused ? '▶' : '❚❚';
    this.el.play.setAttribute('aria-label', paused ? T.play : T.pause);
  }

  // ===================================================================
  // 화면
  // ===================================================================

  private buildUi() {
    const root = document.createElement('div');
    root.className = 'doc';
    root.hidden = true;
    root.innerHTML = `
      <div class="doc-top">
        <div class="doc-head">
          <div class="doc-dist"></div>
          <div class="doc-dist-sub"></div>
          <div class="doc-title"></div>
        </div>
        <button class="icon-btn doc-exit" type="button" aria-label="${T.docExit}">✕</button>
      </div>
      <div class="doc-toast" hidden></div>
      <div class="doc-sub" aria-live="polite"></div>
      <div class="doc-bar">
        <div class="doc-progress"><i></i></div>
        <button class="icon-btn" data-act="restart" type="button" aria-label="${T.restart}">⟲</button>
        <button class="icon-btn" data-act="prev" type="button" aria-label="${T.prev}">‹</button>
        <button class="icon-btn play" data-act="play" type="button" aria-label="${T.play}">▶</button>
        <button class="icon-btn" data-act="next" type="button" aria-label="${T.next}">›</button>
        <button class="icon-btn doc-txt" data-act="rate" type="button" aria-label="${T.rate}"></button>
        <button class="icon-btn doc-txt" data-act="cc" type="button" aria-label="${T.subsToggle}">${T.subs}</button>
        <button class="icon-btn" data-act="mute" type="button" aria-label="${T.mute}">🔊</button>
      </div>
      <div class="doc-end" hidden></div>`;
    this.app.append(root);
    const q = <T extends HTMLElement>(sel: string) => root.querySelector(sel) as T;
    this.el = {
      root,
      title: q('.doc-title'),
      dist: q('.doc-dist'),
      distSub: q('.doc-dist-sub'),
      sub: q('.doc-sub'),
      bar: q('.doc-bar'),
      progress: q('.doc-progress i'),
      play: q('[data-act="play"]'),
      rate: q('[data-act="rate"]'),
      cc: q('[data-act="cc"]'),
      mute: q('[data-act="mute"]'),
      toast: q('.doc-toast'),
      end: q('.doc-end'),
    };
    q('.doc-exit').addEventListener('click', () => this.exit());
    this.el.bar.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
      if (act === 'play') this.toggle();
      else if (act === 'next') this.next();
      else if (act === 'prev') this.prev();
      else if (act === 'restart') this.restart();
      else if (act === 'rate') {
        this.rateIdx = (this.rateIdx + 1) % RATES.length;
        store.set('heart.docRate', String(RATES[this.rateIdx]));
        this.clock?.setRate(RATES[this.rateIdx]);
        this.renderToggles();
      } else if (act === 'cc') {
        this.subsOn = !this.subsOn;
        store.set('heart.docSubs', this.subsOn ? 'on' : 'off');
        this.renderToggles();
      } else if (act === 'mute') {
        this.muted = !this.muted;
        this.audio.muted = this.muted;
        this.sound.setMuted(this.muted);
        this.clock?.setVolume?.(this.muted ? 0 : 1);
        this.renderToggles();
      }
    });
    this.renderToggles();
  }

  private renderToggles() {
    this.el.rate.textContent = `${RATES[this.rateIdx]}×`;
    this.el.cc.setAttribute('aria-pressed', String(this.subsOn));
    this.el.sub.hidden = !this.subsOn;
    this.el.mute.textContent = this.muted ? '🔇' : '🔊';
    this.el.mute.setAttribute('aria-pressed', String(this.muted));
  }

  private toastTimer = 0;
  private toast(msg: string) {
    clearTimeout(this.toastTimer);
    this.el.toast.textContent = msg;
    this.el.toast.hidden = false;
    this.toastTimer = window.setTimeout(() => (this.el.toast.hidden = true), 4500);
  }

  private showEnd() {
    const end = this.el.end;
    this.sound.fadeOut();
    end.innerHTML = `<div><h2>${T.appName}</h2><p>${T.endText}</p>
      ${this.host.onTry ? `<p class="end-try-q">${T.endTryQ}</p><div class="end-try"><button type="button" data-try="1">${T.endTry}</button></div>` : ''}
      <div class="tc-actions"><button class="primary" type="button" data-end="restart">${T.restartAll}</button><button type="button" data-end="exit">${T.backNormal}</button></div>
      ${EN ? '' : `<p class="series-more">${T.seriesMore}</p>${seriesRowHtml('heart', { small: true })}`}</div>`;
    end.hidden = false;
    requestAnimationFrame(() => centerSeries(end));
    end.querySelector('[data-end="restart"]')!.addEventListener('click', () => this.restart());
    end.querySelector('[data-end="exit"]')!.addEventListener('click', () => this.exit());
    end.querySelectorAll<HTMLElement>('[data-try]').forEach((b) =>
      b.addEventListener('click', () => {
        this.exit();
        this.host.onTry?.();
      }),
    );
    this.syncPlayButton();
  }

  /** 키보드 (main 이 다큐 모드일 때 넘겨줌) */
  key(e: KeyboardEvent) {
    if (e.key === ' ') {
      e.preventDefault();
      this.toggle();
    } else if (e.key === 'ArrowRight') this.next();
    else if (e.key === 'ArrowLeft') this.prev();
    else if (e.key === 'Escape') this.exit();
  }
}
