#!/usr/bin/env node
/**
 * 합주 무대의 모델 묶음을 만든다. Blender 없이 저장소의 GLB만 읽는다.
 *   node scripts/pack-stage-models.mjs           public/studio-assets/stage/ensemble.json과 manifest의 stage 칸을 새로 쓴다
 *   node scripts/pack-stage-models.mjs --check   다시 만들어 지금 파일과 견주기만 한다
 * 움직일 축(keep)만 남기고 재질별로 한 덩어리로 합쳐 그리는 횟수를 줄이고, 자리는 16비트, 법선은 8비트로 적는다.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const ROOT = join(import.meta.dirname, "../public/studio-assets"), FILE = "stage/ensemble.json";
const LIST = {
  studio_stage: { only: "Curtain_fold" },
  upright_bass: { keep: ["String1", "String2", "String3", "String4"] },
  jazz_drum_kit: { keep: ["HiHatPivot", "RidePivot", "Stick-1", "Stick1"] },
  grand_piano: { keep: ["LidHinge"], drop: ["Lid_prop"] },
  tube_amp: {},
  vu_meter: { keep: ["Needle"] },
  studio_light: { keep: ["LampHead"] },
};
const round = (x) => +x.toFixed(6), list = (v) => v.toArray().map(round);
const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const read = (id) => new Promise((ok, no) => {
  const b = readFileSync(join(ROOT, "models", `${id}.glb`));
  new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "", (g) => ok(g.scene), no);
});

/** 남길 축마다 묶음을 만들고, 그 안의 그물을 재질별로 합친다. */
function compact(root, keep = [], drop = []) {
  root.updateMatrixWorld(true);
  let raw = 0, merged = 0;
  const build = (node) => {
    const group = new THREE.Group(), inverse = node.matrixWorld.clone().invert(), buckets = new Map();
    group.name = node.name;
    const take = (mesh) => {
      raw += 1;
      const geometry = mesh.geometry.clone();
      for (const key of Object.keys(geometry.attributes)) if (key !== "position" && key !== "normal") geometry.deleteAttribute(key);
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
      const name = mesh.material.name;
      buckets.set(name, [...(buckets.get(name) ?? []), geometry]);
      materials.set(name, materials.get(name) ?? mesh.material);
    };
    const walk = (parent) => {
      for (const child of parent.children) {
        if (drop.includes(child.name)) continue;
        if (keep.includes(child.name)) {
          const kept = build(child);
          new THREE.Matrix4().multiplyMatrices(inverse, child.matrixWorld).decompose(kept.position, kept.quaternion, kept.scale);
          group.add(kept);
          continue;
        }
        if (child.isMesh) take(child);
        walk(child);
      }
    };
    if (node.isMesh) take(node);
    walk(node);
    for (const [name, parts] of buckets) {
      const mesh = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0]);
      mesh.name = name;
      group.add(mesh);
      merged += 1;
    }
    return group;
  };
  return { group: build(root), raw, merged };
}
function packMesh(mesh) {
  const { position: P, normal: N } = mesh.geometry.attributes, count = P.count;
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox, size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) || 1;
  const places = new Uint16Array(count * 4), normals = new Int8Array(count * 4), n = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    [P.getX(i) - min.x, P.getY(i) - min.y, P.getZ(i) - min.z].forEach((v, k) => { places[i * 4 + k] = Math.round((v / size) * 65535); });
    n.set(N.getX(i), N.getY(i), N.getZ(i)).normalize().toArray().forEach((v, k) => { normals[i * 4 + k] = Math.round(v * 127); });
  }
  const index = mesh.geometry.index ? mesh.geometry.index.array : Uint32Array.from({ length: count }, (_, i) => i), wide = count >= 65536;
  triangles += index.length / 3;
  return { t: mesh.name, o: list(min), s: round(size), n: count, p: b64(places), q: b64(normals), i: b64(wide ? Uint32Array.from(index) : Uint16Array.from(index)), w: wide ? 4 : 2 };
}
const packNode = (group) => ({
  n: group.name, p: list(group.position), q: list(group.quaternion), s: list(group.scale),
  m: group.children.filter((c) => c.isMesh).map(packMesh), k: group.children.filter((c) => !c.isMesh).map(packNode),
});

const materials = new Map(), models = {}, info = {};
let triangles = 0;
for (const [id, { only, keep, drop }] of Object.entries(LIST)) {
  const scene = await read(id);
  let root = scene, raw = 0;
  scene.traverse((o) => { if (o.isMesh) raw += 1; });
  if (only) {
    scene.updateMatrixWorld(true);
    const one = scene.getObjectByName(only).clone();
    one.position.set(0, 0, 0);
    root = new THREE.Group();
    root.name = id;
    root.add(one);
  }
  const made = compact(root, keep, drop);
  models[id] = packNode(made.group);
  info[id] = [raw, made.merged];
}
const mats = Object.fromEntries([...materials].map(([name, m]) => [name, { c: list(m.color), m: round(m.metalness ?? 0), r: round(m.roughness ?? 0.6), e: list(m.emissive ?? new THREE.Color(0)) }]));
const text = JSON.stringify({ mats, models, info }), sha256 = createHash("sha256").update(text).digest("hex");
const entry = { file: FILE, bytes: Buffer.byteLength(text), sha256, triangles, meshes: Object.values(info).reduce((a, [, m]) => a + m, 0), models: Object.keys(LIST), credit: "Merged from the studio props above", license: "Project-original" };
const manifestPath = join(ROOT, "manifest.json"), manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if (process.argv.includes("--check")) {
  const same = readFileSync(join(ROOT, FILE), "utf8") === text && JSON.stringify(manifest.stage) === JSON.stringify(entry);
  console.log(same ? `PASS ${FILE} ${entry.bytes.toLocaleString("en")} B, ${triangles.toLocaleString("en")} triangles, ${entry.meshes} meshes` : `FAIL ${FILE}: 다시 만든 것과 다르다`);
  process.exit(same ? 0 : 1);
}
mkdirSync(join(ROOT, "stage"), { recursive: true });
writeFileSync(join(ROOT, FILE), text);
writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, stage: entry }, null, 2)}\n`);
console.log(`${FILE} ${entry.bytes.toLocaleString("en")} B, ${triangles.toLocaleString("en")} triangles, ${entry.meshes} meshes, sha256 ${sha256.slice(0, 12)}`);
