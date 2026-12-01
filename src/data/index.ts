import { TOPICS } from './topics';
import type { ChapterId, Topic } from './types';
import { EN } from '../i18n';
import { EN_CHAPTERS, EN_SOURCES, EN_TOPICS } from './en';

/** 장 */
export const CHAPTERS: { id: ChapterId; no: string; title: string; color: string; intro: string }[] = [
  { id: 'open', no: '먼저', title: '주먹만 한 펌프', color: '#ff7b80', intro: '하루도 쉬지 않는 펌프.' },
  { id: 'rooms', no: '제1장', title: '펌프의 생김새', color: '#ff9fb0', intro: '방 넷, 문 넷, 그리고 전기 신호.' },
  { id: 'beat', no: '제2장', title: '1초 안의 박동', color: '#ffd76a', intro: '0.8초를 네 단계로.' },
  { id: 'trip', no: '제3장', title: '피 한 방울의 여행', color: '#7fa6ff', intro: '폐에 한 번, 온몸에 한 번.' },
  { id: 'change', no: '제4장', title: '달라지는 심장', color: '#7fe0b0', intro: '달릴 때, 그리고 내 맥박.' },
  { id: 'finale', no: '제5장', title: '평생 뛰는 심장', color: '#ffffff', intro: '온몸을 한눈에.' },
];

// 영어판: 같은 id·장면 순서의 영어 글로 덮어쓴다 (빠지거나 장면 수가 다르면 멈춘다)
for (const t of TOPICS) {
  const e = EN_TOPICS[t.id];
  if (!e || e.scenes.length !== t.scenes.length) throw new Error(`[data] 영어 글이 없거나 장면 수가 다름: ${t.id}`);
}
if (EN) {
  for (const c of CHAPTERS) Object.assign(c, EN_CHAPTERS[c.id]);
  for (const t of TOPICS) {
    const e = EN_TOPICS[t.id];
    t.name = e.name;
    t.nameSay = undefined;
    t.summary = e.summary;
    t.scenes.forEach((s, i) => Object.assign(s, e.scenes[i]));
    const tr = (x: { title: string; url: string }) => EN_SOURCES[x.url] ?? x;
    t.sources = t.sources.map(tr);
    t.scenes.forEach((s) => s.sources && (s.sources = s.sources.map(tr)));
  }
}

export const OBJECTS: Topic[] = TOPICS;
export const chapterOf = (t: Topic) => CHAPTERS.find((c) => c.id === t.chapter)!;

// 데이터 점검: 아이디 중복, 장 순서, 구간
{
  const ids = new Set<string>();
  let lastCh = -1;
  for (const t of TOPICS) {
    if (ids.has(t.id)) console.error(`[data] 아이디 중복: ${t.id}`);
    ids.add(t.id);
    if (!t.scenes.length) console.error(`[data] ${t.id} 장면 없음`);
    const ci = CHAPTERS.findIndex((c) => c.id === t.chapter);
    if (ci < lastCh) console.error(`[data] ${t.id} 장 순서가 앞 개념보다 앞`);
    lastCh = ci;
    for (const s of t.scenes) if (!Number.isFinite(s.p1 - s.p0) || !(s.rate > 0)) console.error(`[data] ${t.id} 구간/빠르기 이상`);
  }
}
