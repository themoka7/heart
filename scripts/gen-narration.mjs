#!/usr/bin/env node
/**
 * 다큐멘터리 모드 음성 생성.
 *
 *   npm run narration -- --dry                 원고·글자 수·예상 비용만 출력 (API 호출 없음)
 *   npm run narration                          Google Cloud TTS 로 생성 (바뀐 장면만)
 *   npm run narration -- --only apophis/2       특정 장면만 (apophis 처럼 천체 전체도 가능)
 *   npm run narration -- --force               전부 다시
 *   npm run narration -- --lang en             영어판 (en-US-Chirp3-HD-Aoede → public/narration/en/)
 *   npm run narration -- --placeholder --out dist/narration
 *                                              테스트용: 실제 음성 대신 같은 길이의 무음 파일 (동기화 검증용)
 *
 * 인증 (둘 중 하나):
 *   GOOGLE_TTS_API_KEY=...                     API 키
 *   GOOGLE_ACCESS_TOKEN=... [GOOGLE_PROJECT=...]  OAuth 토큰 (예: gcloud auth print-access-token)
 * 목소리: NARRATION_VOICE (기본 ko-KR-Chirp3-HD-Aoede, 여성), NARRATION_RATE (기본 0.95)
 *   Chirp 3 HD 목소리(예: ko-KR-Chirp3-HD-Charon)는 문장 단위로 합성해 이어 붙인다 (mark 미지원)
 *
 * 결과: <out>/<천체>-<장면>.mp3 와 <out>/manifest.json ({ "apophis/2": { src, duration, marks[], hash } })
 * marks 는 SSML <mark> 로 받은 각 문장 시작 시각 — 앱이 자막·지도 큐를 여기에 맞춘다.
 */
import { build } from 'rolldown';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const LANG = opt('lang', 'ko');
if (!['ko', 'en'].includes(LANG)) throw new Error(`--lang 은 ko 또는 en: ${LANG}`);
const OUT = resolve(opt('out', LANG === 'en' ? 'public/narration/en' : 'public/narration'));
/** manifest 의 src 경로 (앱 주소 기준) */
const SRC_BASE = LANG === 'en' ? '/narration/en/' : '/narration/';
const ONLY = opt('only', '');
const VOICE = process.env.NARRATION_VOICE || (LANG === 'en' ? 'en-US-Chirp3-HD-Aoede' : 'ko-KR-Chirp3-HD-Aoede');
const RATE = Number(process.env.NARRATION_RATE || 0.95);
/** Chirp 3 HD 처럼 SSML mark 를 지원하지 않는 목소리는 문장 단위로 합성해 이어 붙인다 */
const PER_SENTENCE = /Chirp|Studio/i.test(VOICE) || flag('per-sentence');
/** 문장 사이 쉼 (초) */
const GAP = 0.35;
/**
 * 쉼표에서 쉬기: Chirp 3 HD 는 문장 안의 쉼표에서 거의 쉬지 않아 앞뒤가 붙어 들린다.
 * markup [pause] 는 쓰지 않는다 — 쉼 자리에 '읔' 소리가 섞인다 (2026-11-10 seeplore-ads 에서 정한 규칙, drone 에서 다시 확인).
 * 대신 쉼표마다 잘라 따로 합성하고 사이에 무음 COMMA_GAP 초를 넣는다. 숫자 속 쉼표(1,000)는 원고 단계(script.ts)에서 이미 지워져 있다.
 */
const COMMA_GAP = Number(process.env.NARRATION_COMMA_GAP ?? 0.25);
/** 쉼표 뒤에서 자른 조각 (쉼표는 앞 조각 끝에 남겨 억양을 이어 간다) */
const piecesOf = (t) => t.replace(/[\[\]]/g, '').split(/(?<=,)\s*/).map((x) => x.trim()).filter(Boolean);

// ---- 원고 불러오기 (앱과 같은 코드) ----
// 번들 결과는 프로젝트 안에 잠깐 둔다 (node_modules 의존성 해석)
const tmp = resolve(`.narration-${process.pid}.mjs`);
await build({ input: 'scripts/narration-entry.ts', output: { file: tmp, format: 'esm' }, logLevel: 'silent' });
// i18n.ts 는 globalThis.__LANG 으로 언어를 정한다 — 번들을 불러오기 전에 설정
globalThis.__LANG = LANG;
const { scripts } = await import(pathToFileURL(tmp).href);
rmSync(tmp, { force: true });

const targets = scripts.filter((s) => !ONLY || s.key === ONLY || s.key.startsWith(ONLY + '/'));
const hashOf = (s) => createHash('sha1').update(JSON.stringify([VOICE, RATE, PER_SENTENCE ? `split${COMMA_GAP}` : '', TRIM_TAIL ? 'trim1' : '', s.sentences])).digest('hex').slice(0, 12);

/**
 * 조각 끝의 숨소리 잘라 내기 (2026-11-25 반도체 편): Chirp 3 HD 가 조각(특히 '~다.'로 끝나는 문장) 끝에
 * 말이 끝나고 0.2초쯤 뒤 0.1~0.2초짜리 짧은 소리('읔' 같은 숨소리)를 붙이는 일이 있다.
 * 10 ms 단위 소리 크기로 보아, 마지막 '긴 소리'(0.25초 이상) 뒤에 조용함(0.15초 이상)을 사이에 두고
 * 짧은 소리만 남아 있으면 긴 소리가 끝난 곳 + 0.08초에서 자른다. NARRATION_TRIM_TAIL=0 으로 끈다.
 */
const TRIM_TAIL = process.env.NARRATION_TRIM_TAIL !== '0';
function trimTail(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'quiet', '-i', file, '-f', 's16le', '-ac', '1', '-ar', '16000', '-']);
  const a = new Int16Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 2));
  const W = 160;
  const loud = [];
  for (let i = 0; i + W <= a.length; i += W) {
    let e = 0;
    for (let k = i; k < i + W; k++) e += a[k] * a[k];
    loud.push(Math.sqrt(e / W) > 500);
  }
  const runs = [];
  for (let i = 0; i < loud.length; ) {
    if (!loud[i]) { i++; continue; }
    let j = i;
    while (j < loud.length && loud[j]) j++;
    runs.push([i, j]);
    i = j;
  }
  // 짧은 끊김(0.06초 이하)으로 나뉜 소리는 한 덩어리로 본다
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last && r[0] - last[1] <= 6) last[1] = r[1];
    else merged.push([...r]);
  }
  let lastLong = -1;
  merged.forEach((r, k) => { if (r[1] - r[0] >= 25) lastLong = k; });
  if (lastLong < 0 || lastLong === merged.length - 1) return 0;
  const tail = merged.slice(lastLong + 1);
  if (!tail.every((r) => r[1] - r[0] < 25)) return 0;
  if (tail[0][0] - merged[lastLong][1] < 15) return 0;
  const cut = (merged[lastLong][1] + 8) / 100;
  const tmp = file.replace(/\.mp3$/, '-t.mp3');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', file, '-t', String(cut), '-q:a', '4', tmp]);
  rmSync(file, { force: true });
  execFileSync('mv', [tmp, file]);
  return tail.length;
}
const fileOf = (key) => `${key.replace('/', '-')}.mp3`;
const xml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ssmlOf = (s) =>
  `<speak>${s.sentences.map((x, i) => `<mark name="s${i}"/>${xml(x.say ?? x.text)}<break time="350ms"/>`).join('')}</speak>`;

if (flag('dry')) {
  let chars = 0;
  for (const s of targets) {
    const n = ssmlOf(s).replace(/<[^>]+>/g, '').length;
    chars += n;
    console.log(`${s.key}  (${s.sentences.length}문장, ${n}자)`);
    s.sentences.forEach((x) => console.log(`   - ${x.say ?? x.text}`));
  }
  console.log(`\n총 ${targets.length}장면, 약 ${chars}자. Chirp 3 HD·Neural2 모두 월 100만 자 안팎 무료 (가격표 확인).`);
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
const probe = (file) => {
  try {
    return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
  } catch {
    return null;
  }
};

for (const s of targets) {
  const hash = hashOf(s) + (flag('placeholder') ? '-ph' : '');
  if (!flag('force') && manifest[s.key]?.hash === hash) {
    console.log(`= ${s.key} (변경 없음)`);
    continue;
  }
  const file = join(OUT, fileOf(s.key));
  let marks;
  let duration;

  if (flag('placeholder')) {
    // 테스트용: 앱의 추정치와 같은 규칙으로 문장 시각을 정하고, 그 길이의 무음 mp3 를 만든다
    const est = (t) => t.replace(/\s/g, '').length / (LANG === 'en' ? 14 : 6) + 0.45;
    marks = [];
    let t = 0.5;
    for (const x of s.sentences) {
      marks.push(+t.toFixed(3));
      t += est(x.text);
    }
    duration = +(t + 0.8).toFixed(3);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', `anullsrc=r=22050:cl=mono`, '-t', String(duration), '-q:a', '9', file]);
  } else {
    const key = process.env.GOOGLE_TTS_API_KEY;
    const token = process.env.GOOGLE_ACCESS_TOKEN;
    if (!key && !token) {
      console.error('GOOGLE_TTS_API_KEY 또는 GOOGLE_ACCESS_TOKEN 이 필요합니다. (--dry 로 원고만 확인 가능)');
      process.exit(1);
    }
    const call = async (payload) => {
      const res = await fetch(`https://texttospeech.googleapis.com/v1beta1/text:synthesize${key ? `?key=${key}` : ''}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(process.env.GOOGLE_PROJECT ? { 'x-goog-user-project': process.env.GOOGLE_PROJECT } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        console.error(`✗ ${s.key}: ${res.status} ${await res.text()}`);
        process.exit(1);
      }
      return res.json();
    };
    const voice = { languageCode: LANG === 'en' ? 'en-US' : 'ko-KR', name: VOICE };

    if (PER_SENTENCE) {
      // Chirp 3 HD 등은 SSML <mark> 시각을 주지 않는다 → 문장마다 따로 합성해 이어 붙이고,
      // 각 조각의 길이를 재서 문장 시작 시각을 계산한다
      const dir = join(tmpdir(), `nar-${process.pid}-${fileOf(s.key)}`);
      mkdirSync(dir, { recursive: true });
      const gap = join(dir, 'gap.mp3');
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(GAP), '-q:a', '4', gap]);
      const parts = [];
      marks = [];
      let t = 0;
      const cgap = join(dir, 'cgap.mp3');
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(COMMA_GAP), '-q:a', '4', cgap]);
      for (const [i, x] of s.sentences.entries()) {
        const say = x.say ?? x.text;
        // 침묵 비트: 이 문장 앞에서 더 쉰다 (x.pause 초, 원고의 silence 큐와 짝)
        if (x.pause) {
          const pz = join(dir, `pz${i}.mp3`);
          execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', String(x.pause), '-q:a', '4', pz]);
          parts.push(pz);
          t += x.pause;
        }
        marks.push(+t.toFixed(3));
        const pieces = PER_SENTENCE && COMMA_GAP > 0 ? piecesOf(say) : [say];
        for (const [j, piece] of pieces.entries()) {
          const body = await call({ input: { text: piece }, voice, audioConfig: { audioEncoding: 'MP3', speakingRate: RATE, sampleRateHertz: 24000 } });
          const part = join(dir, `s${i}-${j}.mp3`);
          writeFileSync(part, Buffer.from(body.audioContent, 'base64'));
          if (TRIM_TAIL) {
            const n = trimTail(part);
            if (n) console.log(`   · ${s.key} 문장 ${i + 1} 조각 ${j + 1}: 끝의 짧은 소리 ${n}개 잘라 냄`);
          }
          t += probe(part) ?? 2;
          parts.push(part);
          if (j < pieces.length - 1) {
            parts.push(cgap);
            t += COMMA_GAP;
          }
        }
        parts.push(gap);
        t += GAP;
      }
      const list = join(dir, 'list.txt');
      writeFileSync(list, parts.map((f) => `file '${f}'`).join('\n'));
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-ac', '1', '-ar', '24000', '-b:a', '64k', file]);
      rmSync(dir, { recursive: true, force: true });
      duration = probe(file) ?? t;
    } else {
      const body = await call({
        input: { ssml: ssmlOf(s) },
        voice,
        audioConfig: { audioEncoding: 'MP3', speakingRate: RATE },
        enableTimePointing: ['SSML_MARK'],
      });
      writeFileSync(file, Buffer.from(body.audioContent, 'base64'));
      const tp = new Map((body.timepoints ?? []).map((p) => [p.markName, p.timeSeconds]));
      marks = s.sentences.map((_, i) => +(tp.get(`s${i}`) ?? 0).toFixed(3));
      duration = probe(file) ?? marks[marks.length - 1] + 4;
    }
  }

  manifest[s.key] = { src: `${SRC_BASE}${fileOf(s.key)}`, duration, marks, hash };
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`✓ ${s.key}  ${duration.toFixed(1)}초, 문장 ${marks.length}개`);
}
