/**
 * 다큐 모드의 단일 기준 시계.
 * - AudioClock: <audio> 의 실제 재생 위치(currentTime)가 곧 시간. 배속·일시정지가 그대로 반영된다.
 * - VirtualClock: 음성 파일이 없거나 실패했을 때. performance.now() 로 같은 인터페이스를 흉내 낸다.
 * 지도·자막은 이 시계의 time() 만 읽는다. 별도 타이머를 돌리지 않는다.
 */
export interface Clock {
  time(): number;
  readonly duration: number;
  play(): Promise<void>;
  pause(): void;
  readonly paused: boolean;
  setRate(r: number): void;
  /** 끝까지 재생되면 호출 */
  onEnded: () => void;
  /** 음량 (오디오 파일은 요소 음량으로 직접 조절하므로 선택) */
  setVolume?(v: number): void;
  dispose(): void;
}

export class AudioClock implements Clock {
  onEnded = () => {};
  private ended = () => this.onEnded();

  constructor(
    private audio: HTMLAudioElement,
    readonly duration: number,
  ) {
    audio.addEventListener('ended', this.ended);
  }

  time() {
    return this.audio.currentTime;
  }
  get paused() {
    return this.audio.paused;
  }
  play() {
    return this.audio.play();
  }
  pause() {
    this.audio.pause();
  }
  setRate(r: number) {
    this.audio.playbackRate = r;
    // 배속에서도 음 높이 유지 (대부분의 브라우저 기본값이지만 명시)
    (this.audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
  }
  dispose() {
    this.audio.removeEventListener('ended', this.ended);
    this.audio.pause();
  }
}

export class VirtualClock implements Clock {
  onEnded = () => {};
  private base = 0; // 마지막으로 멈춘 시점의 시간
  private startedAt = 0; // 재생 시작한 performance.now()
  private rate = 1;
  private running = false;
  private endTimer = 0;

  constructor(readonly duration: number) {}

  time() {
    if (!this.running) return this.base;
    return Math.min(this.duration, this.base + ((performance.now() - this.startedAt) / 1000) * this.rate);
  }
  get paused() {
    return !this.running;
  }
  /** 특정 시점부터 (음성 실패로 넘어올 때 같은 위치에서 이어 가기) */
  seek(t: number) {
    this.base = Math.min(this.duration, Math.max(0, t));
    this.startedAt = performance.now();
    if (this.running) this.armEnd();
  }
  play() {
    if (!this.running) {
      this.startedAt = performance.now();
      this.running = true;
      this.armEnd();
    }
    return Promise.resolve();
  }
  pause() {
    if (!this.running) return;
    this.base = this.time();
    this.running = false;
    clearTimeout(this.endTimer);
  }
  setRate(r: number) {
    const t = this.time();
    this.base = t;
    this.startedAt = performance.now();
    this.rate = r;
    if (this.running) this.armEnd();
  }
  /** 끝 알림만 타이머로 — 화면 상태는 여전히 time() 으로 계산 */
  private armEnd() {
    clearTimeout(this.endTimer);
    const left = ((this.duration - this.time()) / this.rate) * 1000;
    this.endTimer = window.setTimeout(() => {
      this.base = this.duration;
      this.running = false;
      this.onEnded();
    }, Math.max(0, left));
  }
  dispose() {
    clearTimeout(this.endTimer);
    this.running = false;
  }
}

/**
 * 브라우저 내장 TTS(Web Speech API) 시계.
 * speechSynthesis 는 재생 위치를 알려주지 않으므로, 문장 하나를 발화 하나로 읽고
 * 실제 시작(onstart)·끝(onend) 이벤트로 시간을 움직인다.
 *  - 문장 진행 중: 그 문장의 시작 시각 + 경과 시간 (단, 그 문장의 끝은 넘지 않음 — 길어지면 지도가 기다림)
 *  - 문장이 끝나면: 다음 문장 시작 시각으로 (일찍 끝나면 앞당겨짐)
 * 일시정지는 브라우저마다 pause() 가 불안정해서, 멈추면 그 문장 처음으로 돌아가 다시 읽는다.
 */
export class SpeechClock implements Clock {
  onEnded = () => {};
  /** 음성이 시작되지 않거나 오류일 때 (호출한 쪽이 다른 시계로 바꿈) */
  onFail = (_reason: string) => {};
  private si = 0;
  private sentStart = 0; // 현재 문장이 실제로 시작된 performance.now()
  private started = false; // 현재 문장 onstart 받았는지
  private running = false;
  private rate = 1;
  private volume = 1;
  private token = 0; // 오래된 발화의 이벤트 무시용
  private tailTimer = 0;
  private watchdog = 0;
  private tailStart = 0;
  private current: SpeechSynthesisUtterance | null = null;

  constructor(
    private texts: string[],
    private marks: number[],
    readonly duration: number,
    private voice: SpeechSynthesisVoice | null,
  ) {}

  private sentEnd(i: number) {
    return (this.marks[i + 1] ?? this.duration - 0.8) - 0.05;
  }

  time() {
    const n = this.texts.length;
    if (this.si >= n) {
      // 마지막 문장 뒤 여운
      const base = this.sentEnd(n - 1);
      if (!this.running) return base;
      return Math.min(this.duration, base + ((performance.now() - this.tailStart) / 1000) * this.rate);
    }
    const start = this.marks[this.si];
    if (!this.running || !this.started) return start;
    return Math.min(this.sentEnd(this.si), start + ((performance.now() - this.sentStart) / 1000) * this.rate);
  }
  get paused() {
    return !this.running;
  }

  private speakCurrent() {
    const synth = window.speechSynthesis;
    const my = ++this.token;
    synth.cancel();
    clearTimeout(this.tailTimer);
    clearTimeout(this.watchdog);
    if (this.si >= this.texts.length) {
      this.tailStart = performance.now();
      this.tailTimer = window.setTimeout(() => {
        if (my !== this.token) return;
        this.running = false;
        this.onEnded();
      }, (0.8 / this.rate) * 1000);
      return;
    }
    this.started = false;
    const u = new SpeechSynthesisUtterance(this.texts[this.si]);
    u.lang = this.voice?.lang ?? 'ko-KR';
    if (this.voice) u.voice = this.voice;
    u.rate = this.rate;
    u.volume = this.volume;
    u.onstart = () => {
      if (my !== this.token) return;
      this.started = true;
      this.sentStart = performance.now();
      clearTimeout(this.watchdog);
    };
    u.onend = () => {
      if (my !== this.token || !this.running) return;
      this.si += 1;
      this.speakCurrent();
    };
    u.onerror = (e) => {
      if (my !== this.token) return;
      if (e.error === 'interrupted' || e.error === 'canceled') return;
      this.onFail(e.error);
    };
    this.current = u; // 크롬: 참조가 없으면 GC 되어 onend 가 안 오는 문제 방지
    synth.speak(u);
    // 일부 기기는 음성 엔진이 없어 아무 일도 일어나지 않는다 → 3초 안에 시작 안 하면 실패 처리
    this.watchdog = window.setTimeout(() => {
      if (my === this.token && !this.started && this.running) this.onFail('no-start');
    }, 3000);
  }

  play() {
    if (!this.running) {
      this.running = true;
      this.speakCurrent();
    }
    return Promise.resolve();
  }
  pause() {
    if (!this.running) return;
    this.running = false;
    this.token++;
    clearTimeout(this.tailTimer);
    clearTimeout(this.watchdog);
    window.speechSynthesis.cancel(); // 재개하면 이 문장 처음부터
  }
  setRate(r: number) {
    this.rate = r;
    if (this.running) this.speakCurrent(); // 지금 문장을 새 속도로 다시
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.running) this.speakCurrent();
  }
  /** 지금 시간을 그대로 두고 남은 부분을 다른 시계로 넘길 때 */
  dispose() {
    this.running = false;
    this.token++;
    clearTimeout(this.tailTimer);
    clearTimeout(this.watchdog);
    if (this.current) this.current.onend = this.current.onerror = this.current.onstart = null;
    this.current = null;
    window.speechSynthesis?.cancel();
  }
}

/** 한국어 음성 고르기: 기기의 품질 좋은 음성 우선 */
export function pickVoice(lang: 'ko' | 'en'): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null;
  const all = window.speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang));
  // 영어는 미국 영어 음성을 먼저 (녹음 해설과 같은 억양)
  const ko = lang === 'en' ? [...all.filter((v) => /en-us/i.test(v.lang.replace('_', '-'))), ...all.filter((v) => !/en-us/i.test(v.lang.replace('_', '-')))] : all;
  if (!ko.length) return null;
  const prefer = lang === 'en' ? [/Neural|Natural/i, /Samantha|Siri/i, /Google/i] : [/SunHi|InJoon|Hyunsu|Neural|Natural/i, /Yuna|Siri/i, /Google/i];
  for (const re of prefer) {
    const v = ko.find((x) => re.test(x.name));
    if (v) return v;
  }
  return ko.find((v) => v.localService) ?? ko[0];
}

/** 음성 목록은 비동기로 채워지는 브라우저가 있어 잠깐 기다린다 */
export function voicesReady(ms = 1200): Promise<void> {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  if (window.speechSynthesis.getVoices().length) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    window.speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, ms);
  });
}
