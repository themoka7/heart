#!/usr/bin/env node
/**
 * 가슴 CT 모델 준비: assets-src/3d_human_thorax_blood_volume_skeleton_kidneys.glb → public/models/thorax.glb
 *   node scripts/prepare-thorax.mjs [남길 비율, 기본 0.08]
 * 모델: "3D Human Thorax: Blood volume, skeleton, kidneys" — Advanced Visualization Lab, Indiana University (Sketchfab), CC BY 4.0
 *   https://sketchfab.com/3d-models/3d-human-thorax-blood-volume-skeleton-kidneys-0623203b23644fb29279ded83b540cbf
 * 원본 130만 정점(정점 색: 흰색 = 뼈 · 콩팥, 빨강 = 조영제가 든 피 — 혈관 · 심장 속). 정점 색으로 '뼈'와 '피'를 나누고, 각각 줄여(meshopt) 양자화한다.
 * 손질: ① 한쪽만 있는 팔(위팔뼈 · 팔 혈관)과 어깨 바깥을 잘라 좌우를 맞춘다(척추 x≈15 기준 좌우 대칭 폭)
 *       ② 심장 자리의 붉은 덩어리(피가 찬 심장 속)를 잘라 낸다 — 그 자리에 사실적인 심장 모델을 넣는다
 * 모델 좌표(원본 단위): 갈비뼈 x −41 ~ 71, 척추 x ≈ 15, 앞 = +z. 화면 배치는 HeartView 의 THORAX_*.
 */
export const CUT = { xMin: -46, xMax: 76 };
export const HEART = { c: [28, 110, 50], r: [34, 36, 22] };
const inHeart = (x, y, z) => ((x - HEART.c[0]) / HEART.r[0]) ** 2 + ((y - HEART.c[1]) / HEART.r[1]) ** 2 + ((z - HEART.c[2]) / HEART.r[2]) ** 2 < 1;
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, simplify, weld, join, flatten } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { mkdirSync, readFileSync } from 'node:fs';

const RATIO = Number(process.argv[2] || 0.08);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read('assets-src/3d_human_thorax_blood_volume_skeleton_kidneys.glb');
const root = doc.getRoot();
const buf = root.listBuffers()[0];

// 정점 색으로 삼각형을 두 묶음으로: 피(빨강) / 뼈(흰색)
const out = { blood: { pos: [], nor: [] }, bone: { pos: [], nor: [] } };
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const mat = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), C = p.getAttribute('COLOR_0'), I = p.getIndices();
    const a = [], n = [], c = [];
    for (let t = 0; t < I.getCount(); t += 3) {
      let red = 0;
      for (let k = 0; k < 3; k++) { C.getElement(I.getScalar(t + k), c); red += c[0] - c[1] > 0.25 ? 1 : 0; }
      const g = red >= 2 ? out.blood : out.bone;
      // 삼각형 가운데로 자르기
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < 3; k++) {
        P.getElement(I.getScalar(t + k), a);
        cx += (mat[0] * a[0] + mat[4] * a[1] + mat[8] * a[2] + mat[12]) / 3;
        cy += (mat[1] * a[0] + mat[5] * a[1] + mat[9] * a[2] + mat[13]) / 3;
        cz += (mat[2] * a[0] + mat[6] * a[1] + mat[10] * a[2] + mat[14]) / 3;
      }
      if (cx < CUT.xMin || cx > CUT.xMax) continue;
      if (g === out.blood && inHeart(cx, cy, cz)) continue;
      for (let k = 0; k < 3; k++) {
        const i = I.getScalar(t + k);
        P.getElement(i, a); N.getElement(i, n);
        const x = mat[0] * a[0] + mat[4] * a[1] + mat[8] * a[2] + mat[12];
        const y = mat[1] * a[0] + mat[5] * a[1] + mat[9] * a[2] + mat[13];
        const z = mat[2] * a[0] + mat[6] * a[1] + mat[10] * a[2] + mat[14];
        const nx = mat[0] * n[0] + mat[4] * n[1] + mat[8] * n[2];
        const ny = mat[1] * n[0] + mat[5] * n[1] + mat[9] * n[2];
        const nz = mat[2] * n[0] + mat[6] * n[1] + mat[10] * n[2];
        g.pos.push(x, y, z); g.nor.push(nx, ny, nz);
      }
    }
  }
}
// 새 문서: 묶음마다 메시 하나
const doc2 = new (await import('@gltf-transform/core')).Document();
doc2.getRoot().setDefaultScene(doc2.createScene('thorax'));
const b2 = doc2.createBuffer();
const scene = doc2.getRoot().getDefaultScene();
for (const [name, g] of Object.entries(out)) {
  const prim = doc2.createPrimitive()
    .setAttribute('POSITION', doc2.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(b2))
    .setAttribute('NORMAL', doc2.createAccessor().setType('VEC3').setArray(new Float32Array(g.nor)).setBuffer(b2))
    .setMaterial(doc2.createMaterial(name).setBaseColorFactor(name === 'blood' ? [0.8, 0.12, 0.1, 1] : [0.92, 0.9, 0.86, 1]).setRoughnessFactor(0.6));
  scene.addChild(doc2.createNode(name).setMesh(doc2.createMesh(name).addPrimitive(prim)));
  console.log(name, 'triangles', g.pos.length / 9);
}
void buf; void join; void flatten;
await MeshoptSimplifier.ready;
await doc2.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: RATIO, error: 0.002 }), dedup(), prune(), quantize());
for (const m of doc2.getRoot().listMeshes()) console.log(' after', m.getName(), m.listPrimitives()[0].getAttribute('POSITION').getCount(), 'verts');
mkdirSync('public/models', { recursive: true });
await io.write('public/models/thorax.glb', doc2);
console.log('public/models/thorax.glb', (readFileSync('public/models/thorax.glb').length / 1e6).toFixed(2), 'MB');
