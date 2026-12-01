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
  rooms: { no: 'Chapter 1', title: 'Inside the pump', intro: 'Four rooms, four doors, and an electric signal.' },
  beat: { no: 'Chapter 2', title: 'One beat in under a second', intro: '0.8 seconds in four steps.' },
  trip: { no: 'Chapter 3', title: 'A drop of blood', intro: 'Once through the lungs, once around the body.' },
  change: { no: 'Chapter 4', title: 'A heart that changes', intro: 'When you run, and your own pulse.' },
  finale: { no: 'Chapter 5', title: 'A lifetime of beats', intro: 'The whole body at once.' },
};

const comma = (s: string) => s.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');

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
      after: `${NUM.SV} mL is about a third of a small milk carton (200 mL). That is about ${NUM.CO} L a minute and about ${comma(NUM.DAY_L)} L a day. These numbers come from this site’s small calculation model, and they differ from person to person.`,
    }],
  },
  rooms: {
    name: 'Four rooms',
    summary: 'The two top rooms receive, the two bottom rooms send out',
    scenes: [{
      title: 'Four rooms inside',
      body: 'Make the outside see-through and you can look inside. There are two small rooms at the top and two big rooms at the bottom. The top rooms (atria) take in blood coming back, and the bottom rooms (ventricles) push blood out. The blue side is the right, the red side is the left.',
      why: 'Right and left are named from the owner’s point of view. So when you face the heart on screen, its right side appears on your left. It is like raising your right hand in front of a mirror: in the mirror it shows up on the left.',
      after: `The bottom rooms are bigger because they must push blood far away. The bottom-left room (left ventricle), which sends blood to the whole body, has the thickest wall of all. In this model it holds about ${NUM.EDV} mL when full and about ${NUM.ESV} mL after squeezing.`,
    }],
  },
  doors: {
    name: 'Doors that open one way',
    summary: 'Two doors in, two doors out',
    scenes: [{
      title: 'Four doors',
      body: 'There are four doors in all: between the rooms, and between the rooms and the blood vessels. Two doors lead in, from the top rooms to the bottom rooms, and two lead out, from the bottom rooms to the vessels. Watch the white flaps open and shut. This is 8 times slower than real life.',
      why: 'The doors open only in the direction blood pushes, and snap shut if it pushes the other way. Think of a door that can be pushed open from one side only. That is why blood always flows one way.',
      after: 'These doors are called valves. The doors in are the tricuspid valve on the right and the mitral valve on the left; the doors out are the pulmonary and aortic valves. On screen, the moment each door opens or closes is set by the calculated pressures.',
    }],
  },
  signal: {
    name: 'The signal comes first',
    summary: 'A signal starts at the top, waits a moment, then goes down',
    scenes: [{
      title: 'A signal before every squeeze',
      body: 'The yellow light is an electric signal. It starts at the top of the right top room, spreads across the top rooms, waits a moment in the middle, then travels down to the bottom rooms. Each part squeezes when the signal reaches it. This is 30 times slower than real life.',
      why: 'Thanks to that short wait in the middle, the bottom rooms squeeze only after the top rooms have finished passing their blood down. If the order were mixed up, blood would not move properly.',
      after: `The starting point is called the sinoatrial node, and the waiting point the atrioventricular node. In this model the signal takes ${NUM.PR} seconds to reach the bottom rooms. The heart makes this signal by itself, so it beats without the brain telling it every time. An ECG in a hospital is a graph of this electric signal, measured on the skin.`,
    }],
  },
  atria: {
    name: '① The top rooms squeeze',
    summary: 'Topping up the bottom rooms',
    scenes: [{
      title: '① The top rooms squeeze',
      body: `From here on we watch one ${NUM.BEAT_SEC}-second beat step by step, ${NUM.SLOW} times slower. First the top rooms squeeze and push the last of their blood down into the bottom rooms. The bottom rooms are already mostly full, so they only swell a little more. The white line on the graph above is this moment.`,
      why: 'Even before the top rooms squeeze, blood flows into the bottom rooms on its own through the open doors and mostly fills them. The squeeze of the top rooms is a final top-up.',
      after: `Textbooks often put the top rooms’ extra share at about a quarter of the total. In this small model it comes out a little larger, about ${NUM.KICK}%. The blue line on the graph is the pressure in the top-left room (left atrium).`,
    }],
  },
  lub: {
    name: '② Lub: the doors in shut',
    summary: 'Both doors shut while force builds',
    scenes: [{
      title: '② Lub — the doors in shut',
      body: 'When the bottom rooms get the signal and start to squeeze, their pressure rises above the top rooms and the doors in shut. That is the first sound, “lub.” For a moment the doors out are still shut too, so the rooms grip the blood and just build up force. This is 40 times slower than real life.',
      why: 'The doors out open only when the pressure in the room is higher than in the vessel. So there is a short time while the pressure climbs that high.',
      after: `In this model, this force-building time lasts about ${NUM.IVC} seconds. On the graph, it runs from where the red line (left ventricle) shoots up to where it meets the orange line (aorta).`,
    }],
  },
  eject: {
    name: '③ Blood goes out',
    summary: `The doors out open, about ${NUM.SV} mL`,
    scenes: [{
      title: '③ The doors out open and blood rushes out',
      body: `The moment the bottom rooms’ pressure beats the pressure in the vessels, the doors out open and blood surges out. The right side sends it to the lungs, the left side to the whole body. About ${NUM.SV} mL goes out in about ${NUM.EJECT} seconds. Pressure in the bottom-left room rises to about ${NUM.SYS}.`,
      why: 'The aorta stretches like rubber. It holds the sudden rush of blood for a moment, then keeps nudging it forward even after the door shuts. That is why blood keeps flowing without stopping.',
      after: `In this model, about ${NUM.EF}% of the full room goes out. It is normal for some blood to stay behind. The bottom-right room sends the same amount to the lungs at a much lower pressure (about a fifth).`,
    }],
  },
  dub: {
    name: '④ Dub: rest and refill',
    summary: 'The doors out shut, the rooms refill',
    scenes: [{
      title: '④ Dub — resting and refilling',
      body: 'As the bottom rooms start to relax, their pressure drops and the doors out shut. That is the second sound, “dub.” Soon the doors in open again, blood from the top rooms flows in, and the bottom rooms swell. The bottom rooms spend more than half of every beat resting and refilling like this.',
      why: 'The heart is a muscle, so it needs rest too. The bottom rooms have to fill up well while resting so they can send out enough next time.',
      after: `At rest, about ${NUM.DIASTOLE} seconds of each ${NUM.BEAT_SEC}-second beat is resting and refilling time for the bottom rooms. The faster the heart beats, the more this resting time shrinks.`,
    }],
  },
  lungs: {
    name: 'A trip to the lungs',
    summary: 'Blue blood turns red',
    scenes: [{
      title: 'A trip to the lungs',
      body: `The glowing dot is one drop of blood. Pushed out of the bottom-right room, it heads to the lungs. While passing through the tiny vessels in the lungs, it picks up oxygen and turns from blue to red. Then it comes back to the top-left room. This part takes about ${NUM.LUNG_SEC} seconds.`,
      why: 'The walls of the tiny vessels in the lungs are very thin, so oxygen from the air you breathe in crosses into the blood. The carbon dioxide the blood brought crosses the other way into the air and is breathed out.',
      after: 'A trip through the lungs takes a few seconds, and the time spent in the very tiniest vessels is less than a second (about 0.75 seconds at rest). The times on screen are rough.',
    }],
  },
  out: {
    name: 'The long way around the body',
    summary: 'The aorta splits, and splits again',
    scenes: [{
      title: 'From the left heart to the whole body',
      body: 'Now the bottom-left room pushes the drop of blood hard into the aorta. The aorta is the thickest blood vessel in the body. Each time the vessels split, they get thinner, spreading to the head, arms and legs. Our drop is now heading down toward the toes.',
      why: 'The right heart only has to send blood to the lungs right next to it, but the left heart has to send it from the top of the head to the tips of the toes. That is why the bottom-left room has a thicker, stronger wall.',
      after: 'Vessels that carry blood away from the heart are called arteries, and those that bring it back are called veins. The bones and vessels of the chest come from a CT scan of a real person; the blood there contains a dye that makes vessels show up, so arteries and veins both look red.',
    }],
  },
  cap: {
    name: 'Paths thinner than a hair',
    summary: 'Dropping off oxygen next to the cells',
    scenes: [{
      title: 'Dropping off oxygen in the toes',
      body: 'In the toes, the vessels become thinner than a hair. While passing through these tiny vessels, the blood drops off oxygen and food for the cells and picks up carbon dioxide in return. That is why it turns from red to blue.',
      why: 'Vessels have to be this thin and this many so that blood can pass right next to almost every cell in the body. It is like a delivery van leaving the main road for the side streets to stop at every house.',
      after: `These tiniest vessels are called capillaries. A common rough figure says all the body’s vessels joined end to end would stretch about ${NUM.VESSEL_MAN * 10},000 km, and most of that is these tiny vessels. The mesh on screen is a picture.`,
    }],
  },
  back: {
    name: 'Back through the veins',
    summary: 'Back to the right heart, about a minute per lap',
    scenes: [{
      title: 'Back to the heart',
      body: 'Now blue, the blood returns to the heart through the veins. In the legs, it has to travel upward. When you walk, your leg muscles squeeze the veins, and small doors inside the veins stop blood from sliding back down. When it reaches the top-right room, that is one lap, about a minute.',
      why: 'Veins have small one-way doors here and there, just like the heart. When muscles squeeze, blood can only be pushed upward, the way the doors open. It is a bit like squeezing a toothpaste tube from the bottom up.',
      after: 'This is also why your legs can swell after standing or sitting for a long time. Without muscles squeezing, blood tends to stay in the legs. “About a minute per lap” is a rough figure.',
    }],
  },
  run: {
    name: 'Faster when you run',
    summary: 'More often, and harder',
    scenes: [{
      title: 'What does the heart do when you run?',
      body: `Move the slider to change the speed. When running (${NUM.HR_RUN} beats a minute), this model pushes out about ${NUM.RUN_SV} mL each time and about ${NUM.RUN_CO} L a minute. That is about ${NUM.RUN_X} times as much as at rest (${NUM.CO} L). The heart doesn’t just beat faster; it squeezes harder each time.`,
      why: 'When you run, your muscles use far more oxygen. So the heart beats more often and more strongly to send more blood. That is also why you get out of breath.',
      after: 'During exercise, nerves and hormones make the heart squeeze harder, vessels in the muscles widen, and leg muscles squeeze the veins so more blood comes back. This site’s model includes these effects as rough estimates. The graph and numbers are recalculated every time you move the slider.',
    }],
  },
  pulse: {
    name: 'Blood pressure and your pulse',
    summary: `What ${NUM.SYS}/${NUM.DIA} means, and the beat in your wrist`,
    scenes: [{
      title: 'Blood pressure 120/80 and your pulse',
      body: `A blood pressure of “120/80” measured at a clinic is the highest and lowest pressure in the arteries. In this model it is about ${NUM.SYS}/${NUM.DIA}. Put two fingers on the thumb side of your wrist and you can feel your pulse. Tap the button each time it beats. The heart on screen will beat at your speed.`,
      why: 'The highest number is the pressure while the heart pushes blood out; the lowest is the pressure while the heart rests. The pressure never drops to zero during rest because the stretched aorta springs back and keeps pushing blood along.',
      after: 'The pulse you feel in your wrist is a shiver that travels along the arteries each time the heart pushes blood out. So your pulse rate is the same as your heart rate. Blood pressure and pulse differ from person to person and moment to moment, so do not use this screen to judge anyone’s health.',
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
