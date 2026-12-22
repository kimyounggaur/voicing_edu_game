// 그리는 장치: 렌더러, 번짐 빛, 마무리 색, 화질 단계
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

const Finish = {
  uniforms: {
    tDiffuse: { value: null },
    uDim: { value: 0 },
    uFlash: { value: 0 },
    uFlashC: { value: new THREE.Color(1, 0.9, 0.7) },
    uKick: { value: 0 },
    uTime: { value: 0 },
    uVig: { value: 1 },
    uFade: { value: 1 },
  },
  vertexShader: "varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uDim,uFlash,uKick,uTime,uVig,uFade; uniform vec3 uFlashC;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec2 d=vUv-.5; float k=uKick*.0032;
      vec3 c=vec3(texture2D(tDiffuse,vUv-d*k).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+d*k).b);
      if(!(dot(c,vec3(1.))<1e4)) c=vec3(0.); float l=dot(c,vec3(.3,.59,.11)); c=mix(c,vec3(l)*vec3(.62,.80,1.05),uDim*.30)*(1.-uDim*.38);
      c+=uFlashC*uFlash; c=aces(c*1.02); c=pow(c,vec3(1./2.2));
      c*=1.-uVig*.42*smoothstep(.35,.95,length(d*vec2(1.15,1.25))); c+=(h(vUv+fract(uTime))-.5)*.022;
      gl_FragColor=vec4(c*uFade,1.); }`,
};
export class Gfx {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl2");
    this.r = new THREE.WebGLRenderer({ canvas, context: gl });
    this.r.toneMapping = THREE.NoToneMapping;
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.r.info.autoReset = false;
    this.level = 2;
    this.w = 2;
    this.h = 2;
    const di = gl.getExtension("WEBGL_debug_renderer_info");
    this.name = String((di && gl.getParameter(di.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "")
      .replace(/^ANGLE \(/, "")
      .replace(/,?\s*OpenGL.*$|\s*\(0x.*$|\)$/g, "")
      .slice(0, 44);
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    this.c = new EffectComposer(this.r, rt);
    this.pass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.7, 0.62, 0.8);
    this.bloom.highPassUniforms.smoothWidth.value = 0.55; // 문턱을 서서히 켠다. 딱 끊으면 문턱 근처의 글자와 가는 줄에서 번짐이 깜박인다
    this.fin = new ShaderPass(Finish);
    // 번짐용 그림은 원래의 1/4 크기다. 한 점만 읽으면 가는 테와 줄이 프레임마다 읽혔다 빠졌다 하며 깜박이므로 4×4점을 고르게 읽는다. 깨진 값은 여기서 버린다
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = `uniform sampler2D tDiffuse; uniform float luminosityThreshold,smoothWidth; varying vec2 vUv;
      vec3 tap(vec2 o){ vec3 c=texture2D(tDiffuse,vUv+o).rgb; if(!(dot(c,vec3(1.))<1e4)) return vec3(0.); return c*smoothstep(luminosityThreshold,luminosityThreshold+smoothWidth,dot(c,vec3(.2126,.7152,.0722))); }
      void main(){ vec2 t=1./vec2(textureSize(tDiffuse,0)); gl_FragColor=vec4((tap(-t)+tap(t)+tap(vec2(t.x,-t.y))+tap(vec2(-t.x,t.y)))*.25,1.); }`;
    hp.needsUpdate = true;
    this.c.addPass(this.pass);
    this.c.addPass(this.bloom);
    this.c.addPass(this.fin);
    this.f = this.fin.uniforms;
  }
  dispose() {
    this.bloom.dispose();
    this.fin.dispose?.();
    this.pass.dispose?.();
    this.c.dispose();
    this.r.dispose();
    if (!this.r.getContext().isContextLost()) this.r.forceContextLoss();
  }
  /** 셰이더를 미리 만든다. 브라우저가 따로 만들어 줄 수 있으면 화면을 막지 않는다. */
  async compile(scene, camera, front) {
    await this.r.compileAsync(scene, camera);
    if (front) await this.r.compileAsync(front, camera);
  }
  dpr() {
    const d = window.devicePixelRatio || 1;
    return [Math.min(d, 0.85), Math.min(d, 1.15), Math.min(d, 1.6), Math.min(d, 2)][this.level];
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    const d = this.dpr();
    this.r.setPixelRatio(d);
    this.r.setSize(w, h, false);
    this.c.setPixelRatio(d);
    this.c.setSize(w, h);
    this.bloom.setSize(Math.round(w * d * 0.5), Math.round(h * d * 0.5));
    this.bloom.enabled = this.level > 0;
  }
  setLevel(l) {
    this.level = l;
    const n = l >= 2 ? 4 : 0;
    for (const t of [this.c.renderTarget1, this.c.renderTarget2])
      if (t.samples !== n) {
        t.samples = n;
        t.dispose();
      }
    this.size(this.w, this.h);
  }
  // front: 번짐과 마무리 뒤에 그대로 얹는 것(유리판)
  render(scene, camera, front) {
    this.r.info.reset();
    this.pass.scene = scene;
    this.pass.camera = camera;
    this.c.render();
    if (front) {
      this.r.setRenderTarget(null);
      this.r.autoClear = false;
      this.r.render(front, camera);
      this.r.autoClear = true;
    }
  }
}
