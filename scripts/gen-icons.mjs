#!/usr/bin/env node
/**
 * 흑백 아이콘·공유 이미지 생성 (결과물은 커밋한다).
 *   node scripts/gen-icons.mjs [Pretendard 글꼴 폴더]
 *
 *  - public/icons/icon.svg 를 PNG 로: icon-32/192/512, apple-touch-icon(180), maskable-512(안전 영역 80%), favicon.ico
 *  - public/og-image.jpg (1200×630, 카카오톡·SNS 공유 미리보기)
 * Playwright(Chromium) 로 그린다. OG 글꼴은 Pretendard(OFL) — 폴더를 인자로 주면 그 글꼴, 없으면 시스템 글꼴.
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// playwright 는 전역 설치를 쓴다 (require 경로 해석)
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync('public/icons/icon.svg', 'utf8');
const fontDir = process.argv[2];
const font = (w, file) => (fontDir && existsSync(join(fontDir, file)) ? `@font-face{font-family:P;font-weight:${w};src:url(data:font/otf;base64,${readFileSync(join(fontDir, file)).toString('base64')})}` : '');

const browser = await chromium.launch();
const shot = async (html, w, h, path, type = 'png') => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path, type, ...(type === 'jpeg' ? { quality: 88 } : {}) });
  await p.close();
};
const iconHtml = (size, scale = 1) =>
  `<html><body style="margin:0;background:#050608"><div style="width:${size}px;height:${size}px;display:grid;place-items:center"><div style="width:${size * scale}px;height:${size * scale}px">${svg.replace('<svg ', `<svg width="${size * scale}" height="${size * scale}" `)}</div></div></body></html>`;

for (const [name, size] of [['icon-32', 32], ['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) await shot(iconHtml(size), size, size, `public/icons/${name}.png`);
await shot(iconHtml(512, 0.8), 512, 512, 'public/icons/maskable-512.png');

// favicon.ico: 32px PNG 를 그대로 ICO 컨테이너에 담는다
const png = readFileSync('public/icons/icon-32.png');
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(png.length, 14); ico.writeUInt32LE(22, 18);
writeFileSync('public/favicon.ico', Buffer.concat([ico, png]));

// 공유 이미지: 왼쪽 글, 오른쪽 아이콘 그림(심장 · 피의 길 점선 · 피 한 방울)을 크게. 한국어·영어 두 장
const art = svg.replace(/<rect width="1024"[^>]*\/>/, '').replace(/<!-- 축 막대 -->[\s\S]*?(?=<\/svg>)/, '').replace('<svg ', '<svg width="620" height="620" ');
const ogHtml = (k, h1, sub, lang, size = 96) => `<html lang="${lang}"><head><style>${font(500, 'Pretendard-Medium.otf')}${font(700, 'Pretendard-Bold.otf')}${font(900, 'Pretendard-Black.otf')}
body{margin:0;width:1200px;height:630px;background:#050608;color:#fafafa;font-family:P,'WenQuanYi Zen Hei',sans-serif;overflow:hidden;position:relative}
.t{position:absolute;left:80px;top:140px;width:680px}
.k{font-size:30px;font-weight:500;color:#a3a3a3;letter-spacing:-.01em}
h1{margin:14px 0 0;font-size:96px;line-height:1.06;font-weight:900;letter-spacing:-.05em}
.s{margin-top:30px;font-size:30px;font-weight:700;color:#d4d4d4;letter-spacing:-.02em;line-height:1.45}
.a{position:absolute;left:620px;top:5px;opacity:.95}
</style></head><body>
<div class="a">${art}</div>
<div class="t"><div class="k">${k}</div><h1 style="font-size:${size}px">${h1}</h1><div class="s">${sub}</div></div>
</body></html>`;
await shot(ogHtml('심장과 피의 여행', '심장이<br>뛰는 1초', '하루 약 10만 번 뛰는 펌프<br>박동 1초와 피의 한 바퀴를 3D로', 'ko', 96), 1200, 630, 'public/og-image.jpg', 'jpeg');
await shot(ogHtml('The heart and a journey of blood', 'One Second<br>of a Heartbeat', 'A pump that beats about 100,000 times a day<br>one beat and one lap of blood, in 3D', 'en', 88), 1200, 630, 'public/og-image-en.jpg', 'jpeg');
// 시리즈 줄 아이콘 (허브 public/icons/series/heart.png 와 같은 그림)
await shot(iconHtml(192), 192, 192, 'public/icons/series/heart.png');
await browser.close();
console.log('아이콘 5종, favicon.ico, og-image.jpg · og-image-en.jpg 생성');
