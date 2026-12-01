import { DOC_PATCH, DOC_SCENES } from '../data/documentary';
import { EN_SENTENCES } from '../data/en';
import { EN } from '../i18n';
import type { Topic } from '../data/types';
import type { DocScene, Sentence } from './types';

/**
 * 장면의 낭독 원고. 앱(자막·타이밍)과 음성 생성 스크립트가 같은 함수를 써서 문장이 항상 일치한다.
 * 원고가 없는 장면은 본문을 문장 단위로 나눠 그대로 읽는다 (새 내용을 만들지 않음).
 * 개념의 첫 장면은 개념 이름을 먼저 읽는다 ('공기도 누른다.').
 */

/** 괄호 속 보충 설명은 자막에만 두고 읽지 않는다 */
const unparen = (t: string) => t.replace(/\s*[(（][^()（）]*[)）]/g, '').replace(/\s{2,}/g, ' ').trim();

/** 영문·숫자·기호 발음 보정 (자막은 그대로, 음성만) */
const SAY: [RegExp, string][] = [
  [/ ?kg(?![a-zA-Z])/g, ' 킬로그램'],
  [/킬로그램 (?=(?:입니다|이|을|의|으로)(?![가-힣]))/g, '킬로그램'],
  [/(\d) × (\d) = (\d)배/g, '$1 곱하기 $2, $3배'],
  [/ ?km\/h/g, ' 킬로미터'],
  [/ ?km(?![a-z])/g, ' 킬로미터'],
  [/ ?m²/g, ' 제곱미터'],
  [/(킬로미터|제곱미터) (?=(?:로|에서|에|까지|마다|를|의)(?![가-힣]))/g, '$1'],
  [/(\d)°/g, '$1도'],
  [/ ?℃/g, '도'],
  [/(\d) ?g(?![a-zA-Z])/g, '$1 그램'],
  [/(\d) ?m(?![a-zA-Z²])/g, '$1 미터'],
  [/(\d) ?cm(?![a-zA-Z])/g, '$1 센티미터'],
  [/(\d) ?mm(?![a-zA-Z²])/g, '$1 밀리미터'],
  [/(\d),(\d{3})/g, '$1$2'],
  [/(\d+)~(\d+)/g, '$1에서 $2'],
  [/(수[백천만십]+)~(수[백천만십]+)/g, '$1에서 $2'],
  [/(\d)%/g, '$1 퍼센트'],
  [/퍼센트 (?=(?:를|에|가|이|로|의|까지)(?![가-힣]))/g, '퍼센트'],
  // 따옴표 속 말(예문) 뒤에 띄어쓰기가 오면 한 번 쉰다: '"짜증 나" 한마디' → '짜증 나, 한마디'
  [/"([^"]+)" /g, '$1, '],
  [/UCLA/g, '유씨엘에이'],
  [/GPU/g, '지피유'],
  [/HBM/g, '에이치비엠'],
  [/AI/g, '에이아이'],
  [/["“”]/g, ''],
  [/·/g, ', '],
];
/** 영어 발음 보정 */
const SAY_EN: [RegExp, string][] = [
  [/ ?kg(?![a-zA-Z])/g, ' kilograms'],
  [/(\d) ?km(?![a-zA-Z])/g, '$1 kilometers'],
  [/(\d),(\d{3})/g, '$1$2'],
  [/ ?km\/h/g, ' kilometers per hour'],
  [/(\d)°\/s/g, '$1 degrees per second'],
  [/ ?°C/g, ' degrees Celsius'],
  [/ (million|thousand) km\b/g, ' $1 kilometers'],
  [/(\d)°/g, '$1 degrees'],
  [/(\d) ?g(?![a-zA-Z])/g, '$1 grams'],
  [/(\d) ?cm(?![a-zA-Z])/g, '$1 centimeters'],
  [/(\d) ?mm(?![a-zA-Z²])/g, '$1 millimeters'],
  [/(\d) ?m(?![a-zA-Z²])/g, '$1 meters'],
  [/(\d)×/g, '$1 times'],
  [/(\d) s\b/g, '$1 seconds'],
  [/(\d) min\b/g, '$1 minutes'],
  [/(\d) h\b/g, '$1 hours'],
  [/Byeol/g, 'Byul'],
  [/[“"]([^”"]+?),?[”"],? /g, '$1, '],
  [/’/g, "'"],
  [/["“”‘]/g, ''],
  [/·/g, ', '],
];
const fix = (t: string) => (EN ? SAY_EN : SAY).reduce((s, [re, to]) => s.replace(re, to), t);

const spoken = (d: DocScene): DocScene => ({
  ...d,
  sentences: d.sentences.map((x) => {
    const say = fix(unparen(x.say ?? x.text));
    const base = x.pause ? { text: x.text, pause: x.pause } : { text: x.text };
    return say === x.text ? base : { ...base, say };
  }),
});

/** 개념 소개 문장: '공기도 누른다.' */
export function introSentence(t: Topic): Sentence {
  const end = (x: string) => (/[.?!]$/.test(x) ? x : `${x}.`);
  return { text: end(t.name), say: end(t.nameSay ?? t.name) };
}

export const sceneKey = (t: Topic, i: number) => `${t.id}/${i + 1}`;

/** 문장 나누기: 마침표·물음표 뒤 공백에서 자른다. 숫자 속 점에서는 자르지 않는다 */
export const splitSentences = (body: string) =>
  body.split(/(?<=(?<![A-Z])[.!?]["”')]?)\s+/).map((t) => t.trim()).filter(Boolean);

export function sceneScript(t: Topic, i: number): DocScene {
  const key = sceneKey(t, i);
  if (DOC_SCENES[key]) {
    const d = DOC_SCENES[key];
    if (!EN) return spoken(d);
    const en = EN_SENTENCES[key];
    if (!en || en.length !== d.sentences.length) throw new Error(`[doc] 영어 원고 문장 수가 다름: ${key}`);
    return spoken({ ...d, sentences: en });
  }
  const sentences: Sentence[] = splitSentences(t.scenes[i].body).map((text) => ({ text }));
  if (i === 0) sentences.unshift(introSentence(t));
  const pt = DOC_PATCH[key];
  if (!pt) return spoken({ sentences, cues: [] });
  if (pt.hook) sentences.splice(1, 0, { text: EN ? pt.hook.en : pt.hook.ko });
  for (const [k, v] of Object.entries(pt.pauses ?? {})) if (sentences[+k]) sentences[+k] = { ...sentences[+k], pause: v };
  return spoken({ sentences, cues: pt.cues });
}

/** 음성 파일이 없을 때 문장 길이 추정 (차분한 낭독 기준, 1배속) */
export const estimateSec = (text: string) => text.replace(/\s/g, '').length / (EN ? 14 : 6) + 0.45;
export const LEAD_IN = 0.5;
export const TAIL = 0.8;
