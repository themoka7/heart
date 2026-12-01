#!/usr/bin/env node
/**
 * 검색엔진용 정적 페이지 생성 (vite build 뒤에 실행). myspacever1·drone 의 gen-seo.mjs 와 같은 방식.
 *
 * 앱은 3D·해시 라우팅(#개념/장면)으로 돌아가서 검색엔진이 내용을 거의 못 읽는다.
 * 그래서 같은 데이터로 글 페이지를 따로 만든다 — 사람이 읽어도 되는 진짜 내용이고,
 * 각 페이지에서 "3D로 보기"로 앱의 해당 장면에 들어간다.
 *
 *   dist/learn/index.html            목차 (장별)
 *   dist/learn/<개념 id>/index.html   개념 페이지 (본문·왜?·더 알기·출처)
 *   dist/en/learn/…                   같은 내용의 영어판 (hreflang 짝)
 *   dist/sitemap.xml, dist/robots.txt
 */
import { build } from 'rolldown';
import { pathToFileURL } from 'node:url';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SITE = (process.env.SITE_URL || 'https://heart.seeplore.com').replace(/\/$/, '');
const OUT = resolve('dist');
const NAME = '심장이 뛰는 1초';
const NAME_EN = 'One Second of a Heartbeat';

const tmp = resolve(`.seo-${process.pid}.mjs`);
await build({ input: 'scripts/seo-entry.ts', output: { file: tmp, format: 'esm' }, logLevel: 'silent' });
const { OBJECTS, CHAPTERS, EN_TOPICS, EN_CHAPTERS, EN_SOURCES, seriesRowHtml, loadSeriesForBuild, SERIES_REFRESH_JS } = await import(pathToFileURL(tmp).href);
rmSync(tmp, { force: true });
await loadSeriesForBuild();
const SERIES_CSS = readFileSync('src/style.css', 'utf8').split('/* ---- 시리즈')[1].split('\n.sheet-series')[0];

// 영어판 점검: 한국어 데이터와 id·장면 수가 맞지 않으면 빌드를 멈춘다
{
  const miss = [];
  for (const o of OBJECTS) {
    const e = EN_TOPICS[o.id];
    if (!e) miss.push(`${o.id}: 영어 글 없음`);
    else if (e.scenes.length !== o.scenes.length) miss.push(`${o.id}: 장면 수 ${o.scenes.length} ≠ 영어 ${e.scenes.length}`);
  }
  for (const c of CHAPTERS) if (!EN_CHAPTERS[c.id]) miss.push(`장 ${c.id}: 영어 글 없음`);
  if (miss.length) throw new Error('[seo] 영어판(src/data/en.ts) 확인:\n- ' + miss.join('\n- '));
}

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const today = new Date().toISOString().slice(0, 10);

const CSS = `
:root{--fg:#f3f1f8;--muted:#a9a3b8;--line:#2a2635;--bg:#07060b;--card:#121019;--accent:#ffb86b}
@media (prefers-color-scheme:light){:root{--fg:#17141f;--muted:#615a70;--line:#e6e2ee;--bg:#faf9fc;--card:#fff;--accent:#b45309}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.75 "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;word-break:keep-all}
a{color:inherit}
.wrap{max-width:760px;margin:0 auto;padding:28px max(18px,env(safe-area-inset-right)) 80px max(18px,env(safe-area-inset-left))}
.top{display:flex;align-items:center;gap:10px;margin-bottom:28px;font-weight:700;text-decoration:none}
.top img{width:32px;height:32px;border-radius:8px}
.crumb{font-size:14px;color:var(--muted);margin:0 0 8px}.crumb a{text-decoration:none}
h1{font-size:32px;line-height:1.3;margin:0 0 10px;letter-spacing:-.02em;text-wrap:balance}
h2{font-size:22px;line-height:1.4;margin:40px 0 12px;letter-spacing:-.01em}
.lead{font-size:18px;color:var(--muted);margin:0 0 22px}
.cta{display:inline-block;background:var(--fg);color:var(--bg);text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px;margin:6px 0 10px}
.scene{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin:16px 0}
.scene h2{margin:0 0 6px;font-size:20px}.scene p{margin:8px 0}.k{font-weight:700;margin-right:6px;color:var(--accent)}
.go3d{display:inline-block;margin-top:6px;font-size:14px;font-weight:700;color:var(--accent)!important;text-decoration:none}
ol.toc{list-style:none;padding:0;margin:0}ol.toc li{padding:12px 0;border-bottom:1px solid var(--line)}
ol.toc a{font-weight:700;text-decoration:none}ol.toc p{margin:2px 0 0;color:var(--muted);font-size:15px}
.ch{font-size:13px;font-weight:800;letter-spacing:.04em;color:var(--accent);margin:34px 0 2px}
.src{font-size:14px;color:var(--muted)}.src a{color:var(--muted)}
.nav{display:flex;justify-content:space-between;gap:12px;margin-top:40px;font-size:15px}.nav a{text-decoration:none;font-weight:600}
.note{font-size:13px;color:var(--muted);margin-top:36px}
.lang-link{margin:-16px 0 20px;font-size:14px}.lang-link a{color:var(--accent);text-decoration:none;font-weight:600}
.lang-note{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px 14px;margin:-12px 0 22px;font-size:14px;color:var(--muted)}.lang-note a{color:var(--accent)}
`;

const GA = (en) => `<script async src="https://www.googletagmanager.com/gtag/js?id=G-TBYJ6JBLYF"></script>
<script>
  if (/^(localhost|127\\.|192\\.168\\.)/.test(location.hostname)) window['ga-disable-G-TBYJ6JBLYF'] = true;
  window.dataLayer = window.dataLayer || [];
  function gtag() { dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', 'G-TBYJ6JBLYF', { content_group: '${en ? 'heart-en' : 'heart'}' });
</script>`;

function page({ path, title, desc, body, jsonld, lang = 'ko', alt }) {
  const url = SITE + path;
  const en = lang === 'en';
  const koPath = en ? alt : path;
  const enPath = en ? path : alt;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
${GA(en)}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="ko" href="${SITE}${koPath}">
<link rel="alternate" hreflang="en" href="${SITE}${enPath}">
<link rel="alternate" hreflang="x-default" href="${SITE}${koPath}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${en ? NAME_EN : NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/${en ? 'og-image-en.jpg' : 'og-image.jpg'}">
<meta property="og:locale" content="${en ? 'en_US' : 'ko_KR'}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/icons/icon.svg">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<meta name="theme-color" content="#07060b">
<style>${CSS}${en ? '' : `/* ---- 시리즈${SERIES_CSS}
.foot-series{margin-top:40px;padding-top:20px;border-top:1px solid var(--line)}.foot-series p{margin:0 0 8px;font-size:13px;color:var(--muted)}`}</style>
<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>
</head>
<body><div class="wrap">
<a class="top" href="${en ? '/en/learn/' : '/learn/'}"><img src="/icons/icon-192.png" alt="" width="32" height="32">${en ? NAME_EN : NAME}</a>
${en ? `<p class="lang-note">This is the text version of the interactive 3D documentary. <a href="${SITE}${koPath}" hreflang="ko" lang="ko">한국어</a></p>` : `<p class="lang-link"><a href="${SITE}${enPath}" hreflang="en">Read in English →</a></p>`}
${body}
${en ? '' : `<div class="foot-series"><p>seeplore 시리즈의 다른 작품</p>${seriesRowHtml('heart', { small: true })}</div>`}
</div>
${en ? '' : `<script>${SERIES_REFRESH_JS}</script>`}
</body>
</html>
`;
}

const write = (p, html) => {
  const dir = join(OUT, p);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html);
};

const pairs = []; // [ko, en] 주소 짝 (sitemap)

function build1(lang) {
  const en = lang === 'en';
  const pre = en ? '/en' : '';
  const app = en ? '/en/' : '/';
  const chOf = (o) => (en ? EN_CHAPTERS[o.chapter] : CHAPTERS.find((c) => c.id === o.chapter));
  const txt = (o) => (en ? EN_TOPICS[o.id] : o);
  // ---- 목차 ----
  const groups = CHAPTERS.map((c) => {
    const ch = en ? EN_CHAPTERS[c.id] : c;
    const items = OBJECTS.filter((o) => o.chapter === c.id)
      .map((o) => `<li><a href="${pre}/learn/${o.id}/">${esc(txt(o).name)}</a><p>${esc(txt(o).summary)}</p></li>`)
      .join('');
    return `<p class="ch">${esc(ch.no)} · ${esc(ch.title)}</p><ol class="toc">${items}</ol>`;
  }).join('');
  const tocTitle = en ? `${NAME_EN} — the heart and a journey of blood` : `${NAME} — 심장 박동과 피의 여행`;
  const tocDesc = en
    ? `A fist-sized pump beats about 100,000 times a day. What happens inside one beat, and how a drop of blood goes once around the body in about a minute: ${OBJECTS.length} short steps, each with a 3D view calculated from a textbook heart model.`
    : `주먹만 한 펌프가 하루 약 10만 번 뜁니다. 한 번 뛰는 1초 안에 일어나는 일과, 피 한 방울이 온몸을 한 바퀴 도는 약 1분을 ${OBJECTS.length}단계로 설명하고, 장면마다 교과서 심장 모형으로 계산한 3D로 볼 수 있다.`;
  write(`${pre}/learn`, page({
    path: `${pre}/learn/`, alt: en ? '/learn/' : '/en/learn/', lang, title: tocTitle, desc: tocDesc,
    jsonld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: tocTitle, url: `${SITE}${pre}/learn/`, inLanguage: lang },
    body: `<h1>${esc(en ? NAME_EN : NAME)}</h1><p class="lead">${esc(tocDesc)}</p>
<a class="cta" href="${app}">${en ? 'Open the 3D documentary' : '3D 다큐멘터리로 보기'}</a>
${groups}
<p class="note">${en
      ? 'Heart pressures, volumes and valve timing are calculated with a textbook model (a healthy adult at rest; everyone is different). Shapes and proportions are rough, and blue is just a color for blood low in oxygen. Do not use this to judge anyone’s health. Heart 3D model: “Realistic Human Heart” by neshallads (Sketchfab, CC BY 4.0). Chest bones and vessels: “3D Human Thorax: Blood volume, skeleton, kidneys” by Advanced Visualization Lab, Indiana University (Sketchfab, CC BY 4.0).'
      : '심장의 압력 · 부피 · 판막이 열리고 닫히는 때는 교과서 모형으로 계산한 값입니다(건강한 어른이 쉴 때 기준, 사람마다 다릅니다). 모양과 크기 비율은 개략이고, 파랑은 산소가 적은 피를 구분하려고 칠한 색입니다. 건강 상태를 진단하는 데 쓰지 마세요. 심장 3D 모델: “Realistic Human Heart”(neshallads, Sketchfab, CC BY 4.0). 가슴 뼈 · 혈관: “3D Human Thorax: Blood volume, skeleton, kidneys”(Advanced Visualization Lab, Indiana University, Sketchfab, CC BY 4.0).'}</p>`,
  }));
  if (!en) pairs.push(['/learn/', '/en/learn/']);

  // ---- 개념 페이지 ----
  OBJECTS.forEach((o, k) => {
    const t = txt(o);
    const ch = chOf(o);
    const scenes = o.scenes
      .map((s, i) => {
        const e = en ? t.scenes[i] : s;
        return `<section class="scene"><h2>${esc(e.title)}</h2><p>${esc(e.body)}</p>
${e.why ? `<p><span class="k">${en ? 'Why?' : '왜?'}</span>${esc(e.why)}</p>` : ''}
${e.after ? `<p><span class="k">${en ? 'Go further' : '더 알기'}</span>${esc(e.after)}</p>` : ''}
<a class="go3d" href="${app}#${o.id}/${i + 1}">${en ? 'View in 3D →' : '3D로 보기 →'}</a></section>`;
      })
      .join('');
    const prev = OBJECTS[k - 1];
    const next = OBJECTS[k + 1];
    const srcs = [...new Set([...o.sources, ...o.scenes.flatMap((s) => s.sources ?? [])].map((x) => JSON.stringify(x)))].map((x) => JSON.parse(x)).map((x) => (en ? EN_SOURCES[x.url] ?? x : x));
    const title = en ? `${t.name} — ${NAME_EN}` : `${t.name} — ${NAME}`;
    write(`${pre}/learn/${o.id}`, page({
      path: `${pre}/learn/${o.id}/`, alt: en ? `/learn/${o.id}/` : `/en/learn/${o.id}/`, lang, title, desc: `${t.summary}. ${t.scenes[0].body}`.slice(0, 160),
      jsonld: { '@context': 'https://schema.org', '@type': 'Article', headline: t.name, description: t.summary, inLanguage: lang, url: `${SITE}${pre}/learn/${o.id}/`, isPartOf: { '@type': 'WebSite', name: en ? NAME_EN : NAME, url: SITE + app } },
      body: `<p class="crumb"><a href="${pre}/learn/">${en ? 'Contents' : '목차'}</a> · ${esc(ch.no)} ${esc(ch.title)}</p>
<h1>${esc(t.name)}</h1><p class="lead">${esc(t.summary)}</p>
${scenes}
${srcs.length ? `<p class="src">${en ? 'Read more' : '더 읽기'}: ${srcs.map((x) => `<a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a>`).join(' · ')}</p>` : ''}
<div class="nav">${prev ? `<a href="${pre}/learn/${prev.id}/">← ${esc(txt(prev).name)}</a>` : '<span></span>'}${next ? `<a href="${pre}/learn/${next.id}/">${esc(txt(next).name)} →</a>` : '<span></span>'}</div>`,
    }));
    if (!en) pairs.push([`/learn/${o.id}/`, `/en/learn/${o.id}/`]);
  });
}
build1('ko');
build1('en');

// 영어 페이지에 한글이 남았는지 (한국어 전환 링크 하나는 예외)
{
  const bad = [];
  for (const [, enPath] of pairs) {
    const html = readFileSync(join(OUT, enPath, 'index.html'), 'utf8').replace(/<a [^>]*lang="ko"[^>]*>한국어<\/a>/, '');
    const m = html.match(/[가-힣]+/);
    if (m) bad.push(`${enPath}: ${m[0]}`);
  }
  for (const f of ['en/index.html']) {
    const html = readFileSync(join(OUT, f), 'utf8');
    const m = html.match(/[가-힣]+/);
    if (m) bad.push(`${f}: ${m[0]}`);
  }
  if (bad.length) throw new Error('[seo] 영어 페이지에 한글:\n- ' + bad.join('\n- '));
}

// ---- sitemap · robots ----
const urls = [['/', '/en/'], ...pairs];
const sm = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls
  .flatMap(([ko, enP]) =>
    [ko, enP].map(
      (p) => `<url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><xhtml:link rel="alternate" hreflang="ko" href="${SITE}${ko}"/><xhtml:link rel="alternate" hreflang="en" href="${SITE}${enP}"/><xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${ko}"/></url>`,
    ),
  )
  .join('\n')}
</urlset>
`;
writeFileSync(join(OUT, 'sitemap.xml'), sm);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`[seo] 한국어 ${pairs.length}쪽 + 영어 ${pairs.length}쪽, sitemap ${urls.length * 2}개 주소`);
