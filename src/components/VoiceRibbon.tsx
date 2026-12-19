import { useId } from "react";
import { keyboardKeyCenter, type voiceView } from "@/lib/voiceView";

const color = {root:"#91c9ff","upper-low":"#ffb579","upper-high":"#ffb579"};
type View = NonNullable<ReturnType<typeof voiceView>>;
export function VoiceRibbon({view}:{view:View|null}) {
  const id = useId();
  if(!view) return <div className="h-full" aria-hidden="true"/>;
  const description=view.lines.map(v=>v.description).join(". ") + (view.sharedOtherVoice.length?" 같은 건반, 성부 순서 변경.":"");
  return <div className="flex h-full min-h-0 flex-col" data-voice-ribbon>
    <div className="flex items-center justify-between gap-1 text-[clamp(9px,1.4vw,14px)] leading-tight">
      {view.lines.map(v=><span key={v.voice} className="truncate font-semibold" style={{color:v.held?"#73e7c5":color[v.voice]}}>{v.description}</span>)}
      <strong className="shrink-0 text-[var(--ivory)]">위 두 음 {view.cost}칸</strong>
    </div>
    <svg viewBox="0 0 1000 45" preserveAspectRatio="none" className="pointer-events-none h-full min-h-0 w-full overflow-visible" role="img" aria-label={description}>
      <defs>{(["root","upper-low","upper-high"] as const).map(voice=><marker key={voice} id={id+voice} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto-start-reverse"><path d="M0 0 L5 2.5 L0 5Z" fill={color[voice]}/></marker>)}</defs>
      {view.lines.map(v=>{
        const x=(keyboardKeyCenter(v.from)??0)*10, y=(keyboardKeyCenter(v.to)??0)*10;
        const h=v.voice==="root"?2:v.voice==="upper-low"?10:20;
        return v.held?<g key={v.voice} stroke="#73e7c5" strokeWidth="2" fill="none"><circle cx={x} cy="26" r="8" vectorEffect="non-scaling-stroke"/><circle cx={x} cy="26" r="4" vectorEffect="non-scaling-stroke"/><path d={`M${x} 34 V45`} vectorEffect="non-scaling-stroke"/></g>
          :<path key={v.voice} d={`M${x} 45 C ${x} ${h}, ${y} ${h}, ${y} 44`} stroke={color[v.voice]} strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" markerEnd={`url(#${id+v.voice})`}/>;
      })}
    </svg>
  </div>;
}
