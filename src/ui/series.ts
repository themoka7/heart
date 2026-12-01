/**
 * 시리즈 작품 목록 — 모든 시리즈 사이트에 같은 파일을 둔다.
 *
 * 목록의 원본은 허브 https://seeplore.com/series.json (저장소 themoka7/seeplore) 하나다.
 * 새 작품을 내면 허브의 series.json 에 한 줄, 아이콘 한 장만 추가하면 모든 사이트의 시리즈 줄이 바뀐다 — 작품 저장소는 손대지 않는다.
 *   1) 앱 화면: 아래 SERIES(빌드에 들어간 목록) 또는 지난번에 받아 둔 목록으로 먼저 그리고, 허브 목록을 받으면 다시 그린다.
 *   2) 정적 페이지(gen-seo): 빌드할 때 loadSeriesForBuild() 로 허브 목록을 받아 그리고, 페이지를 열면 SERIES_REFRESH_JS 가 다시 그린다.
 *   허브를 못 읽으면 어디서든 SERIES 그대로. SERIES 는 예비 목록이라 늦어도 괜찮다(작품 저장소를 고칠 일이 있을 때 맞추면 된다).
 */
export interface SeriesWork {
  id: string;
  /** 아이콘 아래 이름 (\n 으로 줄바꿈) */
  label: string;
  title: string;
  url: string;
  /** 아이콘 — 빌드 목록은 각 사이트의 /icons/series/, 허브 목록은 허브 주소 */
  icon: string;
  /** 한 줄 소개 (허브 첫 페이지) */
  desc?: string;
  /** 출시 전 — 자기 사이트에서만 보이고 다른 사이트의 줄에는 나오지 않는다. 출시하면 지우고 허브 series.json 에 추가 */
  draft?: boolean;
}

export const SERIES_URL = 'https://seeplore.com/series.json';

/** 빌드에 들어가는 목록 (허브를 못 읽을 때 · 정적 페이지) */
export const SERIES: SeriesWork[] = [
  { id: 'korea', label: '지도로 보는\n한국사', title: '지도로 보는 한국사', url: 'https://koreamap.seeplore.com/', icon: '/icons/series/korea.png' },
  { id: 'space', label: '위험한 우주', title: '위험한 우주', url: 'https://danger-space.seeplore.com/', icon: '/icons/series/space.png' },
  { id: 'sea', label: '깊이로 보는\n바다', title: '깊이로 보는 바다', url: 'https://deepsea.seeplore.com/', icon: '/icons/series/sea.png' },
  { id: 'build', label: '아파트가\n올라가는 시간', title: '아파트가 올라가는 시간', url: 'https://build.seeplore.com/', icon: '/icons/series/build.png' },
  { id: 'ai', label: '신호로 보는\nAI', title: '신호로 보는 AI', url: 'https://ai-neural.seeplore.com/', icon: '/icons/series/ai.png' },
  { id: 'slot', label: '한 글자씩\n쓰는 AI', title: '한 글자씩 쓰는 AI', url: 'https://ai-slot.seeplore.com/', icon: '/icons/series/slot.png' },
  { id: 'fly', label: '250톤이\n뜨는 원리', title: '250톤이 뜨는 원리', url: 'https://fly.seeplore.com/', icon: '/icons/series/fly.png' },
  { id: 'bridge', label: '다리가\n이어지는 시간', title: '다리가 이어지는 시간', url: 'https://bridge.seeplore.com/', icon: '/icons/series/bridge.png' },
  { id: 'earth', label: '그림으로 보는\n지구 환경', title: '그림으로 보는 지구 환경', url: 'https://earth.seeplore.com/', icon: '/icons/series/earth.png' },
  { id: 'money', label: '노동과\n자본', title: '노동과 자본', url: 'https://money.seeplore.com/', icon: '/icons/series/money.png' },
  { id: 'class', label: '통계로 보는\n우리 반', title: '통계로 보는 우리 반', url: 'https://class.seeplore.com/', icon: '/icons/series/class.png' },
  { id: 'pc', label: '0.05초 안의\n컴퓨터', title: '0.05초 안의 컴퓨터', url: 'https://computer.seeplore.com/', icon: '/icons/series/pc.png' },
  { id: 'drone', label: '날개 4개로\n나는 컴퓨터', title: '날개 4개로 나는 컴퓨터', url: 'https://drone.seeplore.com/', icon: '/icons/series/drone.png' },
  { id: 'emotion', label: '감정의 크기는\n왜 다를까?', title: '감정의 크기는 왜 다를까?', url: 'https://emotion.seeplore.com/', icon: '/icons/series/emotion.png' },
  { id: 'ns', label: '깊이로 보는\n중성자별', title: '깊이로 보는 중성자별', url: 'https://neutron.seeplore.com/', icon: '/icons/series/ns.png' },
  { id: 'sun', label: '태양\n속으로', title: '태양 속으로', url: 'https://sun.seeplore.com/', icon: '/icons/series/sun.png' },
  { id: 'chip', label: '반도체 칩이\n만들어지는 시간', title: '반도체 칩이 만들어지는 시간', url: 'https://semiconductor.seeplore.com/', icon: '/icons/series/chip.png' },
  { id: 'heart', label: '심장이\n뛰는 1초', title: '심장이 뛰는 1초', url: 'https://heart.seeplore.com/', icon: '/icons/series/heart.png', draft: true },
];

const CACHE_KEY = 'seeplore.series';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

function valid(list: unknown): list is SeriesWork[] {
  return (
    Array.isArray(list) &&
    list.length > 0 &&
    list.every((w) => w && typeof w.id === 'string' && typeof w.label === 'string' && typeof w.title === 'string' && typeof w.url === 'string' && typeof w.icon === 'string')
  );
}

let current: SeriesWork[] = SERIES.filter((w) => !w.draft);
if (isBrowser) {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (valid(c?.works)) current = c.works;
  } catch {
    /* 무시 */
  }
}

/** 지금 작품이 허브 목록에 아직 없으면(출시 전 draft 등) 빌드 목록의 자기 항목을 끝에 붙인다 */
function listFor(here: string): SeriesWork[] {
  if (current.some((w) => w.id === here)) return current;
  const mine = SERIES.find((w) => w.id === here);
  return mine ? [...current, mine] : current;
}

/**
 * 둥근 아이콘 줄. here = 지금 사이트의 id (테두리 표시, 링크 없음).
 * soon = 마지막에 '준비 중' 자리를 둘지.
 */
export function seriesRowHtml(here: string, opts: { small?: boolean; soon?: boolean } = {}): string {
  const items = listFor(here).map((w) => {
    const name = esc(w.label).replace(/\n/g, '<br>');
    const inner = `<span class="series-ring"><img src="${esc(w.icon)}" alt="" width="48" height="48" loading="lazy"></span><span class="series-name">${name}</span>`;
    return w.id === here
      ? `<span class="series-item on" aria-current="page">${inner}</span>`
      : `<a class="series-item" href="${esc(w.url)}" title="${esc(w.title)}">${inner}</a>`;
  });
  if (opts.soon) items.push('<span class="series-item soon" aria-hidden="true"><span class="series-ring">+</span><span class="series-name">준비 중</span></span>');
  return `<nav class="series${opts.small ? ' small' : ''}" aria-label="시리즈의 다른 작품" data-here="${esc(here)}" data-small="${opts.small ? 1 : 0}" data-soon="${opts.soon ? 1 : 0}">${items.join('')}</nav>`;
}

/**
 * 시리즈 줄이 화면보다 길면 지금 작품(.on)이 가운데 오게 옆으로 밀어 둔다.
 * 보이는 줄에만 적용된다(숨긴 메뉴는 열 때 다시 부른다). 허브 목록으로 다시 그린 뒤에도 부른다.
 */
export function centerSeries(scope: ParentNode = document) {
  scope.querySelectorAll<HTMLElement>('nav.series').forEach((row) => {
    const on = row.querySelector<HTMLElement>('.series-item.on');
    if (!on || row.scrollWidth <= row.clientWidth + 1) return;
    const r = row.getBoundingClientRect();
    if (!r.width) return;
    const o = on.getBoundingClientRect();
    const snap = row.style.scrollSnapType;
    row.style.scrollSnapType = 'none';
    row.scrollLeft += o.left + o.width / 2 - (r.left + r.width / 2);
    row.style.scrollSnapType = snap;
  });
}

/** 허브 목록을 받아 이미 그려 둔 시리즈 줄을 다시 그린다 (페이지마다 한 번) */
async function refresh() {
  try {
    const r = await fetch(SERIES_URL, { cache: 'no-cache' });
    if (!r.ok) return;
    const data = await r.json();
    if (!valid(data?.works)) return;
    const changed = JSON.stringify(data.works) !== JSON.stringify(current);
    current = data.works;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), works: current })); } catch { /* 무시 */ }
    if (!changed) return;
    document.querySelectorAll<HTMLElement>('nav.series[data-here]').forEach((nav) => {
      nav.outerHTML = seriesRowHtml(nav.dataset.here!, { small: nav.dataset.small === '1', soon: nav.dataset.soon === '1' });
    });
    centerSeries();
  } catch {
    /* 허브를 못 읽으면 빌드 목록 그대로 */
  }
}
if (isBrowser) setTimeout(() => void refresh(), 800);

/**
 * 데스크톱에서도 넘친 시리즈 줄을 밀 수 있게 (스크롤바를 숨겨 두어서 마우스로는 밀 방법이 없었다):
 * 세로 휠 → 가로 스크롤, 마우스로 잡아 끌기(끈 뒤에는 링크 클릭을 막는다). 터치는 브라우저 기본 동작 그대로.
 * 문서 전체에 한 번만 걸어 두므로 시리즈 줄을 다시 그려도 계속 된다. SERIES_DRAG_JS 와 같은 동작.
 */
function enableSeriesScroll() {
  const rowOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('nav.series') : null);
  document.addEventListener(
    'wheel',
    (e) => {
      const row = rowOf(e.target);
      if (!row || row.scrollWidth <= row.clientWidth + 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const max = row.scrollWidth - row.clientWidth;
      const to = Math.max(0, Math.min(max, row.scrollLeft + e.deltaY));
      if (to === row.scrollLeft) return;
      e.preventDefault();
      row.scrollLeft = to;
    },
    { passive: false },
  );
  let drag: { row: HTMLElement; x: number; left: number; moved: boolean } | null = null;
  document.addEventListener('pointerdown', (e) => {
    const row = rowOf(e.target);
    if (!row || e.pointerType !== 'mouse' || e.button !== 0 || row.scrollWidth <= row.clientWidth + 1) return;
    drag = { row, x: e.clientX, left: row.scrollLeft, moved: false };
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      drag.row.style.scrollSnapType = 'none';
      drag.row.style.cursor = 'grabbing';
    }
    drag.row.scrollLeft = drag.left - dx;
    e.preventDefault();
  });
  const end = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    d.row.style.cursor = '';
    if (d.moved) {
      d.row.style.scrollSnapType = '';
      // 끈 뒤 바로 오는 클릭은 링크로 넘어가지 않게
      const block = (ev: Event) => ev.preventDefault();
      d.row.addEventListener('click', block, { capture: true, once: true });
      setTimeout(() => d.row.removeEventListener('click', block, { capture: true }), 300);
    }
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('dragstart', (e) => {
    if (rowOf(e.target)) e.preventDefault();
  });
}
if (isBrowser) enableSeriesScroll();

/** 빌드할 때(node) 허브 목록을 받아 둔다 — 정적 페이지의 시리즈 줄이 최신이 되게. 못 받으면 SERIES 그대로 (false) */
export async function loadSeriesForBuild(timeoutMs = 6000): Promise<boolean> {
  try {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    const r = await fetch(SERIES_URL, { signal: ac.signal });
    clearTimeout(t);
    if (!r.ok) return false;
    const data = await r.json();
    if (!valid(data?.works)) return false;
    current = data.works;
    return true;
  } catch {
    return false;
  }
}

/**
 * 정적 페이지용 작은 스크립트 — 페이지를 열면 허브 목록으로 시리즈 줄(nav.series[data-here])을 다시 그린다.
 * seriesRowHtml 과 같은 모양의 HTML 을 만든다. 지금 작품이 허브 목록에 없으면(출시 전) 그대로 둔다.
 */
// 역슬래시를 쓰지 않는다 (줄바꿈은 String.fromCharCode(10)) — 문자열로 옮기는 과정에서 풀려 정규식이 깨지기 쉽다
/** 정적 페이지용: enableSeriesScroll 과 같은 동작 (휠 → 가로, 마우스로 끌기) */
const SERIES_DRAG_JS = String.raw`(function(){var R=function(t){return t&&t.closest?t.closest('nav.series'):null};document.addEventListener('wheel',function(e){var r=R(e.target);if(!r||r.scrollWidth<=r.clientWidth+1||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;var m=r.scrollWidth-r.clientWidth,to=Math.max(0,Math.min(m,r.scrollLeft+e.deltaY));if(to===r.scrollLeft)return;e.preventDefault();r.scrollLeft=to},{passive:false});var d=null;document.addEventListener('pointerdown',function(e){var r=R(e.target);if(!r||e.pointerType!=='mouse'||e.button!==0||r.scrollWidth<=r.clientWidth+1)return;d={r:r,x:e.clientX,l:r.scrollLeft,m:false}});document.addEventListener('pointermove',function(e){if(!d)return;var dx=e.clientX-d.x;if(!d.m&&Math.abs(dx)<5)return;if(!d.m){d.m=true;d.r.style.scrollSnapType='none';d.r.style.cursor='grabbing'}d.r.scrollLeft=d.l-dx;e.preventDefault()});var end=function(){if(!d)return;var x=d;d=null;x.r.style.cursor='';if(x.m){x.r.style.scrollSnapType='';var b=function(ev){ev.preventDefault()};x.r.addEventListener('click',b,{capture:true,once:true});setTimeout(function(){x.r.removeEventListener('click',b,{capture:true})},300)}};document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);document.addEventListener('dragstart',function(e){if(R(e.target))e.preventDefault()})})();`;

export const SERIES_REFRESH_JS = String.raw`(function(){var C=function(){document.querySelectorAll('nav.series').forEach(function(r){var o=r.querySelector('.series-item.on');if(!o||r.scrollWidth<=r.clientWidth+1)return;var a=r.getBoundingClientRect(),b=o.getBoundingClientRect();r.style.scrollSnapType='none';r.scrollLeft+=b.left+b.width/2-(a.left+a.width/2);r.style.scrollSnapType=''})};C();var U='${SERIES_URL}';if(!window.fetch)return;fetch(U,{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(function(d){if(!d||!d.works||!d.works.length)return;var e=function(s){return String(s).replace(/[&<>"']/g,function(c){return '&#'+c.charCodeAt(0)+';'})};document.querySelectorAll('nav.series[data-here]').forEach(function(n){var h=n.getAttribute('data-here');if(!d.works.some(function(w){return w.id===h}))return;var html=d.works.map(function(w){var inner='<span class="series-ring"><img src="'+e(w.icon)+'" alt="" width="48" height="48" loading="lazy"></span><span class="series-name">'+e(w.label).split(String.fromCharCode(10)).join('<br>')+'</span>';return w.id===h?'<span class="series-item on" aria-current="page">'+inner+'</span>':'<a class="series-item" href="'+e(w.url)+'" title="'+e(w.title)+'">'+inner+'</a>'}).join('');if(n.getAttribute('data-soon')==='1')html+='<span class="series-item soon" aria-hidden="true"><span class="series-ring">+</span><span class="series-name">준비 중</span></span>';n.innerHTML=html});C()}).catch(function(){})})();${SERIES_DRAG_JS}`;
