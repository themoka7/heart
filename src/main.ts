import './style.css';
import { track as trackEvent, trackScene } from './analytics';
import { DocPlayer } from './doc/player';
import { EN, NARRATION_BASE, T } from './i18n';
import { estimateSec, LEAD_IN, sceneScript, TAIL } from './doc/script';
import { CHAPTERS, OBJECTS, chapterOf } from './data';
import type { Topic, Scene as DataScene } from './data/types';
import { playSec, stateOf } from './data/state';
import { HeartView } from './view/HeartView';
import { createScrubber } from './ui/scrubber';
import { centerSeries, seriesRowHtml } from './ui/series';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 무시 */ } },
};
const SERIES_ID = 'heart';
const STORE_LAST = 'heart.last';

// =====================================================================
// 장면: 장 순서 → 개념 → 개념의 장면
// =====================================================================

interface Step {
  obj: Topic;
  i: number;
  scene: DataScene;
}
const STEPS: Step[] = OBJECTS.flatMap((obj) => obj.scenes.map((scene, i) => ({ obj, i, scene })));
const keyOf = (s: Step) => `${s.obj.id}/${s.i + 1}`;

const view = new HeartView($('view'));
const qs = new URLSearchParams(location.search);
if (qs.has('test')) Object.assign(window as unknown as Record<string, unknown>, { __view: view, __go: (n: number) => go(n, { instant: true }) });

// =====================================================================
// HUD: 큰 숫자(박동 안의 시각 · 출발 후 시간) / 이름 줄 / 보조 줄 — 글은 view.hud() 가 계산값에서 만든다
// =====================================================================

let idx = -1;
/** 위쪽 큰 숫자와 보조 줄 (일반 모드·다큐 모드 같이) */
function hudNow() {
  const sc = STEPS[idx]?.scene;
  // 장면이 HUD 를 정했으면 무대 전환 중에도 그 글 (앞 무대의 날짜가 잠깐 튀지 않게)
  return sc?.hud ?? view.hud();
}
function hudText(): [string, string] {
  const h = hudNow();
  return [h.big, h.env];
}
function hud() {
  const step = STEPS[idx];
  const h = hudNow();
  $('hud-step').textContent = h.big;
  $('hud-env').textContent = h.env;
  $('hud-sub').textContent = h.name;
  finaleLines(step?.scene);
  helpPanel(step?.scene);
}

/**
 * 그림 패널 — 계산한 압력 그래프 (좌심실 · 대동맥 · 좌심방)와 지금 순간의 하얀 선, 문이 닫히는 '쿵' · '탁'.
 * 3D 의 방 크기 · 문과 같은 계산값(sim/heart.ts)이라 그래프와 화면이 함께 움직인다.
 */
const CW = 300, CH = 118, CL = 26, CR = 8, CT = 18, CB = 16;
let chartHr = -1;
function chartSvg(): string {
  const b = view.beatInfo();
  const ymax = Math.ceil((b.sys + 15) / 20) * 20;
  const X = (t: number) => CL + ((CW - CL - CR) * t) / b.T;
  const Y = (p: number) => CT + (CH - CT - CB) * (1 - p / ymax);
  const line = (arr: Float32Array) => Array.from(arr, (v, i) => `${i ? 'L' : 'M'}${X(b.t[i]).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
  const grid = [0, ymax / 2, ymax].map((v) => `<line x1="${CL}" x2="${CW - CR}" y1="${Y(v)}" y2="${Y(v)}" class="c-grid"/><text x="${CL - 4}" y="${Y(v) + 3}" class="c-ax" text-anchor="end">${v}</text>`).join('');
  const mark = (t: number, label: string) => `<line x1="${X(t)}" x2="${X(t)}" y1="${CT}" y2="${CH - CB}" class="c-ev"/><text x="${X(t)}" y="${CH - 4}" class="c-evt" text-anchor="middle">${label}</text>`;
  return `<svg class="chart" viewBox="0 0 ${CW} ${CH}" aria-label="${esc(T.cTitle)}">
    <text x="${CL}" y="11" class="c-title">${esc(T.cTitle)}</text>
    <text x="${CW - CR}" y="11" class="c-key" text-anchor="end"><tspan class="k-lv">● ${esc(T.cLV)}</tspan> <tspan class="k-ao">● ${esc(T.cAo)}</tspan> <tspan class="k-la">● ${esc(T.cLA)}</tspan></text>
    ${grid}${mark(b.ev.mvClose, T.cS1)}${mark(b.ev.avClose, T.cS2)}
    <path d="${line(b.pAo)}" class="c-ao"/><path d="${line(b.pLA)}" class="c-la"/><path d="${line(b.pLV)}" class="c-lv"/>
    <line id="c-now" x1="${CL}" x2="${CL}" y1="${CT - 4}" y2="${CH - CB}" class="c-now"/>
  </svg>`;
}
/** 다큐 모드인지 (패널이 doc 보다 먼저 불릴 수 있어 늦게 채운다) */
let docActive = () => false;
/** 맥박 재기: 누른 시각들 */
let taps: number[] = [];
function tapBpm(): number | null {
  if (taps.length < 4) return null;
  const iv = taps.slice(1).map((t, i) => t - taps[i]).slice(-8).sort((x, y) => x - y);
  const mid = iv[Math.floor(iv.length / 2)];
  return Math.round(Math.min(170, Math.max(40, 60000 / mid)));
}
function hrOutHtml() {
  const b = view.beatInfo();
  return T.hrOut(Math.round(b.sv), b.co.toFixed(1), Math.round(b.sys), Math.round(b.dia));
}
function setPanelInset(el: HTMLElement) {
  requestAnimationFrame(() => view.setPanelInset(innerWidth < 900 && !el.hidden ? el.getBoundingClientRect().height + 8 : 0));
}
/**
 * 그림 패널: 'chart' 압력 그래프 · 'hr' 심박수 막대(움직이면 다시 계산) + 그래프 + 결과 · 'pulse' 맥박 재기.
 * 다큐 모드에서는 조작 없이 그래프만.
 */
function helpPanel(sc: DataScene | undefined) {
  const el = $('panel');
  let kind = sc?.panel;
  if (kind && docActive()) kind = 'chart';
  if (!sc || !kind) {
    if (el.dataset.k) { el.hidden = true; el.dataset.k = ''; el.classList.remove('live'); view.setPanelInset(0); }
    return;
  }
  const b = view.beatInfo();
  if (el.dataset.k !== kind) {
    el.dataset.k = kind;
    chartHr = -1;
    el.classList.toggle('live', kind !== 'chart');
    if (kind === 'chart') el.innerHTML = '<div class="chart-wrap"></div>';
    else if (kind === 'hr') {
      el.innerHTML = `<div class="chart-wrap"></div>
        <div class="hr-ctl"><input id="hr-range" type="range" min="50" max="170" step="1" aria-label="${esc(T.hrLabel(75))}"><span id="hr-val" class="hr-val"></span></div>
        <div class="hr-pre">${T.hrPresets.map(([n, v]) => `<button type="button" data-hr="${v}">${esc(n)}</button>`).join('')}</div>
        <p class="hr-out" id="hr-out"></p>`;
      const r = el.querySelector<HTMLInputElement>('#hr-range')!;
      const apply = (v: number) => { view.set({ hr: v }); r.value = String(v); };
      r.addEventListener('input', () => apply(Number(r.value)));
      el.querySelectorAll<HTMLButtonElement>('[data-hr]').forEach((x) => x.addEventListener('click', () => apply(Number(x.dataset.hr))));
    } else {
      taps = [];
      el.innerHTML = `<p class="pl-how">${esc(T.pulseHow)}</p>
        <div class="pl-row"><button type="button" class="pl-btn" id="pl-btn">${esc(T.pulseBtn)}</button><button type="button" class="pl-reset" id="pl-reset">${esc(T.pulseReset)}</button></div>
        <p class="pl-out" id="pl-out">${esc(T.pulseCount(0))}</p><p class="hr-out" id="hr-out"></p>`;
      const btn = el.querySelector<HTMLButtonElement>('#pl-btn')!;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const now = performance.now();
        if (taps.length && now - taps[taps.length - 1] > 2500) taps = [];
        taps.push(now);
        btn.classList.remove('beat'); void btn.offsetWidth; btn.classList.add('beat');
        const bpm = tapBpm();
        const out = document.getElementById('pl-out')!;
        if (bpm) { out.innerHTML = T.pulseResult(bpm); view.set({ hr: bpm }); } else out.textContent = T.pulseCount(taps.length);
      });
      el.querySelector('#pl-reset')!.addEventListener('click', () => {
        taps = [];
        document.getElementById('pl-out')!.textContent = T.pulseCount(0);
        view.set({ hr: sc.hr ?? 75 });
      });
    }
    el.hidden = false;
    setPanelInset(el);
  }
  if (chartHr !== b.hr) {
    chartHr = b.hr;
    const wrap = el.querySelector('.chart-wrap');
    if (wrap) wrap.innerHTML = chartSvg();
    const r = el.querySelector<HTMLInputElement>('#hr-range');
    if (r && document.activeElement !== r) r.value = String(b.hr);
    const v = document.getElementById('hr-val');
    if (v) v.textContent = T.hrLabel(b.hr);
    const o = document.getElementById('hr-out');
    if (o) o.innerHTML = hrOutHtml();
  }
  const x = CL + ((CW - CL - CR) * view.beatT()) / b.T;
  const now = document.getElementById('c-now');
  if (now) { now.setAttribute('x1', String(x)); now.setAttribute('x2', String(x)); }
}
/** 피날레의 메시지 줄: 축 위치가 지나면 하나씩 바뀌어 나타난다 */
function finaleLines(sc: DataScene | undefined) {
  const el = $('finale-lines');
  const lines = sc?.lines;
  const t = view.get().t;
  const cur = lines ? [...lines].reverse().find((x) => x.at <= t) : undefined;
  if (!cur || view.get().stage !== sc?.stage) {
    el.hidden = true;
    el.dataset.key = '';
    return;
  }
  el.hidden = false;
  if (el.dataset.key !== cur.text) {
    el.dataset.key = cur.text;
    el.innerHTML = `<p>${esc(cur.text)}</p>`;
  }
}

let hudQueued = false;
view.onChange = () => {
  if (hudQueued) return;
  hudQueued = true;
  requestAnimationFrame(() => {
    hudQueued = false;
    hud();
  });
};

// =====================================================================
// 카드
// =====================================================================

let detailOpen = false;
let swapTimer = 0;
let moveTimers: number[] = [];
/** 무대가 바뀔 때 다가가는 시간 (ms) */
const DIVE_MS = 1500;
function renderCard(s: Step) {
  const { obj, scene } = s;
  const z = chapterOf(obj);
  const detail =
    scene.why || scene.after
      ? `<div class="card-detail" ${detailOpen ? '' : 'hidden'}>
          ${scene.why ? `<div class="cd-block"><b>${T.why}</b><p>${esc(scene.why)}</p></div>` : ''}
          ${scene.after ? `<div class="cd-block"><b>${T.more}</b><p>${esc(scene.after)}</p></div>` : ''}
        </div>`
      : '';
  const srcs = [...(scene.sources ?? []), ...obj.sources];
  $('card').innerHTML = `
    <div class="card-meta">
      <span class="card-rank" style="--c:${z.color}">${esc(z.no)} · ${esc(z.title)}</span>
      <span class="card-obj">${esc(obj.name)}</span>
      <span class="card-step">${STEPS.indexOf(s) + 1} / ${STEPS.length}</span>
    </div>
    <div class="anim">
      <h2 class="card-title">${esc(scene.title)}</h2>
      <p class="card-text">${esc(scene.body)}</p>
      ${scene.lines ? `<button class="shorts-btn" type="button" data-shorts="1">${T.shortsBtn}</button>` : ''}
      ${detail ? `<button class="cd-toggle" type="button" aria-expanded="${detailOpen}">${detailOpen ? T.fold : T.unfold}</button>${detail}` : ''}
      ${envHtml(scene.stage, scene.callout)}
      ${srcs.length ? `<div class="cd-src">${T.readMore}: ${srcs.map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`).join(' · ')}</div>` : ''}
    </div>`;
  $('card').hidden = false;
  $('card').scrollTop = 0;
  updateInsets();
  $('card').querySelector('[data-shorts]')?.addEventListener('click', () => startShorts());
  $('card').querySelector('.cd-toggle')?.addEventListener('click', () => {
    detailOpen = !detailOpen;
    renderCard(s);
  });
}

/** 카드 아래 상자: 위 숫자의 뜻과, 이 화면에서 계산값인 것 · 그림인 것 */
function envHtml(_stage: string, callout?: string): string {
  void callout;
  return `<div class="card-env">
    <div><b>${T.envAxis}</b><span>${esc(T.envAxisVal)}</span></div>
    <p>${T.envNote}</p>
  </div>`;
}

/** 카드가 가리는 만큼 3D 장면 중심을 옮긴다 (넓은 화면: 왼쪽, 좁은 화면: 아래) */
function updateInsets() {
  const card = $('card');
  if (card.hidden) return view.setInsets(0, 0);
  const r = card.getBoundingClientRect();
  if (innerWidth >= 900) view.setInsets(r.right, 0);
  else view.setInsets(0, innerHeight - r.top);
}
addEventListener('resize', updateInsets);

let gapTimer = 0;
function flash(title: string, sub: string) {
  const el = $('time-gap');
  el.innerHTML = `<strong>${esc(title)}</strong><small>${esc(sub)}</small>`;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(gapTimer);
  gapTimer = window.setTimeout(() => el.classList.remove('on'), 2100);
}

function setCallout(sc: DataScene) {
  const el = $('callout');
  if (!sc.callout) { el.hidden = true; return; }
  el.innerHTML = `<span>${esc(sc.callout)}</span>`;
  el.hidden = false;
}

// =====================================================================
// 장면 이동 · 재생 (계산 시간 t 를 장면 구간만큼 흘린다)
// =====================================================================

let runTimer = 0;
let runId = 0;

function run(n: number, delay: number) {
  const id = ++runId;
  clearTimeout(runTimer);
  const sc = STEPS[n].scene;
  runTimer = window.setTimeout(() => {
    if (id !== runId) return;
    // 조명(lit)은 go() 가 시작한 불 켜기를 끊지 않게 빼고
    const { lit: _lit, ...st } = stateOf(sc, false);
    void _lit;
    view.set(st);
    view.animate({ t: 1 }, playSec(sc), 'none', () => {
      if (id !== runId) return;
      // 가만히 있으면 다음 장면으로 (도착 화면 = 다음 장면의 첫 화면이라 끊기지 않는다)
      if (sc.autoNext && n < STEPS.length - 1) {
        runTimer = window.setTimeout(() => {
          if (id === runId && idx === n) go(n + 1, { chapter: false });
        }, 1200);
        return;
      }
      if (!sc.loop) return;
      runTimer = window.setTimeout(() => {
        if (id !== runId) return;
        flash(T.replay, sc.title);
        run(n, 600);
      }, 1500);
    });
  }, delay);
}

function go(n: number, opts: { instant?: boolean; chapter?: boolean } = {}) {
  n = Math.max(0, Math.min(STEPS.length - 1, n));
  const prev = STEPS[idx];
  const s = STEPS[n];
  const sc = s.scene;
  const newChapter = !prev || prev.obj.chapter !== s.obj.chapter;
  idx = n;
  detailOpen = false;
  view.stop();
  const a = stateOf(sc, false);
  const cur = view.get();
  const stageChanged = cur.stage !== a.stage;
  clearTimeout(swapTimer);
  moveTimers.forEach(clearTimeout);
  let start: number;
  if (opts.instant) {
    view.set(a);
    view.snap();
    view.setShot(sc.shot ?? null, sc.cam);
    view.flyToScene(true);
    start = 50;
  } else if (stageChanged) {
    // 무대가 바뀐다: 지금 화면에서 대상으로 다가가 화면을 채운 뒤, 같은 모습의 새 무대로 바꾸고 물러난다 (끊기지 않게)
    const z = view.zoomPair(cur.stage, a.stage, a.p0);
    view.flyTo(z.out, false, DIVE_MS);
    swapTimer = window.setTimeout(() => {
      if (idx !== n) return;
      view.set(a);
      view.flyTo(z.in, true);
      view.setShot(sc.shot ?? null, sc.cam);
      view.flyToScene(false, 2800);
      if (sc.enter) flash(sc.enter, '');
    }, DIVE_MS);
    start = DIVE_MS + 1400;
  } else {
    // 같은 무대: 축을 이어 붙이지 않고 이 장면의 처음 모습으로 (박동 시간을 되감으면 심장이 수십 번 빠르게 뛰어 보인다)
    view.set(a);
    view.setShot(sc.shot ?? null, sc.cam);
    view.flyToScene(false, 2000);
    start = 900;
  }
  // 장면 도중의 카메라 이동 — 진행 비율(at)로 적어 두어 다큐 모드와 같은 순간에
  // ?still(스크린샷 확인용)에서는 예정된 카메라 이동을 하지 않는다 — 고정해 둔 구도를 덮어쓰지 않게
  if (!qs.has('still')) moveTimers = (sc.moves ?? []).map((m) => window.setTimeout(() => { if (idx === n && !doc.active) view.flyTo(view.pose(m.to), false, (m.dur / sc.rate) * 1000); }, start + (m.at / sc.rate) * 1000));
  // 어둠에서 시작하는 장면(첫 장면): 박동 몇 번을 어둠 속 테두리 빛으로 보인 뒤 불이 켜진다
  if (sc.dark) view.animate({ lit: 1 }, qs.has('still') ? 0.01 : 5, 'power2.inOut');
  renderCard(s);
  setCallout(sc);
  run(n, start);
  history.replaceState(null, '', `#${keyOf(s)}`);
  store.set(STORE_LAST, keyOf(s));
  trackScene(keyOf(s), s.obj.name, sc.title, s.obj.chapter);
  renderToc();
  hud();
  scrub.set(n);
  if (newChapter && opts.chapter !== false && prev && !stageChanged) showChapter(s.obj);
}

// ---- 장 표지 ----
function showChapter(o: Topic) {
  const z = chapterOf(o);
  const tc = $('title-card');
  tc.className = 'title-card';
  tc.innerHTML = `<div><div class="tc-no" style="color:${z.color}">${esc(z.no)}</div><h1>${esc(z.title)}</h1><p>${esc(z.intro)}</p></div>`;
  tc.hidden = false;
  const close = () => {
    tc.classList.add('out');
    setTimeout(() => (tc.hidden = true), 550);
  };
  tc.onclick = close;
  setTimeout(close, 2400);
}

// ---- 자동 재생 (장면 넘기기) ----
let playTimer = 0;
let playing = false;
function setPlaying(on: boolean) {
  playing = on;
  $('play-btn').textContent = on ? '❚❚' : '▶';
  $('play-btn').setAttribute('aria-label', on ? T.stop : T.play);
  clearTimeout(playTimer);
  if (on) schedule();
}
function schedule() {
  const sc = STEPS[idx].scene;
  const ms = Math.max(4500 + (sc.body.length / 10) * 1000, playSec(sc) * 1000 + 2500);
  playTimer = window.setTimeout(() => {
    if (idx >= STEPS.length - 1) return setPlaying(false);
    go(idx + 1);
    schedule();
  }, ms);
}

$('prev-btn').onclick = () => { setPlaying(false); go(idx - 1); };
$('next-btn').onclick = () => { setPlaying(false); go(idx + 1); };
$('play-btn').onclick = () => setPlaying(!playing);
addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement).closest('input, select, textarea')) return;
  if ($('app').classList.contains('shorts')) return;
  if (doc.active) return doc.key(e);
  if (e.key === 'ArrowRight') { setPlaying(false); go(idx + 1); }
  else if (e.key === 'ArrowLeft') { setPlaying(false); go(idx - 1); }
  else if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
  else if (e.key === 'Escape') closeSheet();
});

// ---- 카드 좌우로 밀어 넘기기 ----
{
  let x0 = 0;
  let y0 = 0;
  const card = $('card');
  card.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  card.addEventListener('touchend', (e) => {
    if ((e.target as HTMLElement).closest('input, button')) return;
    const dx = e.changedTouches[0].clientX - x0;
    const dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { setPlaying(false); go(idx + (dx < 0 ? 1 : -1)); }
  });
}

// ---- 이야기 축: 장면 0 → 마지막 (장 색띠 · 개념 눈금 · 장 번호) ----
const LAST = STEPS.length - 1;
const scrub = createScrubber($('scrub'), {
  max: LAST,
  ticks: STEPS.flatMap((s, n) => (s.i === 0 && n > 0 ? [{ m: n, color: chapterOf(s.obj).color, title: s.obj.name }] : [])),
  bands: CHAPTERS.map((z) => {
    const ns = STEPS.flatMap((s, n) => (s.obj.chapter === z.id ? [n] : []));
    return { from: ns[0], to: Math.min(LAST, ns[ns.length - 1] + 1), color: z.color };
  }).filter((b) => b.from != null),
  marks: CHAPTERS.map((z) => ({ m: STEPS.findIndex((s) => s.obj.chapter === z.id), label: T.chapterShort(z.no) })).filter((x) => x.m >= 0),
  onScrub: (m) => {
    setPlaying(false);
    const s = STEPS[Math.round(m)];
    const el = $('time-gap');
    el.innerHTML = `<strong>${esc(s.scene.title)}</strong><small>${esc(chapterOf(s.obj).no)} · ${esc(s.obj.name)}</small>`;
    el.classList.add('on');
    clearTimeout(gapTimer);
  },
  onRelease: (m) => {
    $('time-gap').classList.remove('on');
    const n = Math.round(m);
    if (n !== idx) go(n);
    else scrub.set(idx);
  },
});
$('scrub').addEventListener('keydown', (e) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!d) return;
  e.stopPropagation();
  e.preventDefault();
  go(idx + d);
});

// =====================================================================
// 목차 (장별)
// =====================================================================

function renderToc() {
  const cur = STEPS[idx];
  $('toc').innerHTML = CHAPTERS.map((z) => {
    const items = OBJECTS.filter((o) => o.chapter === z.id)
      .map((o) => {
        const n = STEPS.findIndex((s) => s.obj === o);
        return `<button type="button" data-n="${n}" ${cur?.obj === o ? 'aria-current="true"' : ''}>
        <span class="rk" style="--c:${z.color}"></span>
        <span class="nm"><b>${esc(o.name)}</b><small>${esc(o.summary)}</small></span>
      </button>`;
      })
      .join('');
    return items ? `<h3 style="color:${z.color}">${esc(z.no)} ${esc(z.title)}</h3>${items}` : '';
  }).join('');
}
$('toc').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-n]');
  if (!b) return;
  setPlaying(false);
  go(Number(b.dataset.n));
  closeSheet();
});
function openSheet() { $('sheet').hidden = false; $('sheet-backdrop').hidden = false; centerSeries($('sheet')); }
function closeSheet() { $('sheet').hidden = true; $('sheet-backdrop').hidden = true; }
// 영어판에는 시리즈 줄을 넣지 않는다 (허브에 영어 칸이 생기기 전까지 — 스킬 '다국어')
if (!EN) $('series-sheet').innerHTML = seriesRowHtml(SERIES_ID, { small: true });
$('menu-btn').onclick = openSheet;
$('sheet-close').onclick = closeSheet;
$('sheet-backdrop').onclick = closeSheet;

// =====================================================================
// 다큐멘터리 모드
// =====================================================================

const doc = new DocPlayer(
  {
    view,
    steps: STEPS,
    hud: hudText,
    onExit: (n) => {
      updateInsets();
      go(n, { chapter: false });
    },
    onScene: (n) => {
      const s = STEPS[n];
      idx = n;
      clearTimeout(runTimer);
      runId++;
      setCallout(s.scene);
      scrub.set(n);
      history.replaceState(null, '', `#${keyOf(s)}`);
      store.set(STORE_LAST, keyOf(s));
      trackScene(keyOf(s), s.obj.name, s.scene.title, s.obj.chapter);
    },
  },
  $('app'),
);
doc.prefetch();
docActive = () => doc.active;
view.onThump = (k) => doc.thump(k);

/** 다큐 모드 전체 길이 (음성 파일이 없으면 추정) — 첫 화면에 'N분' */
async function docMinutes(from = 0): Promise<number> {
  const m: Record<string, { duration: number }> = await fetch(`${NARRATION_BASE}manifest.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  let sec = 0;
  for (const s of STEPS.slice(from)) {
    const k = keyOf(s);
    if (m[k]) sec += m[k].duration;
    else sec += LEAD_IN + TAIL + sceneScript(s.obj, s.i).sentences.reduce((a, x) => a + estimateSec(x.text), 0);
  }
  return Math.round(sec / 60);
}

/** 클릭 핸들러 안에서 바로 호출 — 첫 음성 재생은 사용자 동작으로 */
function startDoc(from = Math.max(0, idx)) {
  const s = STEPS[from];
  trackEvent('documentary_start', { object_id: s.obj.id, object_name: s.obj.name, scene_key: keyOf(s) });
  setPlaying(false);
  clearTimeout(runTimer);
  runId++;
  closeSheet();
  $('card').hidden = true;
  view.setInsets(0, innerWidth >= 900 ? 120 : 190);
  void doc.start(from);
}
$('doc-btn').addEventListener('click', () => startDoc());

// =====================================================================
// 시작: 딥링크(#weight/1) 또는 첫 화면
// =====================================================================

function fromHash(): number {
  const m = /^#([\w-]+)\/(\d+)$/.exec(location.hash);
  if (!m) return -1;
  return STEPS.findIndex((s) => s.obj.id === m[1] && s.i === Number(m[2]) - 1);
}

function intro() {
  const tc = $('title-card');
  tc.className = 'title-card intro-mode';
  const last = STEPS.findIndex((s) => keyOf(s) === store.get(STORE_LAST));
  tc.innerHTML = `
    <div class="intro">
      ${EN ? '' : seriesRowHtml(SERIES_ID, { soon: true })}
      <div class="intro-top">
        <p class="intro-kicker">${T.introKicker}</p>
        <h1 class="intro-title">${T.introTitle}</h1>
        <p class="intro-lead">${T.introLead(STEPS.length)}</p>
      </div>
      <div>
        <button class="intro-main" type="button" data-n="${last > 0 ? last : 0}"><span>${last > 0 ? T.continue : T.view}</span><span class="intro-sub">${esc(STEPS[last > 0 ? last : 0].obj.name)} →</span></button>
        <div class="intro-links">
          <button type="button" data-act="doc">${T.documentary} <span class="intro-min" id="intro-min"></span></button>
          <button type="button" data-act="toc">${T.toc}</button>
        </div>
        <p class="intro-note">${T.introNote}</p>
        <p class="intro-lang">${T.langSwitch}</p>
      </div>
    </div>`;
  tc.hidden = false;
  requestAnimationFrame(() => centerSeries(tc));
  void docMinutes().then((m) => {
    const el = document.getElementById('intro-min');
    if (el && m > 0) el.textContent = T.minutes(m);
  });
  tc.onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b || b.hasAttribute('disabled') || b.closest('.series')) return;
    tc.classList.add('out');
    setTimeout(() => (tc.hidden = true), 550);
    if (b.dataset.act === 'doc') { startDoc(0); return; }
    if (b.dataset.act === 'toc') { go(0, { chapter: false }); openSheet(); }
    else go(Number(b.dataset.n), { chapter: false });
  };
}

// =====================================================================
// 전체 화면: UI 를 모두 숨기고 피날레를 처음부터 (화면 녹화용 — 브라우저 전체 화면도 시도). 낭독은 틀지 않는다(사용자 결정)
// =====================================================================

const FINALE_N = STEPS.findIndex((x) => x.obj.id === 'finale');
$('shorts-hint').textContent = T.shortsHint;
/** 끝 화면: 작품 제목 + 마무리 멘트(글자만 — 전체 화면에서는 낭독하지 않는다) + 다시 보기·나가기 */
const CLOSING = FINALE_N < 0 ? [] : sceneScript(STEPS[FINALE_N].obj, 0).sentences.slice(5).map((x) => x.text);
$('shorts-end').innerHTML = `<div><p class="se-tag">${T.shortsTag}</p><h2>${T.introTitle}</h2>
  <div class="se-closing">${CLOSING.map((x, i) => `<p data-i="${i}">${esc(x)}</p>`).join('')}</div>
  <div class="se-act" hidden><button type="button" data-act="again">${T.shortsAgain}</button><button type="button" data-act="exit">${T.shortsExit}</button></div></div>`;

function closingShow(n: number) {
  $('shorts-end').querySelectorAll<HTMLElement>('.se-closing p').forEach((p, i) => p.classList.toggle('on', i < n));
}
function endShow(showButtons: boolean) {
  $('shorts-end').hidden = false;
  $('shorts-end').querySelector<HTMLElement>('.se-act')!.hidden = !showButtons;
}

let shortsTimers: number[] = [];
function startShorts() {
  if (FINALE_N < 0) return;
  setPlaying(false);
  go(FINALE_N, { instant: true, chapter: false });
  clearTimeout(runTimer);
  runId++;
  view.stop();
  const app = $('app');
  app.classList.add('shorts');
  // 브라우저 전체 화면 (지원하지 않거나 막히면 화면 안에서만 UI 를 숨긴다)
  document.documentElement.requestFullscreen?.().catch(() => {});
  $('shorts-end').hidden = true;
  closingShow(0);
  $('shorts-hint').hidden = false;
  shortsTimers.forEach(clearTimeout);
  const sc = STEPS[FINALE_N].scene;
  view.set({ t: 0 });
  shortsTimers = [
    // 틀이 바뀐 뒤(크기 다시 잼) 구도를 정한다
    window.setTimeout(() => {
      view.setInsets(0, 0);
      view.setTopInset(false);
      view.flyTo(view.pose(STEPS[FINALE_N].scene.cam), true);
    }, 120),
    window.setTimeout(() => ($('shorts-hint').hidden = true), 2600),
  ];
  // 낭독 없이 시간으로: 파도 26초 → 끝 화면 → 마무리 멘트 두 줄 → 다시 보기·나가기
  const T1 = 1400 + 1000 / sc.rate;
  shortsTimers.push(
    window.setTimeout(() => view.animate({ t: 1 }, 1 / sc.rate, 'none'), 1400),
    window.setTimeout(() => endShow(false), T1 + 600),
    window.setTimeout(() => closingShow(1), T1 + 1600),
    window.setTimeout(() => closingShow(2), T1 + 5200),
    window.setTimeout(() => endShow(true), T1 + 9500),
  );
}
function exitShorts() {
  if (!$('app').classList.contains('shorts')) return;
  shortsTimers.forEach(clearTimeout);
  $('app').classList.remove('shorts');
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  $('shorts-end').hidden = true;
  $('shorts-hint').hidden = true;
  view.setTopInset(true);
  setTimeout(() => go(FINALE_N, { chapter: false }), 120);
}
$('shorts-end').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('button');
  if (b?.dataset.act === 'again') startShorts();
  else if (b?.dataset.act === 'exit') exitShorts();
});
$('view').addEventListener('dblclick', exitShorts);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') exitShorts();
});
// 브라우저 전체 화면을 Esc 로 나가면 함께 끝낸다. 들어갈 때는 크기가 바뀐 뒤 구도를 다시 잡는다
document.addEventListener('fullscreenchange', () => {
  if (!$('app').classList.contains('shorts')) return;
  if (!document.fullscreenElement) exitShorts();
  else setTimeout(() => view.flyTo(view.pose(STEPS[FINALE_N].scene.cam), true), 150);
});
if (qs.has('full') || qs.has('shorts')) setTimeout(startShorts, 300);

const start = fromHash();
if (start >= 0) go(start, { instant: true, chapter: false });
else {
  // 첫 화면 뒤: 뛰고 있는 심장 — 첫 프레임부터 움직이게 (docs/directing.md)
  view.set({ ...stateOf(STEPS[0].scene, true) });
  view.snap();
  view.setShot(STEPS[0].scene.shot ?? null, STEPS[0].scene.cam);
  view.flyToScene(true);
  renderToc();
  hud();
  intro();
}
addEventListener('hashchange', () => {
  const n = fromHash();
  if (n >= 0 && n !== idx) go(n);
});
