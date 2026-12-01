/**
 * 영어판 글 (앱 화면 · 다큐 원고 · 정적 영어 페이지가 같이 쓴다).
 * 한국어 데이터(topics.ts)와 같은 id·장면 순서 — index.ts 가 빠진 것이 있으면 멈춘다.
 * 숫자는 한국어판과 같은 계산값(NUM). 독자는 중학생: 짧은 문장, 쉬운 말, 생활 비유.
 */
import type { ChapterId } from './types';
import { FIN_AT, NUM, SRC } from './topics';
import type { Sentence } from '../doc/types';

export interface EnScene {
  title: string;
  body: string;
  why?: string;
  after?: string;
  callout?: string;
  enter?: string;
  hud?: { big: string; name: string; env: string };
  lines?: { at: number; text: string }[];
}
export interface EnTopic {
  name: string;
  summary: string;
  scenes: EnScene[];
}

const EN_TITLES: Record<string, string> = {
  suga: 'Suga, Sagawa (1974) — the time-varying stiffness of the left ventricle (Circulation Research)',
  stergio: 'Stergiopulos et al. (1996) — a normalized curve for ventricular stiffness (American Journal of Physiology)',
};
export const EN_SOURCES: Record<string, { title: string; url: string }> = Object.fromEntries(
  Object.entries(EN_TITLES).map(([k, title]) => [SRC[k].url, { title, url: SRC[k].url }]),
);

export const EN_CHAPTERS: Record<ChapterId, { no: string; title: string; intro: string }> = {
  open: { no: 'First', title: 'A fist-sized pump', intro: 'The pump that never takes a day off.' },
  beat: { no: 'Chapter 1', title: 'One beat, slowed down', intro: 'What happens in less than a second.' },
  trip: { no: 'Chapter 2', title: 'A drop of blood', intro: 'Once around the body.' },
  finale: { no: 'Chapter 3', title: 'A lifetime of beats', intro: 'The whole body at once.' },
};

const EN_FINALE_LINES = [
  `A fist-sized pump beats ${NUM.HR} times a minute.`,
  `About ${NUM.SV} mL each time, and blood goes once around the body in about a minute.`,
  `About ${NUM.BEATS_DAY_MAN * 10},000 times a day, and never a day off.`,
  `About ${NUM.BEATS_LIFE_EOK / 10} billion times in a lifetime, and it is beating right now.`,
];
const EN_FINALE_CLOSE = ['Even on the nights we slept, the heart never stopped once.', 'Today, put a finger on your wrist and feel that beat.'];

export const EN_TOPICS: Record<string, EnTopic> = {
  pump: {
    name: 'A fist-sized pump',
    summary: `${NUM.HR} times a minute, about ${NUM.SV} mL each time`,
    scenes: [{
      title: 'A fist-sized pump',
      body: `In the middle of the chest, a heart is beating. It is about the size of your fist and weighs about ${NUM.HEART_G} g. Right now it beats ${NUM.HR} times a minute, at real speed. Each beat pushes out about ${NUM.SV} mL of blood.`,
      why: 'Every cell in the body needs the oxygen and food that blood brings. So blood can never stop moving, not even for a moment. The heart is the pump that keeps it going.',
      after: `${NUM.SV} mL is about a third of a small milk carton (200 mL). That is about ${NUM.CO} L a minute and about ${NUM.DAY_L.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')} L a day. These numbers come from this site’s small calculation model, and they differ from person to person.`,
    }],
  },
  beat: {
    name: 'One beat in 0.8 seconds',
    summary: 'The top rooms squeeze, the bottom rooms squeeze, the doors shut',
    scenes: [{
      title: `One ${NUM.BEAT_SEC}-second beat, slowed down`,
      body: `Here is one ${NUM.BEAT_SEC}-second beat, ${NUM.SLOW} times slower. First the top rooms (atria) squeeze and pass blood down to the bottom rooms (ventricles). Then the bottom rooms squeeze hard: the lower doors shut, the upper doors open, and blood rushes out. The white line on the graph above is this moment.`,
      why: 'The heart’s doors (valves) open only one way. That is why blood never flows backward and always moves in one direction. The “lub-dub” of a heartbeat is the sound of these doors closing.',
      after: `The numbers on the graph are pressure — how hard the blood pushes. The unit, mmHg, measures how many millimeters that push could lift a column of mercury. The bottom-left room (left ventricle) reaches about ${NUM.SYS} at its strongest. This site calculates these values itself with the textbook “room whose stiffness changes over time” model.`,
    }],
  },
  trip: {
    name: 'Once around with a drop of blood',
    summary: 'Pick up oxygen in the lungs, drop it off in the body, about a minute',
    scenes: [{
      title: 'A drop of blood goes once around',
      body: 'The glowing dot is one drop of blood. It leaves the right side of the heart, and after a trip through the lungs it turns from blue to red. It has picked up oxygen. Then the left side of the heart pushes it out to the whole body, and when it drops off its oxygen in the toes, it turns blue again and comes back. One lap takes about a minute.',
      why: 'The lungs are where blood picks up oxygen, and the body’s cells are where oxygen gets used. So blood has to take turns visiting the lungs and the rest of the body. The heart is really two pumps side by side: the right one sends blood to the lungs, the left one to the whole body.',
      after: 'Blue is just a color to tell them apart. In real life, blood low in oxygen is dark red too. “About a minute per lap” is a rough figure: a short trip to the head and a long trip to the toes take different times. This view roughly draws the long trip to the toes. The bones and blood vessels of the chest come from a CT scan of a real person; the blood contains a dye that makes vessels show up, so arteries and veins both look red there.',
    }],
  },
  finale: {
    name: `About ${NUM.BEATS_LIFE_EOK / 10} billion beats`,
    summary: 'A pulse spreading through every blood vessel',
    scenes: [{
      hud: { big: `≈${NUM.BEATS_LIFE_EOK / 10} billion`, name: 'beats in a lifetime (80 years at resting speed, rough)', env: 'heart · lungs · blood vessels' },
      title: `About ${NUM.BEATS_LIFE_EOK / 10} billion beats`,
      body: [...EN_FINALE_LINES, ...EN_FINALE_CLOSE].join(' '),
      lines: EN_FINALE_LINES.map((text, i) => ({ at: FIN_AT[i], text })),
      why: 'Pull back from the heart and you can see the paths blood travels spread through the whole body. Thick vessels split again and again into thinner ones, until they pass right by every single cell.',
      after: 'The bands of light running along the vessels are staged. A real pulse travels about 5–10 m per second and reaches the toes in the blink of an eye. The lifetime count assumes 80 years at a resting speed of 75 beats a minute.',
    }],
  },
};

export const EN_FEATURE_LABELS: Record<string, string> = {};
export const EN_SENTENCES: Record<string, Sentence[]> = {
  'finale/1': [`About ${NUM.BEATS_LIFE_EOK / 10} billion beats.`, ...EN_FINALE_LINES, ...EN_FINALE_CLOSE].map((text, i) => (i === 4 ? { text, pause: 0.9 } : { text })),
};
