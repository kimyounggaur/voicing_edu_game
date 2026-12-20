import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** One decorative canvas, rendered on initial load or resize. No play-clock dependency. */
export function mountStudioModel(host: HTMLDivElement, ready: () => void, failed: () => void) {
  const canvas = document.createElement("canvas");
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"});
  if(!context)throw new Error("WebGL2 unavailable");
  const renderer = new THREE.WebGLRenderer({ canvas,context,alpha:true, antialias:true, powerPreference:"low-power" });
  let disposed=false, model: THREE.Object3D | null = null;
  let resize: ResizeObserver | null = null;
  let lost: ((e: Event) => void) | null = null;
  function disposeObject(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>();
    root.traverse(obj=>{
      if(obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        for(const m of (Array.isArray(obj.material)?obj.material:[obj.material])) materials.add(m);
      }
    });
    for(const m of materials) {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
      m.dispose();
    }
    for(const t of textures)t.dispose();
    for(const g of geometries)g.dispose();
  }
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    resize?.disconnect();
    resize = null;
    if (lost) {
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      lost = null;
    }
    if (model) {
      disposeObject(model);
      model = null;
    }
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch { /* context already lost or unavailable */ }
    renderer.domElement.remove();
  };
  const fail = () => {
    if (disposed) return;
    dispose();
    failed();
  };
  try {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,100);
    scene.add(new THREE.HemisphereLight(0xfff1d4,0x55776a,2.2));
    for(const [x,y,z,c,intensity] of [[-3,5,4,0xffe2ba,3.8],[4,2,-3,0xa6dae6,2.4],[0,4,2,0xffffff,1.2]]) {
      const light = new THREE.DirectionalLight(c,intensity);light.position.set(x,y,z);scene.add(light);
    }
    function render() {
      if(disposed||!model)return;
      const w=host.clientWidth,h=host.clientHeight;
      if(w<1||h<1)return;
      renderer.setSize(w,h,false);
      const box = new THREE.Box3().setFromObject(model), size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
      const span=Math.max(size.x,size.y,size.z);
      camera.position.copy(center).add(new THREE.Vector3(.85,.95,1.15).normalize().multiplyScalar(span*3));
      camera.lookAt(center);
      const aspect=w/h, half=span*.76;
      camera.left=-half*Math.max(1,aspect);camera.right=-camera.left;
      camera.bottom=-half*Math.max(1,1/aspect);camera.top=-camera.bottom;
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    }
    lost = (e: Event) => { e.preventDefault(); fail(); };
    renderer.domElement.addEventListener("webglcontextlost",lost);
    resize=new ResizeObserver(render);resize.observe(host);
    new GLTFLoader().load("./studio-assets/models/turntable_walnut.glb",gltf=>{
      if(disposed){disposeObject(gltf.scene);return;}
      model=gltf.scene;scene.add(model);
      try { render();ready(); } catch { fail(); }
    },undefined,()=>{fail();});
  } catch (err) {
    dispose();
    throw err;
  }
  return dispose;
}
