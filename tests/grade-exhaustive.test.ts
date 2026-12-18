import {describe,it,expect} from "vitest";
import {ALL_CHORDS, KEY_ORDER, chordsForKey, placements, mod, pitchClass, parFor, chooseHint, type Chord, type Hand} from "@/lib/music";
import {judge, feedbackText, movementText, type GradeKind,type ErrorKind} from "@/lib/grade";

type Kind = GradeKind | ErrorKind;
const Dm=chordsForKey("C")[0], G7=chordsForKey("C")[1], CM=chordsForKey("C")[2];
const prev:Hand=[62,65,72];
const cases: [readonly number[],Kind,Chord?,(Hand|null)?][] = [
  [[55,65],"count"],[[72,62,65],"stay"],[[50,53,60],"root.missing"],
  [[53,55,65],"root.notlow"],[[55,59,62],"tone.fifth"],[[55,59,67],"tone.root2"],
  [[55,60,65],"tone.other"],[[55,59,71],"role.dup"],[[48,52,71],"shape.wide",CM],
  [[55,59,65],"ok.far"],[[71,55,65],"ok.par"],[[50,60,65],"ok.first",Dm,null],
  [[55,56,62],"tone.fifth"],[[55,56,67],"tone.root2"],
];

describe("단일 오답 설명",()=>{
  it("부록 B의 예시와 비용, 한 문장의 한국어",()=>{
    for(const [notes,kind,chord=G7,from=prev] of cases){
      const r=judge(chord,notes,from);
      expect(r.kind,JSON.stringify(notes)).toBe(kind);
      expect(feedbackText(r,chord,from,Dm).length).toBeGreaterThan(0);
    }
    expect(judge(G7,[55,59,65],prev)).toMatchObject({ok:true,cost:13,par:1});
    // 모든 목표 코드 조합을 허용하는 순수 판정기의 허용 오차는 0이다.
    expect(judge(chordsForKey("B♭")[1],[65,69,75],prev)).toMatchObject({kind:"ok.far",cost:7,par:5});
    expect(movementText(prev,[55,65,71],G7,Dm)).toBe("F 그대로(3음→7음), C→B 1칸(7음→3음)");
    expect(feedbackText(judge(G7,[55,59,65],[50,53,60]),G7,[50,53,60],Dm)).toContain("가장 짧은");
  });
  it("입력 방어와 모든 순열",()=>{
    for(const notes of [[],[55],[55,65],[55,65,71,74],[55,55,71],[43,65,71],[55,65,77],[55,65,NaN],[55,65,71.5]]) expect(judge(G7,notes,prev).kind).toBe("count");
    for(const a of [[55,65,71],[55,71,65],[65,55,71],[65,71,55],[71,55,65],[71,65,55]]) expect(judge(G7,Object.freeze(a),prev).kind).toBe("ok.par");
    expect(judge(chordsForKey("B")[0],[61,64,71],[60,64,71])).toMatchObject({kind:"ok.par",cost:0,par:0});
  });
});

/** Independent oracle: iterate all 3-combinations; compare literal MIDI delta constraints,
 * then reason classification using the chord's independent interval signature. */
function oracleContext(chord:Chord, before:Hand|null) {
  const pc=pitchClass(chord.root);
  const i3=chord.quality==="m7"?3:4,i7=chord.quality==="maj7"?11:10;
  const valid = new Set<string>();
  const distances=new Map<string,number>();
  let shortest=Infinity;
  for(let r=48;r<=76;r++) if(r%12===pc){
    for(const [m,h] of [[r+i3,r+i7],[r+i7,r+12+i3]]) if(h<=76){
      const k=r+","+m+","+h;valid.add(k);
      if(before){const cost=Math.abs(m-before[1])+Math.abs(h-before[2]);distances.set(k,cost);shortest=Math.min(shortest,cost);}
    }
  }
  const original=before?.join(",");
  return function(a:number,b:number,c:number):Kind {
    const k=a+","+b+","+c;
    if(valid.has(k)) return !before?"ok.first":distances.get(k)===shortest?"ok.par":"ok.far";
    if(k===original) return "stay";
    if(a%12!==pc&&b%12!==pc&&c%12!==pc) return "root.missing";
    if(a%12!==pc) return "root.notlow";
    const u=mod(b-pc,12),v=mod(c-pc,12);
    if(u===7||v===7) return "tone.fifth";
    if(u===0||v===0) return "tone.root2";
    if(u!==i3&&u!==i7||v!==i3&&v!==i7) return "tone.other";
    if(u===v) return "role.dup";
    return "shape.wide";
  };
}

describe("독립 전수 기준",()=>{
  it("부록 B의 1,728,342건을 건별 검증",()=>{
    const contexts: {chord:Chord;prev:Hand|null}[]=ALL_CHORDS.map(chord=>({chord,prev:null}));
    for(const key of KEY_ORDER){
      const [ii,V,I]=chordsForKey(key);
      const edges:[Chord,Chord][]=[[ii,V],[V,I],...KEY_ORDER.map(k=>[I,chordsForKey(k)[0]] as [Chord,Chord])];
      for(const [from,chord] of edges){
        const i3=from.quality==="m7"?3:4,i7=from.quality==="maj7"?11:10;
        for(let r=48;r<=76;r++) if(r%12===pitchClass(from.root)){
          for(const [m,h] of [[r+i3,r+i7],[r+i7,r+12+i3]]) if(h<=76) contexts.push({chord,prev:[r,m,h]});
        }
      }
    }
    expect(contexts).toHaveLength(473);
    const counts:Record<string,number>={};
    for(const ctx of contexts){
      const expected=oracleContext(ctx.chord,ctx.prev);
      for(let a=48;a<=74;a++)for(let b=a+1;b<=75;b++)for(let c=b+1;c<=76;c++){
        const got=judge(ctx.chord,[a,b,c],ctx.prev).kind, want=expected(a,b,c);
        if(got!==want)throw new Error(JSON.stringify({chord:ctx.chord.name,prev:ctx.prev,hand:[a,b,c],want,got}));
        counts[got]=(counts[got]??0)+1;
      }
    }
    expect(counts).toEqual({"root.missing":1321431,"root.notlow":263653,"tone.fifth":22656,"tone.root2":15729,
      "tone.other":101521,"role.dup":952,"shape.wide":678,"stay":437,"ok.first":96,"ok.par":475,"ok.far":714});
  },30000);
  it("동률 38곳과 다음 손까지 비교하는 10곳, 막다른 42곳",()=>{
    let ties=0,branch=0,forced=0;
    for(const key of KEY_ORDER){
      const [ii,V,I]=chordsForKey(key);
      const edges:[Chord,Chord,Chord?][]=[[ii,V,I],[V,I],...KEY_ORDER.map(k=>[I,...chordsForKey(k).slice(0,2)] as [Chord,Chord,Chord])];
      for(const [from,to,after] of edges) for(const p of placements(from)){
        const par=parFor(p.notes,to);
        if(par.hands.length>1){ties++;expect(par.hands).toHaveLength(2);expect(par.cost).toBe(6);}
        if(after){
          const costs=par.hands.map(h=>parFor(h,after).cost);
          if(new Set(costs).size>1) {branch++;expect(costs.sort((a,b)=>a-b)).toEqual([1,11]);expect(parFor(chooseHint(p.notes,to,after),after).cost).toBe(1);}
          if(costs.every(c=>c===11)) forced++;
        }
      }
    }
    expect({ties,branch,forced}).toEqual({ties:38,branch:10,forced:42});
  });
});
