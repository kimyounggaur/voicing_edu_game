import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const base = "public/studio-assets/", raw = readFileSync(`${base}stage/ensemble.json`), manifest = JSON.parse(readFileSync(`${base}manifest.json`, "utf8"));
type PackedMesh = { t: string; o: number[]; s: number; n: number; p: string; q: string; i: string; w: 2 | 4 };
type PackedNode = { n: string; m: PackedMesh[]; k: PackedNode[] };
const pack = JSON.parse(raw.toString("utf8")) as { mats: Record<string, unknown>; models: Record<string, PackedNode> };
const bytes = (text: string) => Buffer.from(text, "base64");
const every = (node: PackedNode, see: (n: PackedNode) => void) => { see(node); node.k.forEach((k) => every(k, see)); };

describe("무대 모델 묶음", () => {
  it("목록에 적힌 파일 그대로이고 한도 안이다", () => {
    expect(manifest.stage).toMatchObject({ file: "stage/ensemble.json", bytes: raw.byteLength, sha256: createHash("sha256").update(raw).digest("hex") });
    expect(raw.byteLength).toBeLessThanOrEqual(1_800_000);
    expect(manifest.stage.triangles).toBeLessThanOrEqual(70_000);
    expect(Object.keys(pack.models)).toEqual(manifest.stage.models);
  });
  it("움직일 축이 빠지지 않았다", () => {
    const names = (id: string) => { const out: string[] = []; every(pack.models[id], (n) => out.push(n.n)); return out; };
    expect(names("upright_bass")).toEqual(expect.arrayContaining(["String1", "String2", "String3", "String4"]));
    expect(names("jazz_drum_kit")).toEqual(expect.arrayContaining(["HiHatPivot", "RidePivot", "Stick-1", "Stick1"]));
    expect(names("grand_piano")).toContain("LidHinge");
    expect(names("vu_meter")).toContain("Needle");
    expect(names("studio_light")).toContain("LampHead");
  });
  it("점과 면의 번호가 맞다", () => {
    let triangles = 0, meshes = 0;
    for (const model of Object.values(pack.models)) every(model, ({ m }) => m.forEach((mesh) => {
      expect(pack.mats[mesh.t]).toBeDefined();
      expect(bytes(mesh.p).byteLength).toBe(mesh.n * 8);
      expect(bytes(mesh.q).byteLength).toBe(mesh.n * 4);
      const b = bytes(mesh.i), index = mesh.w === 2 ? new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2) : new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4);
      expect(index.length % 3).toBe(0);
      let top = 0;
      for (const v of index) top = Math.max(top, v);
      expect(top).toBeLessThan(mesh.n);
      triangles += index.length / 3; meshes += 1;
    }));
    expect({ triangles, meshes }).toEqual({ triangles: manifest.stage.triangles, meshes: manifest.stage.meshes });
  });
});
