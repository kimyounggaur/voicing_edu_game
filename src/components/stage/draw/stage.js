// 합주 장면. 건반 앞모서리에서 테이프가 무대로 뻗고, 그 끝에 LP가 선다. 깊이가 곧 시간이다.
// 읽기만 한다: stageView가 준 자리와 stageCues가 준 사건으로 그리고, 판의 상태는 건드리지 않는다.
import * as THREE from "three";
import { KEY_COLOR, TOKEN, col, labelTexture, Particles, rng, glowSprite, drumTexture, shadows } from "./parts.js";
import { Grooves } from "./grooves.js";
import { Signs } from "./signs.js";
import { Shards } from "./shards.js";
import { parked } from "@/lib/stage/stageView";
import { clamp, lerp, smooth, damp, easeInOut } from "./time.js";

export const KW = 6; // 건반 너비를 무대에서 몇 m로 볼지
export const G = 1.85,
  MPB = 0.72;
const LPZ = -11.4,
  LPY = 1.66,
  LPR = 1.52,
  WALL = -12.6,
  FOV = 24,
  HORIZON = 0.33;
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
const V_WORLD =
  "varying vec3 vW; varying vec2 vU; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }";

// ── 빛줄 하나: 손가락의 자리가 물결처럼 무대 쪽으로 퍼져 나간다 ──
const SEG = 92,
  WAVE = 10.5,
  LEN = 12.1;
class Strand {
  constructor(slot) {
    this.slot = slot;
    this.hist = [];
    this.x = 0;
    this.v = 0;
    this.on = 0;
    this.c = col(TOKEN.rest, 0.6);
    const n = (SEG + 1) * 2,
      g = new THREE.BufferGeometry(),
      side = new Float32Array(n),
      idx = [];
    this.p = new Float32Array(n * 3);
    this.k = new Float32Array(n * 3);
    this.dd = new Float32Array(n);
    for (let i = 0; i <= SEG; i++) {
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      const d = LEN * Math.pow(i / SEG, 1.2);
      this.dd[i * 2] = this.dd[i * 2 + 1] = d;
      if (i < SEG) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3));
    g.setAttribute("aCol", new THREE.BufferAttribute(this.k, 3));
    g.setAttribute("aSide", new THREE.BufferAttribute(side, 1));
    g.setAttribute("aD", new THREE.BufferAttribute(this.dd, 1));
    g.setIndex(idx);
    this.g = g;
    this.u = {
      uT: { value: 0 },
      uPulse: { value: -99 },
      uPulseK: { value: 0 },
      uDim: { value: 0 },
      uThin: { value: slot === 0 ? 0.75 : 1 },
      uBeat: { value: 0 },
    };
    const vs =
      "attribute vec3 aCol; attribute float aSide,aD; varying vec3 vC; varying float vS,vD; void main(){ vC=aCol; vS=aSide; vD=aD; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }";
    this.mat = new THREE.ShaderMaterial({
      ...ADD,
      uniforms: this.u,
      vertexShader: vs,
      fragmentShader: `varying vec3 vC; varying float vS,vD; uniform float uT,uPulse,uPulseK,uDim,uThin,uBeat;
      float sq(float x){ return x*x; } void main(){ float s=abs(vS); float core=exp(-s*s*260.)*1.35, mid=exp(-s*s*40.)*.34, halo=exp(-s*s*7.)*.045; float pulse=exp(-sq((vD-uPulse)/.75))*uPulseK;
        float flow=.82+.18*sin(vD*5.2-uT*7.); float edge=smoothstep(0.,.5,vD); float bt=1.+.10*uBeat*exp(-vD*.35);
        vec3 c=vC*(core*flow+mid+halo)*uThin*bt+vC*pulse*(core*1.5+mid*2.4+halo*4.); c+=vec3(1.,.97,.9)*core*.16*dot(vC,vec3(.33)); gl_FragColor=vec4(c*edge*(1.-uDim*.72),1.); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    // 오로라: 가장 짧은 길일 때 빛줄 위로 솟는 빛의 장막
    this.ap = new Float32Array(n * 3);
    const a = new THREE.BufferGeometry();
    a.setAttribute("position", new THREE.BufferAttribute(this.ap, 3));
    a.setAttribute("aCol", g.attributes.aCol);
    a.setAttribute("aSide", g.attributes.aSide);
    a.setAttribute("aD", g.attributes.aD);
    a.setIndex(idx);
    this.ag = a;
    this.au = { uT: this.u.uT, uE: { value: 0 }, uW: { value: -9 }, uCol: { value: col(TOKEN.hold) } };
    this.aurora = new THREE.Mesh(
      a,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: this.au,
        vertexShader: vs,
        fragmentShader: `varying float vS,vD; uniform float uT,uE,uW; uniform vec3 uCol;
      float n(float x){ return .5+.5*sin(x*7.3+sin(x*2.1+uT*1.3)*2.+uT*2.2); }
      void main(){ float h=(vS+1.)*.5; float st=.35+.65*n(vD*1.4)*n(vD*3.1+4.); float f=exp(-h*3.1)*(1.-h)*smoothstep(0.,.05,h+.02); float w=smoothstep(uW,uW-2.6,vD)*exp(-max(0.,uW-vD-3.)*.10); gl_FragColor=vec4(mix(uCol,vec3(.55,.75,1.),h*.7)*f*st*w*uE*2.3*smoothstep(.1,1.2,vD),1.); }`,
      }),
    );
    let last = 0;
    while (last < SEG && this.dd[last * 2 + 2] < 10.3) last += 1;
    a.setDrawRange(0, last * 6); // 판으로 솟는 구간은 장막이 한 줄로 겹쳐 값이 깨진다
    this.aurora.frustumCulled = false;
    this.aurora.visible = false;
  }
  drive(t, dt, x, on, color) {
    // 손가락의 지금 자리(용수철), 켜짐, 색을 적어 둔다
    if (this.on < 0.02 && on) {
      this.x = x;
      this.v = 0;
    }
    const steps = Math.max(1, Math.ceil(dt / 0.008)),
      h = Math.min(dt, 0.1) / steps;
    for (let i = 0; i < steps; i++) {
      this.v += ((x - this.x) * 420 - this.v * 27) * h;
      this.x += this.v * h;
    }
    this.on = damp(this.on, on ? 1 : 0, on ? 16 : 9, dt);
    this.c.lerp(color, 1 - Math.exp(-14 * dt));
    this.hist.push({ t, x: this.x, r: this.c.r * this.on, g: this.c.g * this.on, b: this.c.b * this.on });
    while (this.hist.length > 2 && this.hist[1].t < t - LEN / WAVE - 0.1) this.hist.shift();
  }
  shape(t, slack, energy) {
    const H = this.hist,
      tx = (this.slot - 1) * 0.16;
    let j = H.length - 1;
    const half = 0.36;
    for (let i = 0; i <= SEG; i++) {
      const d = this.dd[i * 2],
        tt = t - d / WAVE;
      while (j > 0 && H[j - 1].t > tt) j -= 1;
      const a = H[Math.max(0, j - 1)] || H[0],
        b = H[j] || a,
        k = b && a && b.t > a.t ? clamp((tt - a.t) / (b.t - a.t)) : 1;
      let x = 0,
        r = 0,
        g = 0,
        bl = 0;
      if (b) {
        x = lerp(a.x, b.x, k);
        r = lerp(a.r, b.r, k);
        g = lerp(a.g, b.g, k);
        bl = lerp(a.b, b.b, k);
      }
      const D0 = 10.55,
        R = 0.62;
      let y = 0.1,
        z = 0.35 - d;
      if (d > D0) {
        const ang = (d - D0) / R;
        if (ang < Math.PI / 2) {
          z = 0.35 - D0 - R * Math.sin(ang);
          y = 0.1 + R * (1 - Math.cos(ang));
        } else {
          z = 0.35 - D0 - R;
          y = 0.1 + R + (ang - Math.PI / 2) * R;
        }
      }
      x = lerp(x, tx, smooth(5.2, D0 + 0.2, d));
      x += slack * 0.1 * Math.sin(d * 1.9 - t * 1.3 + this.slot * 2) * smooth(0.6, 3, d);
      y += energy * 0.03 * Math.sin(d * 3.1 - t * 9 + this.slot) * smooth(0.5, 3, d) - slack * 0.03;
      const o = i * 6,
        w = half * (d > D0 ? 0.62 : 1);
      this.p[o] = x - w;
      this.p[o + 3] = x + w;
      this.p[o + 1] = this.p[o + 4] = y;
      this.p[o + 2] = this.p[o + 5] = z;
      this.k[o] = this.k[o + 3] = r;
      this.k[o + 1] = this.k[o + 4] = g;
      this.k[o + 2] = this.k[o + 5] = bl;
      if (this.aurora.visible) {
        this.ap[o] = this.ap[o + 3] = x;
        this.ap[o + 1] = y;
        this.ap[o + 4] = y + 2.1;
        this.ap[o + 2] = this.ap[o + 5] = z;
      }
    }
    this.g.attributes.position.needsUpdate = true;
    this.g.attributes.aCol.needsUpdate = true;
    if (this.aurora.visible) this.ag.attributes.position.needsUpdate = true;
  }
}

export class Stage {
  constructor(kit, bars = 60) {
    this.kit = kit;
    this.bars = bars;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x020506);
    this.scene.fog = new THREE.FogExp2(0x050c0f, 0.026);
    this.cam = new THREE.PerspectiveCamera(FOV, 2, 0.1, 80);
    this.rnd = rng(20261222);
    this.env = { bass: 0, hat: 0, ride: 0, comp: 0, chord: 0, beat: 0, vu: 0 };
    this.foot = [0, 0, 0, 0];
    this.level = 0;
    this.grow = 0;
    this.dim = 0;
    this.kick = 0;
    this.hit = 99;
    this.hitK = 0;
    this.keyC = col(KEY_COLOR.C);
    this.keyT = col(KEY_COLOR.C);
    this.keyA = col(KEY_COLOR.C);
    this.keyB = col(KEY_COLOR.C);
    this.keyR = 99;
    this.intro = 1;
    this.push = 0;
    this.sway = 0;
    this.fire = 0;
    /** 이은 순간의 번쩍임 세기. 1이 스파이크의 보통, 0.5가 약하게 */
    this.flare = 1;
    this.mirror = new THREE.Group();
    this.mirror.scale.y = -1;
    this.scene.add(this.mirror);
  }
  /** step: 토막 사이에 화면과 소리에 차례를 넘긴다. */
  async build(step) {
    const S = this.scene;
    // 악기: 저장소의 모델이다. 움직일 축만 남기고 합쳐 두었다
    this.bass = this.kit.model("upright_bass");
    this.bass.position.set(-4.05, 0, -5.0);
    this.bass.rotation.y = 0.42;
    this.bass.scale.setScalar(1.12);
    S.add(this.bass);
    this.strings = ["String1", "String2", "String3", "String4"].map((n) => this.bass.getObjectByName(n));
    this.strings.forEach((s) => {
      s.userData.x = s.position.x;
      s.userData.e = 0;
    });
    await step();
    this.drums = this.kit.model("jazz_drum_kit");
    this.drums.position.set(4.35, 0, -5.2);
    this.drums.rotation.y = -0.38;
    this.drums.scale.setScalar(1.28);
    S.add(this.drums);
    this.hat = this.drums.getObjectByName("HiHatPivot");
    this.ride = this.drums.getObjectByName("RidePivot");
    this.stickL = this.drums.getObjectByName("Stick-1");
    this.stickR = this.drums.getObjectByName("Stick1");
    this.hat.userData.y = this.hat.position.y;
    this.head = new THREE.Mesh(
      new THREE.CircleGeometry(0.27, 40),
      new THREE.MeshLambertMaterial({ map: drumTexture("C"), transparent: true }),
    );
    this.head.position.set(0, 0.34, 0.178);
    this.drums.add(this.head);
    await step();
    this.piano = this.kit.model("grand_piano");
    this.piano.position.set(-7.6, 0, -8.6);
    this.piano.rotation.y = 0.95;
    this.piano.scale.setScalar(1.25);
    S.add(this.piano);
    this.lid = this.piano.getObjectByName("LidHinge");
    this.amp = this.kit.model("tube_amp");
    this.amp.position.set(-5.55, 0, -4.35);
    this.amp.rotation.y = 0.5;
    this.amp.scale.setScalar(1.75);
    S.add(this.amp);
    this.vu = this.kit.model("vu_meter");
    this.vu.position.set(5.75, 0.0, -3.7);
    this.vu.rotation.y = -0.5;
    this.vu.scale.setScalar(3.4);
    S.add(this.vu);
    this.needle = this.vu.getObjectByName("Needle");
    this.lamps = [-1, 1].map((s) => {
      const l = this.kit.model("studio_light");
      l.position.set(s * 2.75, 0, -9.0);
      l.rotation.y = s < 0 ? 0 : Math.PI;
      l.scale.setScalar(1.55);
      S.add(l);
      return l;
    });
    S.add(
      shadows([
        [-4.05, -5.0, 1.5, 0.95, 0.42],
        [4.35, -5.15, 3.3, 1.9, -0.38],
        [-7.6, -8.6, 3.6, 4.2, 0.95],
        [-5.55, -4.35, 1.35, 1.0, 0.5],
        [5.75, -3.7, 1.25, 0.75, -0.5],
        [-2.75, -9, 0.95, 0.95, 0],
        [2.75, -9, 0.95, 0.95, 0],
      ]),
    );
    // 커튼: 무대 모델의 주름 하나를 가져와 좌우로 접히게 한다
    const fold = this.kit.model("studio_stage").children[0],
      fg = fold.geometry;
    this.foldO = fold.position;
    this.foldS = fold.scale.x;
    this.foldN = 46;
    const fm = new THREE.MeshStandardMaterial({ color: 0x1c5a50, roughness: 0.78, metalness: 0 });
    this.folds = new THREE.InstancedMesh(fg, fm, this.foldN);
    this.folds.frustumCulled = false;
    S.add(this.folds);
    this.open = 0.12;
    await step();
    this.lights();
    this.surfaces();
    await step();
    this.beams();
    this.parts = new Particles(1400);
    S.add(this.parts.points);
    this.label = labelTexture("C", KEY_COLOR.C);
    this.lpU.uLabel.value = this.label;
    return this;
  }
  lights() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight(0x9fd4cf, 0x1a120a, 0.34));
    const spot = (c, k, p, t, a, pen = 0.6) => {
      const l = new THREE.SpotLight(c, k, 0, a, pen, 0);
      l.position.set(...p);
      l.target.position.set(...t);
      S.add(l, l.target);
      l.userData.k = k;
      return l;
    };
    this.spBass = spot(0xffd9a0, 3.4, [-2.2, 6.2, -1.6], [-4.3, 0.9, -5.0], 0.3);
    this.spDrum = spot(0xffe2b8, 3.4, [2.6, 6.2, -1.8], [4.4, 0.5, -5.2], 0.34);
    this.spPiano = spot(0xffcf8a, 3.0, [-5.2, 6.5, -4.8], [-7.6, 0.8, -8.6], 0.36);
    this.spWash = spot(0xffffff, 1.4, [0, 6.6, -4.6], [0, 1.4, -11.2], 0.62, 0.9);
    this.rimL = new THREE.DirectionalLight(0xffffff, 0.7);
    this.rimL.position.set(-5, 3.2, -13);
    S.add(this.rimL);
    this.rimR = new THREE.DirectionalLight(0xffffff, 0.7);
    this.rimR.position.set(6, 3.0, -13);
    S.add(this.rimR);
    // 빛기둥
    const cone = (from, to, r, c) => {
      const a = new THREE.Vector3(...from),
        b = new THREE.Vector3(...to),
        h = a.distanceTo(b),
        g = new THREE.ConeGeometry(r, h, 40, 1, true);
      g.translate(0, -h / 2, 0);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          ...ADD,
          uniforms: { uC: { value: col(c) }, uK: { value: 0 }, uH: { value: h }, uT: { value: 0 } },
          vertexShader:
            "varying vec3 vN,vV; varying float vH; uniform float uH; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vH=-position.y/uH; gl_Position=projectionMatrix*mv; }",
          fragmentShader:
            "varying vec3 vN,vV; varying float vH; uniform vec3 uC; uniform float uK,uT; void main(){ float f=pow(abs(dot(vN,vV)),2.2); float a=f*smoothstep(1.,.15,vH)*smoothstep(0.,.08,vH); gl_FragColor=vec4(uC*a*uK*(.92+.08*sin(vH*30.-uT*1.5)),1.); }",
        }),
      );
      m.position.copy(a);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), b.clone().sub(a).normalize());
      this.scene.add(m);
      return m;
    };
    this.cones = [
      cone([-3.0, 5.4, -4.6], [-4.15, 0, -5.0], 1.25, "#ffd9a0"),
      cone([3.2, 5.4, -4.9], [4.4, 0, -5.2], 1.55, "#ffe2b8"),
      cone([-6.2, 5.8, -7.6], [-7.6, 0, -8.6], 1.9, "#ffcf8a"),
      cone([-1.9, 6.6, -10.4], [-0.7, 0, -8.2], 1.3, "#ffffff"),
      cone([1.9, 6.6, -10.4], [0.7, 0, -8.2], 1.3, "#ffffff"),
    ];
  }
  surfaces() {
    const S = this.scene;
    this.sh = {
      uT: { value: 0 },
      uKey: { value: this.keyC },
      uKeyA: { value: this.keyA },
      uKeyB: { value: this.keyB },
      uKeyR: { value: 99 },
      uFull: { value: 0 },
      uDim: { value: 0 },
      uHit: { value: 99 },
      uHitK: { value: 0 },
      uHitC: { value: new THREE.Color(1, 0.8, 0.5) },
      uGrow: { value: 0 },
    };
    // 바닥: 비치는 바닥. 아래에 뒤집어 둔 빛이 비친다
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 34),
      new THREE.MeshLambertMaterial({ color: 0x24140b, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -11);
    floor.renderOrder = -5;
    S.add(floor);
    // 건반이 그대로 이어지는 테이프. 흰 건반과 검은 건반의 줄이 바닥까지 간다
    const lane = document.createElement("canvas");
    lane.width = 2048;
    lane.height = 4;
    this.laneCtx = lane.getContext("2d");
    this.laneTex = new THREE.CanvasTexture(lane);
    this.laneTex.anisotropy = 8;
    this.laneTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tapeU = {
      ...this.sh,
      uFlow: { value: -4 },
      uEnd: { value: 999 },
      uWait: { value: 0 },
      uLane: { value: this.laneTex },
      uFoot: { value: new THREE.Vector4() },
      uLx: { value: new THREE.Vector3() },
      uTarget: { value: new THREE.Vector3(99, 99, 99) },
      uTargetK: { value: 0 },
    };
    const tape = new THREE.Mesh(
      new THREE.PlaneGeometry(KW + 0.16, 12.4),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.tapeU,
        vertexShader: V_WORLD,
        fragmentShader: `varying vec3 vW; uniform sampler2D uLane; uniform float uFlow,uEnd,uWait,uT,uDim,uHit,uHitK,uTargetK,uGrow,uFull; uniform vec3 uKey,uHitC,uLx,uTarget; uniform vec4 uFoot;
      float sq(float x){ return x*x; } void main(){ float x=vW.x,z=vW.z; vec3 L=texture2D(uLane,vec2(x/${KW.toFixed(2)}+.5,.5)).rgb; float far=smoothstep(-11.7,-6.5,z); float edge=smoothstep(${(KW / 2 + 0.07).toFixed(3)},${(KW / 2 + 0.03).toFixed(3)},abs(x));
        vec3 c=mix(vec3(.0105,.0125,.0130),vec3(.0022,.0028,.0034),L.r)+L.g*vec3(.012,.014,.014); c*=.55+.45*far;
        float e=(-z-${G.toFixed(2)})/${MPB.toFixed(2)}; float b=uFlow+e; float on=smoothstep(uEnd+.05,uEnd-.02,e); float w=max(.0005,fwidth(b)*1.1); float n=floor(b+.5); float dl=abs(b-n); float bar=step(mod(n+400.,4.),.5);
        float ln=smoothstep(w,0.,dl-.012*bar)*mix(.10,.85,bar); c+=mix(vec3(.6,.7,.7),vec3(1.,.82,.55),bar)*ln*far*on*(1.-uDim*.45+uWait*bar*1.3); c+=vec3(1.,.82,.55)*bar*exp(-dl*(7.-3.*uWait))*(.04+.16*uWait)*far*on;
        float past=smoothstep(uEnd-.02,uEnd+.05,e); float tail=past*smoothstep(uEnd+1.35,uEnd+1.25,e); float st=smoothstep(.42,.50,abs(fract((x*1.4+z*1.9))-.5)*2.); c=mix(c,vec3(.0012),past*.85); c+=vec3(1.,.70,.34)*st*tail*.34*far; c+=vec3(1.,.86,.6)*exp(-sq((e-uEnd)*9.))*1.1*far;
        float sg=floor((x+3.)/1.5); float sx=abs(mod(x+3.,1.5)-.75); float fv=sg<.5?uFoot.x:sg<1.5?uFoot.y:sg<2.5?uFoot.z:uFoot.w; float gd=length(max(vec2(sx,abs(z+${(G - 0.13).toFixed(2)}))-vec2(.67,.018+.092*smoothstep(.2,.7,fv)),0.)); float inl=step(abs(x),3.); vec3 gc=mix(vec3(1.,.80,.50),vec3(1.,.50,.40),uDim);
        c+=gc*inl*(smoothstep(.026,0.,gd)*(.09+fv*1.15)+exp(-gd*7.)*fv*.13); c+=gc*exp(-sq((z+${G.toFixed(2)})*30.))*.50;
        for(int i=0;i<3;i++){ float lx=i==0?uLx.x:i==1?uLx.y:uLx.z; float r=length(vec2(x-lx,z+${G.toFixed(2)})); c+=uHitC*exp(-sq((r-uHit*7.5)/(.10+uHit*.35)))*uHitK*.42; float tx=i==0?uTarget.x:i==1?uTarget.y:uTarget.z; float q=length(vec2(x-tx,z+${G.toFixed(2)})); c+=vec3(1.,.80,.48)*(exp(-sq((q-.20-.03*sin(uT*5.))*26.))*1.6+exp(-q*q*30.)*.35+exp(-sq((x-tx)*18.))*smoothstep(-${G.toFixed(2)},-.2,z)*.22)*uTargetK; }
        float rim=smoothstep(.05,.0,abs(abs(x)-${(KW / 2 + 0.02).toFixed(3)})); c+=mix(vec3(.95,.62,.30)*(.35+.25*uGrow),uKey*1.5,uFull*.85)*rim; c+=uKey*uFull*exp(-abs(abs(x)-3.)*5.)*.10*(1.-uDim);
        gl_FragColor=vec4(c,edge*.90*smoothstep(-11.9,-10.9,z)); }`,
      }),
    );
    tape.rotation.x = -Math.PI / 2;
    tape.position.set(0, 0.012, -5.6);
    tape.renderOrder = -4;
    S.add(tape);
    // 뒷벽: 나무살과 아래에서 올라오는 빛, LP 둘레의 빛무리
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(56, 11),
      new THREE.ShaderMaterial({
        uniforms: this.sh,
        vertexShader: V_WORLD,
        fragmentShader: `varying vec3 vW; uniform float uT,uDim,uHit,uHitK,uGrow,uKeyR,uFull; uniform vec3 uKeyA,uKeyB,uHitC;
      float sq(float x){ return x*x; } void main(){ float x=vW.x,y=vW.y; float kr=length(vec2(x,y-${LPY.toFixed(2)})); float ke=smoothstep(uKeyR,uKeyR-1.6,kr); vec3 uKey=mix(uKeyA,uKeyB,ke)*(1.+1.6*exp(-sq((kr-uKeyR+.6)*1.1))*step(.01,uKeyR)*step(uKeyR,20.)); float s=fract(x*2.3); float slat=smoothstep(.16,.24,s)*smoothstep(.86,.78,s); float rd=.62+.38*sin((s-.2)*4.6); vec3 base=mix(vec3(.010,.018,.020),vec3(.36,.17,.075)*rd,slat);
        float up=0.; for(int k=-3;k<=3;k++){ float dx=x-float(k)*6.1-sign(float(k))*1.2; if(k==0) continue; up+=exp(-dx*dx*.62)*exp(-max(0.,y-.1)*.62); } float r=length(vec2(x,y-${LPY.toFixed(2)})); float halo=exp(-max(0.,r-${LPR.toFixed(2)})*1.05);
        float top=exp(-sq((y-5.4)*.7)); float wv=exp(-sq((r-(uHit-.85)*9.)/.8))*uHitK*step(.85,uHit); vec3 c=base*(.05+up*(.35+.85*uGrow)*vec3(1.,.74,.45)+halo*uKey*(1.05+.75*uGrow)+top*.05+wv*uHitC*2.1); c+=uKey*halo*(.030+.045*uGrow); float an=atan(y-${LPY.toFixed(2)},x+1e-4); float ray=pow(.5+.5*sin(an*13.+uT*.55),5.)*.6+pow(.5+.5*sin(an*29.-uT*.9),9.)*.4; c+=uKey*ray*exp(-max(0.,kr-1.4)*.34)*smoothstep(1.3,2.0,kr)*uFull*(.10+.42*slat)*(1.-uDim); gl_FragColor=vec4(c*(1.-uDim*.55),1.); }`,
      }),
    );
    wall.position.set(0, 5.4, WALL);
    S.add(wall);
    // LP: 이 판이 새겨지는 곳
    this.lpU = { ...this.sh, uLabel: { value: null }, uRot: { value: 0 }, uLit: { value: 0.4 }, uProg: { value: 0 } };
    this.lp = new THREE.Group();
    this.lp.position.set(0, LPY, LPZ);
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(LPR * 2.5, LPR * 2.5),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: true,
        uniforms: this.lpU,
        vertexShader: "varying vec2 vP; void main(){ vP=(uv-.5)*2.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
        fragmentShader: LP_FRAG,
      }),
    );
    disc.renderOrder = 1;
    this.lp.add(disc);
    this.disc = disc;
    S.add(this.lp);
    this.grooves = new Grooves(this.bars, { width: 0.021, gain: 1.9 });
    this.grooves.mesh.position.z = 0.02;
    this.grooves.mesh.renderOrder = 2;
    this.lp.add(this.grooves.mesh);
    const lpm = new THREE.Mesh(disc.geometry, disc.material);
    lpm.position.copy(this.lp.position);
    lpm.renderOrder = -10;
    this.mirror.add(lpm);
    this.halo = glowSprite(col("#ffffff"), 9);
    this.halo.position.set(0, LPY, LPZ - 0.5);
    S.add(this.halo);
  }
  beams() {
    const S = this.scene;
    this.strands = [0, 1, 2].map((i) => new Strand(i));
    for (const s of this.strands) {
      s.mesh.renderOrder = 3;
      s.aurora.renderOrder = 3;
      S.add(s.mesh, s.aurora);
      const m = new THREE.Mesh(s.g, s.mat);
      m.frustumCulled = false;
      m.renderOrder = -9;
      this.mirror.add(m);
    }
    this.front = new THREE.Scene();
    this.signs = new Signs(this.front, this.mirror, G, MPB);
    this.shards = new Shards(this.rnd, [0, LPY, LPZ]);
    S.add(this.shards.mesh);
    this.flares = [0, 1, 2].map(() => {
      const f = glowSprite(col(TOKEN.brass2), 0.7);
      f.renderOrder = 7;
      S.add(f);
      return f;
    });
    // 가루: 빛기둥 속의 먼지
    const N = 260,
      g = new THREE.BufferGeometry(),
      p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      p[i * 3] = (this.rnd() - 0.5) * 17;
      p[i * 3 + 1] = this.rnd() * 4.6;
      p[i * 3 + 2] = -1.5 - this.rnd() * 10;
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    this.dustU = { uT: { value: 0 }, uPx: { value: 400 }, uC: { value: col("#ffdca8") } };
    const dust = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...ADD,
        uniforms: this.dustU,
        vertexShader:
          "uniform float uT,uPx; varying float vA; void main(){ vec3 p=position; p.x+=sin(uT*.21+p.y*3.)*.35; p.y=mod(p.y+uT*.05,4.6); p.z+=cos(uT*.17+p.x)*.2; vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=uPx*.018/max(.5,-mv.z); vA=.10+.10*sin(uT*1.3+position.x*17.); }",
        fragmentShader:
          "varying float vA; uniform vec3 uC; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(uC*vA*exp(-d*d*18.),1.); }",
      }),
    );
    dust.frustumCulled = false;
    S.add(dust);
    this.dust = dust;
  }
  // ── 배치: 건반 윗모서리와 무대 앞모서리가 늘 맞물리게 카메라 거리를 푼다 ──
  layout({ W, H, strip, kbLeft, kbWidth, keys }) {
    this.W = W;
    this.H = H;
    this.strip = strip;
    this.keyX = new Map();
    for (const k of keys) this.keyX.set(k.midi, ((k.x - kbLeft) / kbWidth - 0.5) * KW);
    this.offX = ((kbLeft + kbWidth / 2 - W / 2) / kbWidth) * KW;
    this.spanX = (W / kbWidth) * KW;
    const c = this.laneCtx,
      w = 2048;
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, 4);
    const ww = w / 17;
    let i = 0;
    for (const k of keys) {
      const x = ((k.x - kbLeft) / kbWidth) * w;
      if (k.black) {
        c.fillStyle = "#f00";
        c.fillRect(x - ww * 0.3, 0, ww * 0.6, 4);
      } else {
        c.fillStyle = "#0f0";
        c.fillRect((i + 1) * ww - 1.5, 0, 3, 4);
        i += 1;
      }
    }
    this.laneTex.needsUpdate = true;
  }
  camera() {
    const asp = this.W / this.strip,
      kick = this.kick,
      fov = FOV + kick * 2.6,
      half = THREE.MathUtils.degToRad(fov / 2),
      D = this.spanX / (2 * Math.tan(half) * asp),
      hz = HORIZON + this.grow * 0.02,
      phi = Math.atan(hz * Math.tan(half)),
      r = D / Math.cos(half);
    const y = r * Math.sin(phi + half),
      z = r * Math.cos(phi + half),
      p = new THREE.Vector3(0, y, z),
      q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-phi, 0, 0));
    this.cam.fov = fov;
    this.cam.aspect = asp;
    this.cam.near = 0.1;
    this.cam.far = 80;
    if (this.intro < 1) {
      const k = easeInOut(this.intro),
        a = new THREE.Vector3(0, LPY, LPZ + 1.15),
        qa = new THREE.Quaternion();
      p.lerpVectors(a, p, k);
      p.y += Math.sin(k * Math.PI) * 0.5;
      q.slerpQuaternions(qa, q, smooth(0.2, 1, k));
    }
    this.cam.position.copy(p);
    this.cam.quaternion.copy(q);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld(true);
    this.D = D;
  }
  setBars(n) {
    if (n === this.bars) return;
    this.bars = n;
    const o = this.grooves;
    this.lp.remove(o.mesh);
    o.dispose();
    this.grooves = new Grooves(n, { width: 0.021, gain: 1.9 });
    this.grooves.mesh.position.z = 0.02;
    this.grooves.mesh.renderOrder = 2;
    this.lp.add(this.grooves.mesh);
  }
  // ── 조: 이름표는 바로, 빛은 LP에서 번져 나가며 바뀐다 ──
  key(name, now = null) {
    if (this.keyName === name) return;
    this.keyName = name;
    this.keyT = col(KEY_COLOR[name]);
    if (now === null) {
      this.keyC.copy(this.keyT);
      this.keyA.copy(this.keyT);
      this.keyB.copy(this.keyT);
      this.keyR = 99;
    } else {
      this.keyA.copy(this.keyB);
      this.keyB.copy(this.keyT);
      this.keyR = 0.9;
    }
    const old = this.label;
    this.label = labelTexture(name, KEY_COLOR[name]);
    this.lpU.uLabel.value = this.label;
    if (old) old.dispose();
    this.head.material.map.dispose();
    this.head.material.map = drumTexture(name);
  }
  reset() {
    this.signs.reset();
    Object.assign(this, {
      level: 0,
      grow: 0,
      open: 0.4,
      dim: 0,
      wait: 0,
      target: null,
      moved: null,
      heldAt: 0,
      aur: 0,
      hit: 99,
      hitK: 0,
      kick: 0,
      flash: 0,
      spin: 0,
      foot: [0, 0, 0, 0],
      raw: null,
      slip: 0,
      flow: -4,
      keyName: null,
      lastBeat: null,
    });
    for (const k in this.env) this.env[k] = 0;
    for (const t of this.strands) {
      t.hist = [];
      t.on = 0;
      t.v = 0;
      t.pulse = undefined;
      t.u.uPulse.value = -99;
      t.aurora.visible = false;
    }
    this.shards.mesh.visible = false;
    this.parts.a.aTime.array.fill(-99);
    this.parts.dirty = true;
  }
  // 화질 단계마다 끄는 것. 뜻을 나르는 것(유리판, 빛줄, 등, 고리)은 어느 단계에서도 끄지 않는다
  features(level) {
    const on = level >= 1;
    this.mirror.visible = on;
    this.dust.visible = on;
    this.cones.forEach((c, i) => (c.visible = on || i < 2));
    this.density = [0.4, 0.7, 1, 1][level];
  }
  // ── 사건 → 연출 ──
  cue(c, now) {
    const e = this.env,
      d = this.density ?? 1;
    if (c.type === "bass") {
      e.bass = 1;
      e.vu = Math.max(e.vu, 0.55);
      this.strings[clamp(3 - Math.floor((c.midi - 40) / 5), 0, 3)].userData.e = 1;
      this.beat(c.beat);
    } else if (c.type === "hat") {
      e.hat = 1;
      e.vu = Math.max(e.vu, 0.5);
    } else if (c.type === "ride") e.ride = 1;
    else if (c.type === "comp") e.comp = 1;
    else if (c.type === "count") this.beat(c.index);
    else if (c.type === "chord") {
      e.chord = (c.kind === "revoice" ? 0.5 : 1) * this.flare;
      e.vu = 1;
      if (c.kind === "revoice") {
        this.strands.forEach((t) => {
          t.pulse = 0;
          t.u.uPulse.value = 0;
          t.u.uPulseK.value = 0.6;
        });
        this.hit = 0;
        this.hitK = 0.35;
        this.hitC = col(TOKEN.rest, 0.8);
      }
    } else if (c.type === "catch") {
      const tint = [0, 1, 2].map((i) =>
          i === 0 ? col(TOKEN.root, 1.4) : c.first ? col(TOKEN.rest, 1.1) : c.held[i] ? col(TOKEN.hold, 1.5) : col(TOKEN.move, 1.5),
        ),
        at = this.signs.open(c.occurrence, now),
        xs = c.hand.map((m) => this.keyX.get(m));
      this.target = null;
      this.moved = c.first ? null : c.held;
      this.heldAt = now;
      this.hit = 0;
      const m = (this.calm ? 0.4 : 1) * this.flare;
      this.hitK = (c.onTime ? 1 : 0.5) * (this.calm ? 0.15 : 1) * this.flare;
      this.hitC = c.shortest
        ? col(TOKEN.hold, 1.1).lerp(col(TOKEN.brass2), 0.35)
        : col(c.onTime ? TOKEN.brass : TOKEN.rest, c.onTime ? 1 : 0.7);
      this.kick = (!c.onTime ? 0.25 : c.shortest ? 0.9 : 0.6) * (0.4 + 0.6 * this.flare);
      this.tapeU.uLx.value.set(...xs);
      this.strands.forEach((t) => {
        t.pulse = 0;
        t.u.uPulse.value = 0;
        t.u.uPulseK.value = (c.onTime ? 1.5 : 0.6) * m;
      });
      if (c.shortest) this.aur = now;
      if (c.onTime && !this.calm) {
        if (at) this.shards.fire(at, tint, (c.shortest ? 1.15 : 0.85) * (0.4 + 0.6 * this.flare));
        xs.forEach((x, i) =>
          this.parts.burst(now, [x, 0.15, -G], tint[i], Math.round((c.shortest ? 30 : 18) * d), 1.5, 2.3, 0.9, 0.05, this.rnd),
        );
      }
    } else if (c.type === "miss") {
      this.target = c.suggested.map((m) => this.keyX.get(m));
      this.kick = -0.5;
      this.signs.shake(c.occurrence, now);
    } else if (c.type === "key") this.key(c.key, now);
    else if (c.type === "stage" && c.to > c.from) {
      this.flash = 0.055 * this.flare;
      this.kick = 1.5;
      const pal = [col(TOKEN.brass, 1.5), col(TOKEN.brass2, 1.3), this.keyT.clone().multiplyScalar(1.4)];
      for (let k = 0; k < 150 * d; k++) {
        const s = this.rnd() < 0.5 ? -1 : 1;
        this.parts.emit(
          now,
          [s * (2.2 + this.rnd() * 3.5), 3.4 + this.rnd() * 1.6, -4 - this.rnd() * 5],
          [-s * this.rnd() * 1.4, 0.6 + this.rnd(), 1.2 * this.rnd()],
          pal[Math.floor(this.rnd() * 3)],
          1.6 + this.rnd() * 1.6,
          0.05,
        );
      }
    }
  }
  // 건반을 누르거나 옮길 때마다 그 자리에서 불씨가 튄다
  touch(m, now) {
    const x = this.keyX.get(m);
    if (x === undefined || this.calm || now - (this.touchAt ?? -9) < 0.05) return;
    this.touchAt = now;
    this.parts.burst(
      now,
      [x, 0.06, -0.06],
      (this.tc ??= col(TOKEN.brass2, 1.3)),
      Math.round(9 * (this.density ?? 1)),
      0.6,
      1.7,
      0.55,
      0.036,
      this.rnd,
    );
  }
  beat(i) {
    if (this.calm) return;
    this.env.beat = 1;
    this.foot[((i % 4) + 4) % 4] = 0.95;
  }
  // ── 매 프레임. v: { view, fingers, beatSec, combo, level, segs } ──
  update(now, dt, v) {
    const { view } = v,
      e = this.env,
      T = now,
      run = view.beat !== null,
      fall = (k, r) => {
        e[k] *= Math.exp(-r * dt);
      };
    fall("bass", 5);
    fall("hat", 9);
    fall("ride", 3.2);
    fall("comp", 4);
    fall("chord", 2.4);
    fall("beat", 6);
    fall("vu", 3.4);
    this.level = v.level;
    const n = v.combo;
    this.grow = damp(
      this.grow,
      n < 5 ? lerp(0.14, 0.36, n / 5) : n < 10 ? lerp(0.44, 0.66, (n - 5) / 5) : n < 20 ? lerp(0.74, 0.86, (n - 10) / 10) : 1,
      2.2,
      dt,
    );
    this.dim = damp(this.dim, view.waiting ? 1 : 0, view.waiting ? 7 : 5, dt);
    this.wait = this.dim;
    this.kick *= Math.exp(-5.5 * dt);
    this.flash *= Math.exp(-7 * dt);
    if (this.calm) {
      this.kick = 0;
      this.flash = 0;
    }
    this.hit += dt;
    this.keyC.lerp(this.keyT, 1 - Math.exp(-2.4 * dt));
    if (this.keyR < 40) this.keyR += dt * 11;
    if (this.intro < 1) this.intro = Math.min(1, this.intro + dt / 2.1);
    // 흐르는 박. 되감길 때는 제자리로 미끄러진다
    if (this.raw !== null && Math.abs(view.flow - this.raw - (run ? dt / v.beatSec : 0)) > 0.12) this.slip = this.flow - view.flow;
    this.raw = view.flow;
    this.slip *= Math.exp(-7.5 * dt);
    if (Math.abs(this.slip) < 0.002) this.slip = 0;
    this.flow = view.flow + this.slip;
    const sh = this.sh;
    sh.uT.value = T;
    sh.uDim.value = this.dim;
    sh.uHit.value = this.hit;
    sh.uHitK.value = this.hitK * Math.exp(-this.hit * 1.5);
    if (this.hitC) sh.uHitC.value.copy(this.hitC);
    sh.uGrow.value = this.grow;
    sh.uKeyR.value = this.keyR;
    this.full = damp(this.full ?? 0, this.level >= 3 ? 1 : 0, 2.4, dt);
    sh.uFull.value = this.full * (0.8 + 0.2 * e.beat);
    const t = this.tapeU;
    t.uFlow.value = this.flow;
    t.uEnd.value = view.endAway - this.slip;
    t.uWait.value = this.wait;
    for (let i = 0; i < 4; i++) {
      const b = view.beat;
      this.foot[i] =
        b === null || i > b ? damp(this.foot[i], 0, 14, dt) : i === b ? damp(this.foot[i], 0.72, 5, dt) : damp(this.foot[i], 0.22, 9, dt);
    }
    t.uFoot.value.set(...this.foot);
    t.uTargetK.value = damp(t.uTargetK.value, this.target ? 1 : 0, 9, dt);
    if (this.target) t.uTarget.value.set(...this.target);
    this.signs.update(now, dt, this.strip < 300 ? view.signs.slice(0, 2) : view.signs, {
      ppm: (y, z) => this.toScreen(1, y, z).x - this.toScreen(0, y, z).x,
      park: parked,
      beatSec: v.beatSec,
      pulse: e.beat,
      still: !run,
      calm: this.calm,
      flare: this.flare,
    });
    this.shards.update(dt);
    // 빛줄: 쉬는 색은 크림색, 이은 뒤 2~3초만 뜻이 있는 색
    const fs = [...v.fingers].sort((a, b) => a.midi - b.midi),
      hot = this.heldAt ? 1 - smooth(1.6, 3.0, now - this.heldAt) : 0,
      C = (this.C ??= {
        root: col(TOKEN.root, 1.0),
        rest: col(TOKEN.rest, 0.55),
        hold: col(TOKEN.hold, 1.3),
        move: col(TOKEN.move, 1.35),
        softHold: col(TOKEN.hold, 0.7),
        softMove: col(TOKEN.move, 0.7),
      });
    this.strands.forEach((s, i) => {
      const f = v.fingers.find((q) => q.id === i + 1),
        order = f ? fs.indexOf(f) : i;
      let c = order === 0 ? C.root : C.rest;
      if (order > 0 && this.moved && hot > 0)
        c = C.rest.clone().lerp(this.calm ? (this.moved[order] ? C.softHold : C.softMove) : this.moved[order] ? C.hold : C.move, hot);
      s.drive(now, dt, f ? this.keyX.get(f.midi) : s.x, !!f, c);
      if (s.pulse !== undefined) {
        s.pulse += dt * WAVE * 1.25;
        s.u.uPulse.value = s.pulse;
      }
      s.u.uT.value = T;
      s.u.uDim.value = this.dim;
      s.u.uBeat.value = e.beat;
      const ae = this.aur && order > 0 ? now - this.aur : 99;
      s.aurora.visible = ae < 3;
      s.au.uE.value =
        ae < 3 ? smooth(0, this.calm ? 0.5 : 0.12, ae) * (1 - smooth(1.1, 3, ae)) * (this.calm ? 0.5 : 1) * (0.3 + 0.7 * this.flare) : 0;
      s.au.uW.value = this.calm ? 99 : ae * WAVE;
      s.au.uCol.value.copy(this.moved && this.moved[order] ? C.hold : C.move);
      s.shape(now, this.dim, this.calm ? 0 : 0.35 + this.grow * 0.65);
      const fl = this.flares[i];
      fl.position.set(s.x, 0.12, -0.02);
      fl.material.uniforms.uC.value.copy(s.c);
      fl.material.uniforms.uK.value = s.on * (0.3 + 0.25 * e.beat) * (1 - this.dim * 0.5);
      fl.scale.setScalar(0.8 + 0.25 * e.beat);
    });
    // LP와 커튼. 커튼은 콤보 하나마다 조금씩 열린다
    const bar = Math.max(0, this.flow / 4);
    this.spin += dt * (run ? lerp(1.25, 0.25, this.dim) : 0.2);
    this.lpU.uRot.value = -this.spin;
    this.lpU.uLit.value = 0.5 + 0.55 * this.grow + 0.25 * e.chord;
    if (v.segs) this.grooves.set(v.segs, { R: LPR, rIn: 0.42, rOut: 0.95 });
    this.grooves.u.uNow.value = bar;
    this.grooves.mesh.rotation.z = -(bar / view.totalBars) * Math.PI * 2;
    this.grooves.u.uGain.value = 1.9 * (1 - this.dim * 0.5);
    this.halo.material.uniforms.uC.value.copy(this.keyC);
    this.halo.material.uniforms.uK.value = (0.05 + 0.16 * this.grow + 0.05 * e.chord) * (1 - this.dim * 0.6);
    const want = n < 5 ? lerp(0.4, 0.66, n / 5) : n < 10 ? lerp(0.7, 1, (n - 5) / 5) : 1;
    this.open = damp(this.open, want, 1.7, dt);
    const M = (this.M ??= new THREE.Matrix4()),
      half = this.foldN / 2,
      fk = this.foldS,
      fo = this.foldO,
      P = (this.P ??= new THREE.Vector3()),
      R0 = (this.R0 ??= new THREE.Quaternion()),
      S0 = (this.S0 ??= new THREE.Vector3(1.18 * fk, 1.68 * fk, 1.35 * fk));
    for (let i = 0; i < this.foldN; i++) {
      const s = i < half ? -1 : 1,
        k = i < half ? i : i - half,
        u = k / (half - 1),
        inner = lerp(0.02, 2.05, this.open),
        x = s * (inner + u * lerp(2.75, 1.05, this.open)),
        z = -10.86 + Math.sin(k * 2.4) * 0.1 + Math.sin(T * 0.7 + k * 0.6 + s) * 0.012;
      M.compose(P.set(x + fo.x * 1.18, 1.98 + fo.y * 1.68, z + fo.z * 1.35), R0, S0);
      this.folds.setMatrixAt(i, M);
    }
    this.folds.instanceMatrix.needsUpdate = true;
    // 악기
    this.bass.rotation.z = Math.sin(T * 1.2) * 0.012 + e.bass * 0.012;
    for (const s of this.strings) {
      s.userData.e *= Math.exp(-3.6 * dt);
      s.position.x = s.userData.x + Math.sin(T * 175) * 0.0055 * s.userData.e;
      s.scale.x = 1 + s.userData.e * 4.5;
    }
    this.hat.position.y = this.hat.userData.y + 0.02 - 0.026 * e.hat;
    this.hat.rotation.z = 0.02 * Math.sin(T * 26) * e.hat;
    this.ride.rotation.set(0.12 + Math.sin(T * 13) * 0.1 * e.ride, 0, -0.1 + Math.cos(T * 11) * 0.07 * e.ride);
    this.stickR.rotation.x = -0.1 + 0.42 * e.ride;
    this.stickL.rotation.x = -0.12 + 0.36 * e.hat;
    this.lid.rotation.z = damp(this.lid.rotation.z, this.level >= 2 ? 0.62 : 0.05, 2.0, dt);
    this.needle.rotation.z = lerp(0.62, -0.72, clamp(e.vu * (0.55 + 0.45 * this.grow) + 0.04 * Math.sin(T * 21) * e.vu)) - 0.55;
    const am = this.kit.material("Tube orange");
    if (am) am.emissive.setRGB(2.4, 0.7, 0.1).multiplyScalar(0.35 + 0.9 * e.bass + 0.5 * this.grow);
    this.lamps.forEach((l) => {
      l.getObjectByName("LampHead").rotation.z = lerp(0.05, 0.55, this.grow);
    });
    const dif = this.kit.material("Ivory");
    if (dif) dif.emissive.setRGB(1.0, 0.72, 0.38).multiplyScalar(0.05 + 0.25 * this.grow);
    const D = 1 - this.dim * 0.62,
      g = this.grow;
    this.spBass.intensity = (2.2 + 1.5 * g + 1.3 * e.bass) * D;
    this.spDrum.intensity = (this.level >= 1 ? 3.0 + 1.2 * e.ride : 1.1 + 0.9 * e.hat) * D;
    this.spPiano.intensity = damp(this.spPiano.intensity, this.level >= 2 ? 3.6 + 1.6 * e.comp : 0.35, 4, dt);
    this.spWash.color.copy(this.keyC).lerp((this.warm ??= new THREE.Color(1, 0.9, 0.75)), 0.35);
    this.spWash.intensity = (0.75 + 0.7 * g + 0.45 * e.chord) * D;
    for (const r of [this.rimL, this.rimR]) {
      r.color.copy(this.keyC);
      r.intensity = (0.5 + 0.35 * g) * D;
    }
    const ck = [
      0.15 + 0.1 * e.bass,
      this.level >= 1 ? 0.19 + 0.08 * e.ride : 0.04 + 0.05 * e.hat,
      this.level >= 2 ? 0.17 + 0.1 * e.comp : 0.0,
      0.04 + 0.16 * g + 0.3 * this.full,
      0.04 + 0.16 * g + 0.3 * this.full,
    ];
    this.cones.forEach((c, i) => {
      const u = c.material.uniforms;
      u.uK.value = damp(u.uK.value, ck[i] * D, 8, dt);
      u.uT.value = T;
      if (i > 2) u.uC.value.copy(this.keyC);
    });
    const b = run ? Math.floor(view.flow) : null;
    if (this.level >= 3 && b !== null && b !== this.lastBeat && !view.waiting && !this.calm)
      this.parts.burst(
        now,
        [(b % 2 ? 1 : -1) * 2.4, 2.6, -10.2],
        (this.kb ??= new THREE.Color()).copy(this.keyT).multiplyScalar(1.6),
        Math.round(26 * (this.density ?? 1)),
        2.2,
        1.6,
        1.3,
        0.06,
        this.rnd,
      );
    this.lastBeat = b;
    const px = this.strip * 2.2 * (this.pxr || 1);
    this.parts.update(now);
    this.parts.u.uPx.value = px;
    this.dustU.uT.value = T;
    this.dustU.uPx.value = px;
    this.camera();
  }
  dispose() {
    const geos = new Set(),
      mats = new Set(),
      texs = new Set([this.label, this.laneTex, this.head?.material.map]);
    for (const root of [this.scene, this.front])
      root?.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) mats.add(o.material);
        if (o.isInstancedMesh) o.dispose();
      });
    for (const m of mats) {
      for (const u of Object.values(m.uniforms ?? {})) if (u?.value?.isTexture) texs.add(u.value);
      m.dispose();
    }
    for (const g of geos) g.dispose();
    for (const t of texs) t?.dispose();
    this.scene.clear();
    this.front?.clear();
  }
  // 무대의 한 점이 화면의 어디에 찍히나(CSS px)
  toScreen(x, y, z) {
    const p = (this.tmp ??= new THREE.Vector3()).set(x, y, z).project(this.cam);
    return { x: ((p.x + 1) / 2) * this.W, y: ((1 - p.y) / 2) * this.strip };
  }
}
export const LP_FRAG = `varying vec2 vP; uniform sampler2D uLabel; uniform float uRot,uLit,uT,uDim,uGrow,uHit,uHitK,uProg; uniform vec3 uKey,uHitC;
  float sq(float x){ return x*x; } void main(){ float r=length(vP); if(r>1.24) discard; float a=r<.002?0.:atan(vP.y,vP.x); vec3 c=vec3(0.); float al=0.;
    if(r<1.){ al=1.; float gr=.5+.5*sin(r*330.); float band=.55+.45*sin(r*23.+1.); float h=pow(abs(cos(a-.72)),18.)+.75*pow(abs(cos(a+1.05)),30.)+.35*pow(abs(cos(a-.05)),60.);
      c=vec3(.0055,.0070,.0075)+mix(vec3(.30,.34,.36),uKey,.45)*h*(.30+.70*gr)*band*.30*(.45+uLit)*smoothstep(.34,.40,r)*smoothstep(1.,.965,r); c+=uKey*exp(-sq((r-.985)*60.))*(.5+uLit*1.5); c+=uKey*.012*(.3+uLit);
      if(r<.345){ float cs=cos(uRot),sn=sin(uRot); vec2 q=mat2(cs,-sn,sn,cs)*vP/.69+.5; vec3 lb=texture2D(uLabel,q).rgb; c=mix(c,lb*(.16+.42*uLit)*(.86+.22*h),smoothstep(.345,.335,r)); } }
    float gl=exp(-max(0.,r-1.)*11.)*step(1.,r); c+=uKey*gl*(.10+.55*uLit)*(1.-uDim*.6); al=max(al,0.);
    float wv=exp(-sq((r-(uHit-.95)*2.2)/.10))*uHitK*step(.95,uHit)*step(r,1.2); c+=uHitC*wv*.9; gl_FragColor=vec4(c*(1.-uDim*.35),max(al,gl*.0)); }`;
