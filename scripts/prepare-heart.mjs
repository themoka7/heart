#!/usr/bin/env node
/**
 * 심장 모델 준비: assets-src/realistic_human_heart.glb → public/models/heart.glb
 *   node scripts/prepare-heart.mjs
 * 모델: "Realistic Human Heart" — neshallads (Sketchfab), CC BY 4.0
 *   https://sketchfab.com/3d-models/realistic-human-heart-3f8072336ce94d18b3d0d055a1ece089
 * 텍스처를 줄이고(색 1024 px jpeg, 나머지 512 px), 메시는 KHR_mesh_quantization 으로
 * (아티팩트에서 WebAssembly 없이 열리게 — 스킬 launch.md).
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('assets-src/realistic_human_heart.glb');
const m = doc.getRoot().listMaterials()[0];
const slots = { base: m.getBaseColorTexture(), normal: m.getNormalTexture(), mr: m.getMetallicRoughnessTexture(), occ: m.getOcclusionTexture(), em: m.getEmissiveTexture() };
console.log('slots', Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, !!v])));
await doc.transform(
  dedup(),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [1024, 1024], quality: 86, slots: /^baseColorTexture$/ }),
  textureCompress({ encoder: sharp, targetFormat: 'png', resize: [512, 512], slots: /^normalTexture$/ }),
  textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [512, 512], quality: 85, slots: /^(?!baseColorTexture|normalTexture).*$/ }),
  quantize(),
);
mkdirSync('public/models', { recursive: true });
await io.write('public/models/heart.glb', doc);
console.log('public/models/heart.glb', (readFileSync('public/models/heart.glb').length / 1e6).toFixed(2), 'MB');
