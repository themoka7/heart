
/**
 * 하단 속도 축: 0 → 400 km/h, 선형.
 * 끄는 동안 그 자리 장면 이름을 띄우고, 놓으면 그 장면 카드로 간다.
 */

const pct = (x: number) => `${(x * 100).toFixed(3)}%`;

export interface ScrubberOptions {
  /** 축 끝 값 (0 → max, 선형) */
  max: number;
  ticks: { m: number; color: string; title: string }[];
  bands: { from: number; to: number; color: string }[];
  marks: { m: number; label: string }[];
  onScrub: (m: number) => void;
  onRelease: (m: number) => void;
}

export function createScrubber(root: HTMLElement, o: ScrubberOptions) {
  const toX = (v: number) => Math.min(1, Math.max(0, v / o.max));
  const fromX = (x: number) => Math.min(1, Math.max(0, x)) * o.max;
  root.innerHTML = '<div class="scrub-track"></div>';
  const track = root.querySelector<HTMLElement>('.scrub-track')!;
  for (const b of o.bands) {
    const el = document.createElement('i');
    el.style.left = pct(toX(b.from));
    el.style.width = pct(toX(b.to) - toX(b.from));
    el.style.background = b.color;
    track.append(el);
  }
  root.insertAdjacentHTML('beforeend', '<div class="scrub-fill"></div>');
  for (const m of o.marks) {
    const t = document.createElement('div');
    t.className = 'scrub-mark';
    t.style.left = pct(toX(m.m));
    t.textContent = m.label;
    root.append(t);
  }
  for (const k of o.ticks) {
    const t = document.createElement('div');
    t.className = 'scrub-tick';
    t.style.left = pct(toX(k.m));
    t.style.background = k.color;
    t.title = k.title;
    root.append(t);
  }
  const fill = root.querySelector<HTMLElement>('.scrub-fill')!;
  const knob = document.createElement('div');
  knob.className = 'scrub-knob';
  root.append(knob);

  let m = 0;
  const set = (v: number) => {
    m = v;
    const x = pct(toX(v));
    knob.style.left = x;
    fill.style.width = x;
    root.setAttribute('aria-valuenow', String(Math.round(v)));
  };
  root.setAttribute('aria-valuemin', '0');
  root.setAttribute('aria-valuemax', String(o.max));
  const mAt = (e: PointerEvent) => {
    const r = root.getBoundingClientRect();
    return fromX((e.clientX - r.left) / r.width);
  };
  root.addEventListener('pointerdown', (e) => {
    root.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      set(mAt(ev));
      o.onScrub(m);
    };
    const up = (ev: PointerEvent) => {
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', up);
      set(mAt(ev));
      o.onRelease(m);
    };
    move(e);
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up);
    root.addEventListener('pointercancel', up);
  });
  return { set };
}
