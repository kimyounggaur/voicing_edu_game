// 유리 조각: 제때 이으면 유리판이 조각나 LP로 빨려 들어간다. 움직임은 모두 그래픽 장치가 계산한다(그리기 한 번)
import * as THREE from "three";
const N = 66;
export class Shards {
  constructor(rnd, to) {
    const g = new THREE.BufferGeometry(),
      c = new Float32Array(N * 9),
      k = new Float32Array(N * 9),
      s = new Float32Array(N * 12),
      p = new Float32Array(N * 9);
    for (let i = 0; i < N; i++) {
      const cx = (rnd() - 0.5) * 2.15,
        cy = (rnd() - 0.5) * 0.84,
        a0 = rnd() * 6.283,
        z = 0.045 + rnd() * 0.085,
        sd = [rnd(), rnd(), rnd(), Math.floor(rnd() * 3)];
      for (let v = 0; v < 3; v++) {
        const o = i * 9 + v * 3,
          a = a0 + v * 2.094 + (rnd() - 0.5) * 0.7;
        c.set([cx, cy, 0], o);
        k.set([Math.cos(a) * z, Math.sin(a) * z, 0], o);
        s.set(sd, i * 12 + v * 4);
      }
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aC", new THREE.BufferAttribute(c, 3));
    g.setAttribute("aK", new THREE.BufferAttribute(k, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(s, 4));
    this.u = {
      uA: { value: 99 },
      uFrom: { value: new THREE.Vector3() },
      uTo: { value: new THREE.Vector3(...to) },
      uC0: { value: new THREE.Color() },
      uC1: { value: new THREE.Color() },
      uC2: { value: new THREE.Color() },
      uK: { value: 1 },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `attribute vec3 aC,aK; attribute vec4 aS; uniform float uA; uniform vec3 uFrom,uTo,uC0,uC1,uC2; varying vec3 vC; varying float vA;
        void main(){ float t=uA; float k=smoothstep(.20+aS.x*.14,.78+aS.y*.34,t); k=k*k*(1.6-.6*k); float b=(1.-exp(-t*7.))*(.5+aS.z); vec3 d=vec3(aC.x*1.15,aC.y*.9+.22+.35*aS.x,.30+.6*aS.y)*b;
          float an=t*(5.+9.*aS.z)+aS.x*6.3; float cs=cos(an),sn=sin(an); vec3 q=vec3(aK.x*cs,aK.y,aK.x*sn); q=vec3(q.x,q.y*cos(an*.7)-q.z*sin(an*.7),q.y*sin(an*.7)+q.z*cos(an*.7));
          float a=aS.x*6.283+t*2.5, r=.55+.85*aS.y; vec3 to=uTo+vec3(cos(a)*r,sin(a)*r,.15); vec3 p=mix(uFrom+aC+d,to,k); p.y+=sin(k*3.1416)*.55*aS.z; p+=q*(1.+k*.6);
          vC=aS.w<.5?uC0:aS.w<1.5?uC1:uC2; vA=smoothstep(0.,.04,t)*(1.-smoothstep(.80,1.,k))*(.55+.45*abs(sn)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader:
          "varying vec3 vC; varying float vA; uniform float uK; void main(){ gl_FragColor=vec4((vC*.95+vec3(.05))*vA*uK,1.); }",
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }
  fire(from, colors, k = 1) {
    this.u.uA.value = 0;
    this.u.uFrom.value.copy(from);
    this.u.uC0.value.copy(colors[0]);
    this.u.uC1.value.copy(colors[1]);
    this.u.uC2.value.copy(colors[2]);
    this.u.uK.value = k;
    this.mesh.visible = true;
  }
  update(dt) {
    if (!this.mesh.visible) return;
    this.u.uA.value += dt;
    if (this.u.uA.value > 1.3) this.mesh.visible = false;
  }
}
