// 부품: 모델 불러오기와 합치기, 글자 그림, 불꽃 입자
import * as THREE from "three";

// 조의 빛 색: 저장소의 앨범 표지 바탕색에서 색상만 읽어 같은 밝기로 올린 값(OKLCH L .76)
import { KEY_LIGHT as KEY_COLOR, MEANING, REST } from "@/lib/stage/palette";
export { KEY_COLOR };
// 앱의 색 토큰(globals.css)을 그대로 쓴다
export const TOKEN = { text: "#FFF4DF", brass: "#F3BD75", brass2: "#FFE0A6", rest: REST, ...MEANING };
export const col = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

const bytes = (text) => {
  const b = atob(text),
    u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u.buffer;
};
/** 합쳐 둔 모델 묶음. 판마다 새로 풀고, 판을 떠날 때 함께 버린다. */
export class Kit {
  constructor(packed) {
    this.packed = packed;
    this.mats = new Map();
    this.geos = new Map();
    for (const [n, m] of Object.entries(packed.mats)) {
      const c = new THREE.MeshStandardMaterial({
        name: n,
        color: new THREE.Color(...m.c),
        metalness: m.m,
        roughness: m.r,
        emissive: new THREE.Color(...m.e),
      });
      if (n === "Glass") Object.assign(c, { transparent: true, opacity: 0.26, metalness: 0, roughness: 0.08 });
      this.mats.set(n, c);
    }
  }
  get names() {
    return Object.keys(this.packed.models);
  }
  material(name) {
    return this.mats.get(name);
  }
  geometry(d) {
    if (this.geos.has(d)) return this.geos.get(d);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Uint16Array(bytes(d.p)), 4, true));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(bytes(d.q)), 4, true));
    g.setIndex(new THREE.BufferAttribute(d.w === 2 ? new Uint16Array(bytes(d.i)) : new Uint32Array(bytes(d.i)), 1));
    this.geos.set(d, g);
    return g;
  }
  /** 미리 풀어 둔다. 한 모델씩 나누어 불러 한 번에 오래 막지 않는다. */
  unpack(name) {
    const walk = (d) => {
      d.m.forEach((m) => this.geometry(m));
      d.k.forEach(walk);
    };
    walk(this.packed.models[name]);
  }
  model(name) {
    const make = (d) => {
      const g = new THREE.Group();
      g.name = d.n;
      g.position.fromArray(d.p);
      g.quaternion.fromArray(d.q);
      g.scale.fromArray(d.s);
      for (const m of d.m) {
        const x = new THREE.Mesh(this.geometry(m), this.mats.get(m.t));
        x.name = m.t;
        x.position.fromArray(m.o);
        x.scale.setScalar(m.s);
        x.frustumCulled = false;
        g.add(x);
      }
      for (const k of d.k) g.add(make(k));
      return g;
    };
    return make(this.packed.models[name]);
  }
  dispose() {
    for (const g of this.geos.values()) g.dispose();
    for (const m of this.mats.values()) m.dispose();
    this.geos.clear();
    this.mats.clear();
    this.packed = null;
  }
}

// ♭의 폭이 글꼴마다 달라서 글자마다 실제 그려지는 폭으로 붙여 쓴다
export function drawName(ctx, name, x, y, size, align = "center", weight = 700) {
  const setup = (s) => {
    ctx.font = weight + " " + s + "px Georgia, 'Times New Roman', serif";
  };
  const runs = name.split(/([♭])/).filter(Boolean);
  const measure = (s) => {
    setup(s);
    let w = 0;
    const pos = [];
    for (const r of runs) {
      const m = ctx.measureText(r);
      if (r === "♭") {
        const bw = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
        pos.push({ r, x: w + s * 0.02 + m.actualBoundingBoxLeft });
        w += bw + s * 0.06;
      } else {
        pos.push({ r, x: w });
        w += m.width - s * 0.02 * r.length;
      }
    }
    return { w, pos };
  };
  const { w, pos } = measure(size);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  try {
    ctx.letterSpacing = -size * 0.02 + "px";
  } catch {
    /* 자간을 못 바꾸는 브라우저 */
  }
  const x0 = align === "center" ? x - w / 2 : x;
  for (const p of pos) ctx.fillText(p.r, x0 + p.x, y);
  try {
    ctx.letterSpacing = "0px";
  } catch {
    /* 위와 같다 */
  }
  return w;
}
export function labelTexture(key, color) {
  // LP 가운데 라벨. 표지의 크림색 원과 같은 결
  const S = 512,
    c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  x.fillStyle = "#f3dfae";
  x.beginPath();
  x.arc(S / 2, S / 2, S / 2, 0, 7);
  x.fill();
  x.strokeStyle = color;
  x.lineWidth = 16;
  x.beginPath();
  x.arc(S / 2, S / 2, S / 2 - 26, 0, 7);
  x.stroke();
  x.fillStyle = "#1d2e33";
  drawName(x, key, S / 2, S * 0.37, 150);
  x.font = "700 40px Georgia, serif";
  x.textAlign = "center";
  x.fillText("ii – V – I", S / 2, S * 0.74);
  x.font = "600 26px Georgia, serif";
  x.fillText("VOICING COMBO", S / 2, S * 0.83);
  x.beginPath();
  x.arc(S / 2, S / 2, 17, 0, 7);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function drumTexture(key) {
  // 베이스드럼 앞면에 지금 조의 이름
  const S = 256,
    c = document.createElement("canvas");
  c.width = c.height = S;
  const x = c.getContext("2d");
  x.fillStyle = "#1c2c30";
  drawName(x, key, S / 2, S * 0.66, 128);
  x.strokeStyle = "#1c2c30";
  x.lineWidth = 5;
  x.beginPath();
  x.arc(S / 2, S / 2, S / 2 - 12, 0, 7);
  x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
// 악기 발밑의 그늘. 그림자를 따로 계산하지 않고 어두운 얼룩 하나로 땅에 붙인다
export function shadows(list) {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 vU; void main(){vU=uv-.5;gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader: "varying vec2 vU; void main(){float d=length(vU)*2.; gl_FragColor=vec4(0.,0.,0.,.86*smoothstep(1.,.15,d));}",
    }),
    list.length,
  );
  list.forEach(([x, z, w, d, ry], i) =>
    m.setMatrixAt(
      i,
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, 0.006, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0),
        new THREE.Vector3(w, 1, d),
      ),
    ),
  );
  m.frustumCulled = false;
  m.renderOrder = -3;
  return m;
}

// 입자: 처음 자리와 속도만 적어 두고 움직임은 그래픽 장치가 계산한다
export class Particles {
  constructor(max = 1200) {
    this.max = max;
    this.i = 0;
    const g = new THREE.BufferGeometry(),
      A = (n) => {
        const a = new THREE.BufferAttribute(new Float32Array(max * n), n);
        a.setUsage(THREE.DynamicDrawUsage);
        return a;
      };
    this.a = { position: A(3), aVel: A(3), aCol: A(3), aTime: A(3) };
    for (const k in this.a) g.setAttribute(k, this.a[k]);
    this.a.aTime.array.fill(-99);
    this.u = { uTime: { value: 0 }, uPx: { value: 400 } };
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `attribute vec3 aVel,aCol,aTime; uniform float uTime,uPx; varying vec3 vC; varying float vA;
        void main(){ float age=uTime-aTime.x, k=age/aTime.y; if(k<0.||k>1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
        float dr=(1.-exp(-1.6*age))/1.6; vec3 p=position+aVel*dr+vec3(0.,-.9*age*age,0.); vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv; gl_PointSize=aTime.z*uPx/max(.1,-mv.z)*(1.-k*.7); vC=aCol; vA=(1.-k)*(.6+.4*sin(uTime*40.+position.x*90.)); }`,
        fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float d=length(q); float g=exp(-d*d*26.)+.8*exp(-d*d*220.); gl_FragColor=vec4(vC*g*vA,1.); }`,
      }),
    );
    this.points.frustumCulled = false;
  }
  emit(t, p, v, color, life, size) {
    const i = this.i++ % this.max,
      a = this.a;
    a.position.setXYZ(i, p[0], p[1], p[2]);
    a.aVel.setXYZ(i, v[0], v[1], v[2]);
    a.aCol.setXYZ(i, color.r, color.g, color.b);
    a.aTime.setXYZ(i, t, life, size);
    this.dirty = true;
  }
  burst(t, p, color, n, speed, up, life, size, rnd) {
    for (let k = 0; k < n; k++) {
      const th = rnd() * 6.283,
        s = speed * (0.3 + rnd() * 0.7);
      this.emit(
        t,
        p,
        [Math.cos(th) * s, up * (0.4 + rnd() * 0.8), Math.sin(th) * s * 0.7],
        color,
        life * (0.5 + rnd() * 0.6),
        size * (0.5 + rnd()),
      );
    }
  }
  update(t) {
    this.u.uTime.value = t;
    if (this.dirty) {
      for (const k in this.a) this.a[k].needsUpdate = true;
      this.dirty = false;
    }
  }
}
export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
export function glowSprite(color, size) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: color.clone() }, uK: { value: 1 } },
    vertexShader: "varying vec2 vU; void main(){vU=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 vU; uniform vec3 uC; uniform float uK; void main(){float d=length(vU)*2.; float g=pow(max(0.,1.-d),2.4); gl_FragColor=vec4(uC*g*uK,1.);}",
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), m);
}
