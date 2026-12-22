// 유리판: 다가오는 코드 이름. 번짐과 마무리가 끝난 화면 위에 맨 나중에 그린다. 그래서 어떤 빛도 이름을 덮지 못한다.
// 맨 앞의 것은 문까지의 거리가 남은 박이다. 테는 색기가 없고, 붉은색은 놓침에만 쓴다
import * as THREE from "three";
import { col, drawName, TOKEN } from "./parts.js";
import { clamp, damp, easeOut, smooth } from "./time.js";
const TW = 704,
  TH = 400,
  MW = 2.28,
  MH = MW * (TH / TW); // 글자 그림의 크기(점)와 무대에서의 크기(m)
const VERT = "varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }";
const FRAG = `varying vec2 vU; uniform sampler2D uText; uniform vec3 uC; uniform float uGlow,uOpen,uMiss,uFade,uT,uNear,uTag,uFlare;
  float box(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
  vec2 hh(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5); }
  // 금: 가장 가까운 조각의 번호와 이웃 조각까지의 틈
  vec3 piece(vec2 p){ vec2 g=floor(p),f=fract(p),id=vec2(0.); float a=9.,b=9.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)); vec2 r=o+hh(g+o)-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=g+o; } else if(d<b) b=d; } return vec3(id,sqrt(b)-sqrt(a)); }
  float sq(float x){ return x*x; }
  void main(){ vec2 p=(vU-.5)*vec2(3.3,2.3); vec2 q=p-vec2(0.,-.16); float d=box(q,vec2(1.12,.45),.12); if(uTag>.5) d=min(d,box(p-vec2(-.76,.42),vec2(.33,.17),.08));
    float inside=smoothstep(.012,-.012,d); float per=abs(q.y)/.45>abs(q.x)/1.12?q.x:q.y; float dash=mix(1.,smoothstep(-.12,.12,cos(per*25.)+.25),uMiss);
    // 테의 밝기는 번짐 문턱(0.80) 아래에 둔다. 가는 줄이 문턱을 넘으면 움직일 때마다 번짐이 깜박인다. 둘레의 빛무리는 여기서 직접 그린다
    float line=exp(-d*d*1900.)*dash, glow=(exp(-abs(d)*16.)*.55+exp(-abs(d)*4.6)*.30)*mix(1.,.16,inside)*mix(1.,.42,uMiss)*smoothstep(.50,.16,d);
    vec2 tu=p/vec2(${MW.toFixed(3)},${MH.toFixed(4)})+.5; vec4 tt=(tu.x>0.&&tu.x<1.&&tu.y>0.&&tu.y<1.)?texture2D(uText,tu):vec4(0.); float tx=tt.a;
    vec3 C=mix(uC,vec3(1.35,.24,.14),uMiss); float scan=.5+.5*sin(q.y*70.-uT*3.); float sheen=exp(-sq((q.x*.8+q.y-1.4*sin(uT*.35))*2.2))*.10;
    vec3 H=C*mix(vec3(1.,.74,.46),vec3(1.),uMiss);      // 청록 벽 위에서 연둣빛으로 뜨지 않게 둘레의 빛은 테보다 붉게 둔다
    vec3 c=C*line*(.38+uGlow*.36)+H*glow*(.10+uGlow*.40)+vec3(.40,.85,.90)*inside*(.010+.010*scan*uGlow)+vec3(.8,1.,1.)*inside*sheen*uGlow*.6+vec3(1.,.957,.875)*tx*(.66+.04*uGlow);
    float a=max(inside*mix(.90,.97,uNear),tx*.95); float cut=1.,crack=0.; if(uOpen>0.){ vec3 pc=piece(q*4.6); vec2 rnd=hh(pc.xy+3.7); float r=length((pc.xy+.5)/4.6*vec2(1.,1.6)); cut=1.-step(.16+r*.30+rnd.x*.16,uOpen); crack=smoothstep(.07,.0,pc.z)*smoothstep(0.,.10,uOpen)*inside; }
    c+=C*crack*.85*uFlare;
    #ifdef FRONT
    c=pow(clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.),vec3(1./2.2));
    #endif
    gl_FragColor=vec4(c*cut*uFade,a*cut*uFade); }`;
class Sign {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = TW;
    this.canvas.height = TH;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.anisotropy = 4;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.u = {
      uText: { value: this.tex },
      uC: { value: col(TOKEN.brass2) },
      uGlow: { value: 0.2 },
      uOpen: { value: 0 },
      uMiss: { value: 0 },
      uFade: { value: 0 },
      uT: { value: 0 },
      uNear: { value: 0 },
      uTag: { value: 0 },
      uFlare: { value: 1 },
    };
    const mat = (defines) =>
      new THREE.ShaderMaterial({
        defines,
        transparent: true,
        depthTest: !defines.FRONT,
        depthWrite: false,
        side: THREE.DoubleSide,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: this.u,
        vertexShader: VERT,
        fragmentShader: FRAG,
      });
    const g = new THREE.PlaneGeometry(3.3, 2.3);
    this.mesh = new THREE.Mesh(g, mat({ FRONT: 1 }));
    this.mir = new THREE.Mesh(g, mat({}));
    this.mir.renderOrder = -8;
    this.mesh.visible = this.mir.visible = false;
    this.occ = 0;
  }
  write(name, tag) {
    const x = this.canvas.getContext("2d"),
      k = TW / MW;
    x.clearRect(0, 0, TW, TH);
    x.fillStyle = "#fff";
    const cy = TH / 2 + 0.16 * k;
    let size = 212;
    x.save();
    x.globalAlpha = 0;
    while (drawName(x, name, 0, 0, size, "left") > 604 && size > 90) size -= 6;
    x.restore();
    drawName(x, name, TW / 2, cy + size * 0.34, size);
    if (tag) {
      x.font = "800 " + Math.round(0.215 * k) + "px 'Apple SD Gothic Neo','Noto Sans KR',sans-serif";
      const m = tag.match(/^([A-G])(♭?)(조)$/),
        px = TW / 2 - 0.76 * k,
        py = TH / 2 - 0.42 * k + 0.075 * k;
      x.textAlign = "left";
      const parts = [m[1], m[2], m[3]].filter(Boolean),
        w = parts.map((s) => (s === "♭" ? 0.1 * k : x.measureText(s).width));
      let at = px - w.reduce((a, b) => a + b, 0) / 2;
      parts.forEach((s, i) => {
        x.fillText(s, at, py);
        at += w[i];
      });
    }
    this.tex.needsUpdate = true;
  }
}
export class Signs {
  constructor(scene, mirror, G, MPB) {
    this.G = G;
    this.MPB = MPB;
    this.pool = Array.from({ length: 5 }, () => new Sign());
    for (const s of this.pool) {
      scene.add(s.mesh);
      mirror.add(s.mir);
    }
  }
  reset() {
    for (const s of this.pool) {
      s.occ = 0;
      s.openAt = 0;
      s.shakeAt = 0;
      s.mesh.visible = s.mir.visible = false;
    }
  }
  find(occ) {
    return this.pool.find((s) => s.occ === occ);
  }
  open(occ, now) {
    const s = this.find(occ);
    if (s) {
      s.openAt = now;
      return s.mesh.position;
    }
    return null;
  }
  shake(occ, now) {
    const s = this.find(occ);
    if (s) s.shakeAt = now;
  }
  // list: stageView의 signs. park: 멀리 있는 것이 서서 기다리는 자리(박)
  update(now, dt, list, { ppm, park, beatSec, pulse, still, calm, flare }) {
    const used = new Set(list.map((s) => s.occurrence));
    for (const s of this.pool)
      if (s.occ && !used.has(s.occ) && !(s.openAt && now - s.openAt < 0.7)) {
        s.occ = 0;
        s.mesh.visible = s.mir.visible = false;
      }
    list.forEach((v, order) => {
      let s = this.find(v.occurrence);
      if (!s) {
        s = this.pool.find((q) => !q.occ);
        if (!s) return;
        Object.assign(s, {
          occ: v.occurrence,
          openAt: 0,
          shakeAt: 0,
          z: null,
          x: null,
          y: null,
          inkAt: still ? now : now + 1.4 * beatSec,
          inked: false,
          slip: 0,
        });
        s.u.uFade.value = 0;
        s.u.uMiss.value = 0;
        s.u.uNear.value = 0;
      }
      if (!s.inked && now >= s.inkAt) {
        s.inked = true;
        s.write(v.name, v.opensKey ? v.key + "조" : "");
        s.u.uTag.value = v.opensKey ? 1 : 0;
      }
      const z = -this.G - park(v.away, order) * this.MPB;
      if (s.z === null) s.z = z;
      const jump = z - s.target;
      if (s.target !== undefined && s.target !== null && Math.abs(jump) > 0.12) s.slip = s.z - z;
      s.target = z; // 뒤로 밀리거나 되감길 때는 제자리로 미끄러진다
      s.slip *= Math.exp(-7.5 * dt);
      if (Math.abs(s.slip) < 0.002) s.slip = 0;
      s.z = z + s.slip;
      s.order = order;
      s.state = v.state;
    });
    // 뒤의 이름은 앞 유리판의 오른쪽 모서리에서 10px 띄워 선다. 앞의 것이 커지면 그만큼 비켜난다
    const row = list.map((v) => this.find(v.occurrence)).filter(Boolean),
      X = [];
    let edge = 0;
    row.forEach((s, o) => {
      const k = ppm(0.8, s.z) || 1;
      X[o] = o === 0 ? 0 : (edge + 10) / k + 1.14;
      edge = (X[o] + 1.14) * k;
    });
    for (const s of this.pool) {
      if (!s.occ) continue;
      const gone = !used.has(s.occ);
      if (gone) s.z += (dt / beatSec) * this.MPB;
      const o = gone ? 0 : s.order,
        near = o === 0,
        wait = !gone && s.state === "wait",
        sh = s.shakeAt && now - s.shakeAt < 0.5 && !calm ? Math.sin((now - s.shakeAt) * 60) * 0.05 * (1 - (now - s.shakeAt) * 2) : 0;
      const tx = gone ? 0 : (X[o] ?? 3),
        Y = [0.76, 0.92, 1.05][o] ?? 1.05;
      s.x = s.x === null ? tx : damp(s.x, tx, o ? 9 : 5.5, dt);
      s.y = s.y === null ? Y : damp(s.y, Y, 4.5, dt);
      const op = s.openAt ? now - s.openAt : 0,
        u = s.u;
      u.uT.value = now;
      u.uFlare.value = flare;
      u.uGlow.value = damp(u.uGlow.value, near ? 0.85 + 0.25 * pulse : 0.25, 8, dt);
      u.uNear.value = damp(u.uNear.value, near ? 1 : 0.35, 8, dt);
      u.uMiss.value = damp(u.uMiss.value, wait ? 1 : 0, 10, dt);
      u.uOpen.value = s.openAt && !calm ? clamp(op / 0.5) : 0;
      const want = s.inked ? ([1, 0.94, 0.72][o] ?? 0.72) : 0;
      s.fade = damp(s.fade ?? 0, want, 6, dt);
      if (!s.inked) s.fade = 0;
      u.uFade.value = s.fade * (s.openAt ? 1 - (calm ? smooth(0, 0.5, op) : smooth(0.32, 0.55, op)) : 1);
      s.mesh.visible = s.mir.visible = u.uFade.value > 0.004 && s.z < 1.4;
      s.mesh.position.set(s.x + sh, s.y, s.z);
      s.mesh.scale.setScalar(1 + (s.openAt && !calm ? easeOut(op / 0.5) * 0.08 : 0));
      s.mir.position.copy(s.mesh.position);
      s.mir.scale.copy(s.mesh.scale);
    }
  }
}
