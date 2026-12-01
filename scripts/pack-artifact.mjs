#!/usr/bin/env node
/**
 * 빌드한 사이트(dist)를 claude.ai 비공개 아티팩트로 올릴 수 있게 묶는다 (Vercel 배포 한도를 쓰지 않는 미리보기).
 *   npm run build && node scripts/pack-artifact.mjs <출력 폴더>
 *
 * 아티팩트 규칙: 바깥 주소(GA·seeplore.com·Vercel 통계)는 막히고, 함께 올린 파일만 상대 주소로 읽힌다.
 *  - CSS·JS 는 페이지 안에 넣는다 (외부 스타일시트는 허용되지 않음)
 *  - 루트 경로(/models/…, /narration/…, /icons/…)를 상대 경로로 바꾼다
 *  - 음성·시리즈 아이콘은 함께 올리는 파일(files)로 복사한다. 3D 모델(.glb)이 있으면 base64 JSON 으로 함께 올린다 (이 작품은 모델 없이 코드로 그림)
 * 앱 코드는 고치지 않는다 — 실서비스(heart.seeplore.com)는 그대로.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const OUT = resolve(process.argv[2] || 'artifact');
const DIST = resolve('dist');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const cssFile = /href="\/assets\/([^"]+\.css)"/.exec(html)[1];
const jsFile = /src="\/assets\/([^"]+\.js)"/.exec(html)[1];
const rel = (s) => s.replace(/([`'"])\/(models|narration|icons|textures|audio)\//g, '$1$2/');
const css = readFileSync(join(DIST, 'assets', cssFile), 'utf8');
// 아티팩트는 .glb 를 함께 올리는 파일로 받지 않고, data: 주소 fetch 와 WebAssembly(meshopt 압축 풀기)도 막힐 수 있다.
// → 모델을 WebAssembly 가 필요 없는 압축(KHR_mesh_quantization)으로 다시 쓰고, base64 로 페이지에 넣어 메모리에서 바로 읽는다(parseAsync)
// 모델(.glb)은 함께 올리는 파일로 받지 않는다 → base64 를 JSON 파일(models/<이름>.json)에 담아 함께 올리고,
// 페이지가 열린 뒤 fetch 해서 메모리에서 읽는다(parseAsync). 페이지 안에 넣으면 페이지가 너무 커져(5.8 MB) 앱에서 안 열렸다.
// 모델은 모두 KHR_mesh_quantization 이라 WebAssembly 가 필요 없다.
for (const f of existsSync(join(DIST, 'models')) ? readdirSync(join(DIST, 'models')).filter((f) => f.endsWith('.glb')) : []) {
  const b64 = readFileSync(join(DIST, 'models', f)).toString('base64');
  mkdirSync(join(OUT, 'models'), { recursive: true });
  writeFileSync(join(OUT, 'models', f.replace(/\.glb$/, '.json')), JSON.stringify({ b64 }));
}
void execFileSync;
const js = rel(readFileSync(join(DIST, 'assets', jsFile), 'utf8'))
  .replace(/(new [\w$]+\(\)|[\w$]+)\.loadAsync\(([`'"])models\/([\w-]+)\.glb\2\)/g, (_, ld, _q, n) => `window.__GLB(${ld},${JSON.stringify(n)})`)
  .replace(/<\/script/gi, '<\\/script');

// 본문: index.html 의 <body> 안쪽 (스크립트 태그 빼고), 글 목차 링크는 정적 페이지가 없으므로 뺀다
let body = /<body>([\s\S]*)<\/body>/.exec(html)[1]
  .replace(/<script[\s\S]*?<\/script>/g, (m) => (m.includes('__showErr') ? m : '')) // 오류 표시 스크립트만 남긴다
  .replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
  .replace(/\s*<a class="sheet-read"[^>]*>[^<]*<\/a>/g, ''); // 글 페이지(정적)는 아티팩트에 없다

// 아티팩트는 페이지에 밝은 테마 기본 글자색을 씌운다 → 이 작품은 어두운 화면 하나이므로 색을 직접 정한다
const page = `<title>심장이 뛰는 1초</title>
<style>${css}
:root{color-scheme:dark;background:#000}body{color:#f3f7fa;background:#000}</style>
${body.trim()}
<script>/* 아티팩트: 주소(/en/)를 바꿀 수 없으므로 언어는 저장값으로 — 'English / 한국어' 링크는 저장값을 바꾸고 다시 연다 */window.__ART=true;document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[data-lang]'):null;if(!a)return;e.preventDefault();try{localStorage.setItem('heart.lang',localStorage.getItem('heart.lang')==='en'?'ko':'en')}catch(_){}location.reload()},true);</script>
<script>/* 모델 텍스처를 fetch(blob:) 대신 <img> 로 읽게 (GLTFLoader 는 createImageBitmap 이 없으면 TextureLoader 를 쓴다) */try{window.createImageBitmap=undefined}catch(e){}</script>
<script>window.__GLB=function(loader,n){return fetch('models/'+n+'.json').then(function(r){if(!r.ok)throw new Error('model '+n+' '+r.status);return r.json()}).then(function(j){var s=atob(j.b64),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return loader.parseAsync(u.buffer,'')})}</script>
<script type="module">${js}</script>
`;
// 글자 인코딩이 빠진 채 열려도 깨지지 않게 페이지 전체를 ASCII 로 (휴대폰 앱에서 빈 화면이 된 일 — 2026-11-13):
//  - 스크립트 안의 한글 → \uXXXX (문자열·정규식·템플릿 모두 같은 뜻)
//  - 스타일 안 → CSS 이스케이프, 나머지 HTML → &#x...;
const hex = (c) => c.charCodeAt(0).toString(16).padStart(4, '0');
const asciiPage = page.replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)|(<style>)([\s\S]*?)(<\/style>)|[^\x00-\x7f]/g, (m, s1, sb, s2, c1, cb, c2) => {
  if (s1) return s1 + sb.replace(/[^\x00-\x7f]/g, (c) => `\\u${hex(c)}`) + s2;
  if (c1) return c1 + cb.replace(/[^\x00-\x7f]/g, (c) => `\\${hex(c)} `) + c2;
  return `&#x${m.codePointAt(0).toString(16)};`;
});
if (/[^\x00-\x7f]/.test(asciiPage)) throw new Error('[artifact] ASCII 가 아닌 글자가 남음');
// 제목은 갤러리 이름이라 한글 그대로 (깨져도 앱 동작에는 영향 없음)
writeFileSync(join(OUT, 'index.html'), asciiPage.replace(/^<title>[^<]*<\/title>/, '<title>심장이 뛰는 1초</title>'));

// 함께 올리는 파일
// 음성 (4단계부터)
for (const sub of ['', 'en']) {
  const dir = join(DIST, 'narration', sub);
  if (!existsSync(join(dir, 'manifest.json'))) continue;
  mkdirSync(join(OUT, 'narration', sub), { recursive: true });
  for (const f of readdirSync(dir)) {
    if (f.endsWith('.mp3')) cpSync(join(dir, f), join(OUT, 'narration', sub, f));
  }
  const man = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  for (const v of Object.values(man)) v.src = v.src.replace(/^\//, '');
  writeFileSync(join(OUT, 'narration', sub, 'manifest.json'), JSON.stringify(man));
}
cpSync(join(DIST, 'icons', 'series'), join(OUT, 'icons', 'series'), { recursive: true });
if (existsSync(join(DIST, 'textures'))) cpSync(join(DIST, 'textures'), join(OUT, 'textures'), { recursive: true });
if (existsSync(join(DIST, 'audio'))) cpSync(join(DIST, 'audio'), join(OUT, 'audio'), { recursive: true });

const files = [];
const walk = (d, p = '') => {
  for (const e of readdirSync(join(d, p), { withFileTypes: true })) {
    const q = p ? `${p}/${e.name}` : e.name;
    if (e.isDirectory()) walk(d, q);
    else if (q !== 'index.html') files.push(q);
  }
};
walk(OUT);
writeFileSync(join(OUT, 'files.json'), JSON.stringify(Object.fromEntries(files.map((f) => [f, join(OUT, f)])), null, 1));
console.log(`[artifact] ${OUT}/index.html (${(page.length / 1e6).toFixed(2)} MB) + 파일 ${files.length}개`);
