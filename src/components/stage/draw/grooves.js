// 판의 홈: 한 판의 손을 원 위에 세 줄로 새긴다. 각도 = 마디, 반지름 = 음높이. 남긴 손가락은 매끈한 호, 옮긴 손가락은 꺾인다
import * as THREE from "three";
import { col, TOKEN } from "./parts.js";
import { smooth } from "./time.js";
const PER = 10; // 마디마다 점의 수
export class Grooves {
  constructor(bars, { width = 0.012, gain = 1 } = {}) {
    this.bars = bars;
    this.n = bars * PER;
    this.width = width;
    const V = this.n + 1,
      g = new THREE.BufferGeometry();
    this.pos = new Float32Array(3 * V * 2 * 3);
    this.colr = new Float32Array(3 * V * 2 * 3);
    this.side = new Float32Array(3 * V * 2);
    this.at = new Float32Array(3 * V * 2);
    const idx = [];
    for (let v = 0; v < 3; v++)
      for (let i = 0; i < V; i++) {
        const k = (v * V + i) * 2;
        this.side[k] = -1;
        this.side[k + 1] = 1;
        this.at[k] = this.at[k + 1] = i / PER;
        if (i < this.n) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("aCol", new THREE.BufferAttribute(this.colr, 3));
    g.setAttribute("aSide", new THREE.BufferAttribute(this.side, 1));
    g.setAttribute("aBar", new THREE.BufferAttribute(this.at, 1));
    g.setIndex(idx);
    this.u = { uNow: { value: 0 }, uGain: { value: gain }, uHead: { value: -99 }, uRise: { value: 0 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader:
          "attribute vec3 aCol; attribute float aSide,aBar; varying vec3 vC; varying float vS,vB; void main(){ vC=aCol; vS=aSide; vB=aBar; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader:
          "varying vec3 vC; varying float vS,vB; uniform float uNow,uGain,uHead; float sq(float x){ return x*x; } void main(){ if(vB>uNow) discard; float e=exp(-vS*vS*9.)+.35*exp(-vS*vS*1.8)-.06; float fresh=exp(-(uNow-vB)*.9)*step(0.,uNow-vB); float head=exp(-sq((vB-uHead)*1.6)); gl_FragColor=vec4(vC*max(0.,e)*uGain*(1.+fresh*1.6+head*2.6),1.); }",
      }),
    );
    this.mesh.frustumCulled = false;
    this.segs = [];
  }
  // segs: { from 마디, to 마디, hand [낮은 음부터 셋] | null, held [참/거짓 셋], miss }
  set(segs, { R = 1, rIn = 0.42, rOut = 0.95, lift = 0, z = 0 } = {}) {
    this.segs = segs;
    const V = this.n + 1,
      C = {
        root: col(TOKEN.root, 0.9),
        hold: col(TOKEN.hold, 1.1),
        move: col(TOKEN.move, 1.15),
        miss: col(TOKEN.error, 0.75),
        base: col(TOKEN.brass2, 0.9),
      };
    const radius = (m) => R * (rIn + ((m - 48) / 28) * (rOut - rIn)),
      rise = (m) => lift * ((m - 48) / 28);
    let k = 0;
    const find = (b) => {
      while (k < segs.length - 1 && b >= segs[k].to) k += 1;
      return segs[k];
    };
    for (let i = 0; i < V; i++) {
      const b = i / PER;
      if (i === 0) k = 0;
      const s = segs.length ? find(b) : null,
        on = s && s.hand && b >= s.from - 1e-6;
      const p = on && k > 0 ? segs[k - 1] : null,
        mix = p && p.hand ? smooth(0, 0.42, b - s.from) : 1;
      for (let v = 0; v < 3; v++) {
        const m = on ? (p && p.hand ? p.hand[v] + (s.hand[v] - p.hand[v]) * mix : s.hand[v]) : 60,
          rr = radius(m),
          a = -Math.PI / 2 + (b / this.bars) * Math.PI * 2,
          j = (v * V + i) * 2;
        const c = !on ? C.miss : s.miss ? C.miss : v === 0 ? C.root : s.first ? C.base : s.held[v] ? C.hold : C.move,
          w = (v === 0 ? 0.8 : 1) * this.width * R,
          q = on ? 1 : 0;
        for (let e = 0; e < 2; e++) {
          const r2 = rr + (e ? w : -w),
            o = (j + e) * 3;
          this.pos[o] = Math.cos(a) * r2;
          this.pos[o + 1] = Math.sin(a) * r2;
          this.pos[o + 2] = z + rise(m);
          this.colr[o] = c.r * q;
          this.colr[o + 1] = c.g * q;
          this.colr[o + 2] = c.b * q;
        }
      }
    }
    for (const n of ["position", "aCol"]) this.mesh.geometry.attributes[n].needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
// 저장소의 판 기록(catches, misses)을 홈으로 옮긴다
export function segments(catches, misses, totalBars, nowBar = totalBars) {
  const out = [];
  let prev = null;
  catches.forEach((c, i) => {
    const next = catches[i + 1],
      end = next ? next.caughtBar : nowBar;
    if (c.caughtBar > c.issuedBar && prev) {
      prev.to = c.issuedBar;
      out.push({ from: c.issuedBar, to: c.caughtBar, hand: prev.hand, held: [true, true, true], miss: true, record: c });
    }
    prev = {
      from: c.caughtBar,
      to: Math.max(end, c.caughtBar + 0.05),
      hand: [...c.hand],
      held: c.hand.map((m) => !!c.fromHand && c.fromHand.includes(m)),
      first: !c.fromHand,
      miss: false,
      record: c,
    };
    out.push(prev);
  });
  return out;
}
