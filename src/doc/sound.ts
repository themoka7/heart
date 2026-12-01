/**
 * 다큐멘터리 모드의 소리 (docs/directing.md 3절) — Web Audio
 *  - 배경음(bgm.mp3, ffmpeg 로 합성한 60초 반복): 해설이 나오는 동안 낮추고(더킹), 문장 사이 숨에서만 올라온다
 *  - J컷: 장면이 바뀌기 0.3초 전에 '쉬익'(whoosh)이 먼저 들어온다
 *  - 침묵 비트: 원고의 silence 큐 앞 0.9초 동안 음악을 끊고, 그 문장이 시작될 때 종소리(bong) 하나 — 영상 전체에 한 번만
 *  - 쿵 · 탁: 화면에서 문이 닫히는 순간 낮은 북소리(Web Audio 로 합성). 해설 중에는 작게
 *  - 숨 고르기(hush 큐): 그 앞 0.9초 동안 배경음만 낮춘다 — 종소리 없이 '쿵'이 들어올 자리
 * 실패해도(오디오 컨텍스트가 없거나 파일을 못 받음) 해설·자막은 그대로 간다.
 */
import type { ResolvedScene } from './types';

const BASE = '/audio/';
const LEVEL = { breath: 0.42, speaking: 0.13, silent: 0 };

export class DocSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private buf: Record<string, AudioBuffer> = {};
  private bgmSrc: AudioBufferSourceNode | null = null;
  private loading: Promise<void> | null = null;
  private target = -1;
  private fired = new Set<string>();
  private muted = false;
  private speaking = false;

  /** 사용자 클릭 안에서 부른다 (자동 재생 정책) */
  start() {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx ??= new AC();
      void this.ctx.resume();
      if (!this.master) {
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(this.ctx.destination);
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0;
        this.bgmGain.connect(this.master);
      }
      this.loading ??= Promise.all(['bgm', 'whoosh', 'bong'].map((n) =>
        fetch(`${BASE}${n}.mp3`).then((r) => r.arrayBuffer()).then((a) => this.ctx!.decodeAudioData(a)).then((b) => void (this.buf[n] = b)),
      )).then(() => this.startBgm()).catch(() => {});
      void this.loading.then(() => this.startBgm());
    } catch {
      /* 소리 없이 진행 */
    }
  }

  private startBgm() {
    if (!this.ctx || !this.buf.bgm || this.bgmSrc) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.buf.bgm;
    s.loop = true;
    s.connect(this.bgmGain!);
    s.start();
    this.bgmSrc = s;
  }

  private play(name: 'whoosh' | 'bong', gain: number) {
    if (!this.ctx || !this.buf[name] || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.buffer = this.buf[name];
    s.connect(g).connect(this.master!);
    s.start();
  }

  private setLevel(v: number, tc = 0.25) {
    if (!this.ctx || !this.bgmGain || Math.abs(v - this.target) < 1e-3) return;
    this.target = v;
    this.bgmGain.gain.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  /** 심장 소리: 쿵(낮고 길게) · 탁(조금 높고 짧게) — 사인파가 아래로 미끄러지며 사라지는 북소리 + 아주 짧은 잡음 */
  thump(kind: 'lub' | 'dub') {
    const ctx = this.ctx;
    if (!ctx || !this.master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const lub = kind === 'lub';
    const peak = (lub ? 0.95 : 0.6) * (this.speaking ? 0.55 : 1);
    const len = lub ? 0.22 : 0.14;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(lub ? 62 : 82, now);
    o.frequency.exponentialRampToValueAtTime(lub ? 38 : 52, now + len);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + len + 0.12);
    o.connect(g).connect(this.master);
    o.start(now);
    o.stop(now + len + 0.15);
    // 판막이 닫히는 '딱' 느낌: 낮은 대역 잡음 아주 짧게
    const n = Math.floor(ctx.sampleRate * 0.04);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const ns = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const ng = ctx.createGain();
    ns.buffer = b;
    f.type = 'lowpass';
    f.frequency.value = lub ? 260 : 420;
    ng.gain.value = peak * 0.5;
    ns.connect(f).connect(ng).connect(this.master);
    ns.start(now);
  }

  /** 장면이 바뀌면 한 번씩 나는 소리를 다시 쓸 수 있게 */
  sceneStart(key: string) {
    for (const k of [...this.fired]) if (k.startsWith(`${key}:`)) this.fired.delete(k);
  }

  /** 매 프레임: 장면 시간 t 로 배경음 크기와 효과음을 정한다 */
  update(t: number, sc: ResolvedScene, playing: boolean, hasNext: boolean) {
    if (!this.ctx) return;
    if (!playing) return this.setLevel(0, 0.15);
    const { marks, duration } = sc;
    const GAP = 0.35;
    let speaking = false;
    for (let i = 0; i < marks.length; i++) {
      const end = (marks[i + 1] ?? duration - 0.8) - GAP;
      if (t >= marks[i] - 0.1 && t < end) { speaking = true; break; }
    }
    this.speaking = speaking;
    // 숨 고르기: 배경음만 잠깐 낮춘다
    for (const h of sc.hushes ?? []) if (t >= h - 0.9 && t < h + 0.4) return this.setLevel(0.02, 0.1);
    // 침묵 비트: 그 문장 직전 0.9초는 음악을 끊고, 문장이 시작될 때 종소리
    for (const s of sc.silences ?? []) {
      if (t >= s - 0.9 && t < s) return this.setLevel(LEVEL.silent, 0.08);
      const k = `${sc.key}:bong:${s}`;
      if (t >= s && t < s + 0.5 && !this.fired.has(k)) {
        this.fired.add(k);
        this.play('bong', 1.8);
      }
      if (t >= s && t < s + 2.2) return this.setLevel(LEVEL.speaking * 0.6, 0.6);
    }
    // J컷: 다음 장면의 소리가 화면 전환보다 먼저
    const jk = `${sc.key}:whoosh`;
    if (hasNext && t >= duration - 0.3 && !this.fired.has(jk)) {
      this.fired.add(jk);
      this.play('whoosh', 2.2);
    }
    this.setLevel(speaking ? LEVEL.speaking : LEVEL.breath, speaking ? 0.12 : 0.5);
  }

  /** 끝 화면: 배경음을 천천히 낮춘다 */
  fadeOut() {
    this.setLevel(LEVEL.breath * 0.5, 2);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  stop() {
    this.setLevel(0, 0.2);
    const ctx = this.ctx;
    setTimeout(() => {
      try { this.bgmSrc?.stop(); } catch { /* 무시 */ }
      this.bgmSrc = null;
      void ctx?.suspend();
    }, 600);
    this.target = -1;
    this.fired.clear();
  }
}
