"use client";
import { useEffect, useRef, useState } from "react";
import { useStudioPrefs } from "@/store/studioPrefs";

function StudioArtStage({ enabled, failed, onFail }: { enabled: boolean; failed: boolean; onFail: () => void }) {
  const [modelReady,setModelReady] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!enabled)return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if(reduce.matches)return;
    const connection=(navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    const memory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
    if(connection?.saveData||(memory!==undefined&&memory<4)|| Math.max(innerWidth,innerHeight)<800) return;
    let cancelled=false,cleanup:(()=>void)|undefined;
    const release=()=>{const fn=cleanup;cleanup=undefined;fn?.();};
    const stop=()=>{if(cancelled)return;cancelled=true;release();setModelReady(false);};
    const timer=window.setTimeout(async()=>{
      if(cancelled||document.hidden||!container.current)return;
      try {
        const {mountStudioModel}=await import("./studioModel");
        if(cancelled||!container.current)return;
        cleanup=mountStudioModel(container.current,()=>{if(!cancelled)setModelReady(true)},stop);
      } catch { stop(); }
    },1200);
    const change=()=>{if(reduce.matches)stop()};
    const visibility=()=>{if(document.hidden)stop()};
    reduce.addEventListener("change",change);document.addEventListener("visibilitychange",visibility);
    return ()=>{window.clearTimeout(timer);cancelled=true;release();reduce.removeEventListener("change",change);document.removeEventListener("visibilitychange",visibility)};
  },[enabled]);
  const showModel = modelReady && enabled;
  return <div className="studio-art relative aspect-square overflow-hidden rounded-xl" data-art={showModel?"model":"poster"} aria-hidden="true"
    style={{background:"radial-gradient(ellipse at 42% 42%,#33574e,#101c1f 68%)"}}>
    {failed ? <div className="mx-auto my-3 aspect-square w-[55%] rounded-full border-4 border-[#805a33]" style={{background:"repeating-radial-gradient(circle,#101515 0 3px,#333e3b 4px,#101515 5px 7px)"}}/> :
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src="./studio-assets/thumbs/turntable_walnut.png" srcSet="./studio-assets/thumbs/turntable_walnut.png 256w, ./studio-assets/thumbs/turntable_walnut_768.webp 768w" sizes="(min-width: 800px) 350px, 180px" alt="" decoding="async" onError={onFail} className={`h-full w-full object-contain ${showModel?"invisible":""}`} />}
    <div ref={container} className={`pointer-events-none absolute inset-0 ${showModel?"visible":"invisible"}`} />
    </div>;
}

/** Progressive artwork. Piano input never depends on image or GPU availability. */
export function StudioArt() {
  const [failed,setFailed] = useState(false);
  const art = useStudioPrefs(s=>s.art);
  const motion = useStudioPrefs(s=>s.motion);
  const enabled = art==="auto" && motion==="system";
  return <StudioArtStage key={enabled?"model":"poster"} enabled={enabled} failed={failed} onFail={()=>setFailed(true)} />;
}
