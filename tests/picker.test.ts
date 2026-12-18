import {describe,expect,it} from "vitest";
import { KEY_ORDER, type KeyName } from "../src/lib/music";
import {buildPicker,eligibleKeys,linkId,planReview,possibleLinks,takeChord,weightOfKey,weightedKey,type ReviewMap} from "../src/lib/picker";

function review(...links:string[]):ReviewMap {
  return Object.fromEntries(links.map((id,i)=>[id,{inReview:true,lastPlayed:`2026-12-${String(i+1).padStart(2,"0")}`}]))
}
function bundles(keys:readonly KeyName[],seed:number,n:number):KeyName[] {
  let picker=buildPicker({unlockedCount:12,learnedKeys:keys,seed});
  const result:KeyName[]=[];
  for(let i=0;i<n;i++) {
    const ii=takeChord(picker),v=takeChord(ii.picker),I=takeChord(v.picker);
    expect([ii.chord.degree,v.chord.degree,I.chord.degree]).toEqual(["ii","V","I"]);
    expect([v.chord.key,I.chord.key]).toEqual([ii.chord.key,ii.chord.key]);
    result.push(ii.chord.key);
    picker=I.picker;
  }
  return result;
}

describe("seeded bundle picker",()=>{
  it("only uses unlocked and learned keys and fails immediately when empty",()=>{
    expect(eligibleKeys(2,["B♭","C","C","G"])).toEqual(["C"]);
    expect(()=>buildPicker({unlockedCount:2,learnedKeys:["B♭"],seed:0})).toThrow();
  });
  it("enumerates exactly the permitted ordered links",()=>{
    for(const [n,count] of [[1,3],[2,6],[3,12],[4,20],[6,42],[12,156]]){
      const links=possibleLinks(KEY_ORDER.slice(0,n));
      expect(links).toHaveLength(count);
      expect(new Set(links.map(l=>linkId(l.fromId,l.toId))).size).toBe(count);
    }
  });
  it("reuses adjacent links and adds only the necessary destination",()=>{
    expect(planReview(KEY_ORDER.slice(0,3),review("G7→Cmaj7","Cmaj7→Gm7","Gm7→C7"))).toEqual(["C","F"]);
    expect(planReview(KEY_ORDER.slice(0,3),review("Cmaj7→Gm7","Fmaj7→Cm7"))).toEqual(["C","F","B♭"]);
    expect(planReview(["C"],review("Cmaj7→Dm7"))).toEqual(["C","C"]);
  });
  it("stops at five whole review bundles instead of skipping an overflowing link",()=>{
    const r=review("Dm7→G7","Gm7→C7","Cm7→F7","Fm7→B♭7","A♭maj7→E♭m7","B♭m7→E♭7");
    expect(planReview(KEY_ORDER.slice(0,6),r)).toEqual(["C","F","B♭","E♭"]);
  });
  it("uses oldest date and a stable ID tie-break, including missing dates",()=>{
    expect(planReview(["C","F","B♭"],{
      "Gm7→C7":{inReview:true,lastPlayed:"2026-02-02"},
      "Cm7→F7":{inReview:true,lastPlayed:"2026-02-02"},
      "Dm7→G7":{inReview:true,lastPlayed:null},
      "Cmaj7→Cmaj7":{inReview:true,lastPlayed:null},
    })).toEqual(["C","B♭","F"]);
  });
  it("retains a full five-bundle review plan and immutable look-ahead of at least 7 future codes",()=>{
    const p=buildPicker({unlockedCount:6,learnedKeys:KEY_ORDER.slice(0,6),seed:0,review:review("Dm7→G7","Gm7→C7","Cm7→F7","Fm7→B♭7","B♭m7→E♭7")});
    expect(p.queue).toHaveLength(15);
    const snapshot=JSON.stringify(p); let picker=p;
    for(let i=0;i<300;i++) {const result=takeChord(picker);picker=result.picker;expect(picker.queue.length).toBeGreaterThanOrEqual(7)}
    expect(JSON.stringify(p)).toBe(snapshot);
    expect(takeChord(p)).toEqual(takeChord(p));
  });
  it("uses exact 1/2 weight boundaries and excludes the immediately previous key",()=>{
    const keys:KeyName[]=["C","F","B♭"];
    expect(keys.map(k=>weightOfKey(k,keys))).toEqual([1,1,2]);
    expect(weightedKey(keys,null,0)).toBe("C"); expect(weightedKey(keys,null,.25)).toBe("F");
    expect(weightedKey(keys,null,.5)).toBe("B♭"); expect(weightedKey(keys,"B♭",.99999)).toBe("F");
    expect(weightedKey(keys,"C",.334)).toBe("B♭");
  });
  it("replays four seeds deterministically, accepts zero and alternates two keys",()=>{
    for(const seed of [0,1,42,20261218]) expect(bundles(KEY_ORDER,seed,100)).toEqual(bundles(KEY_ORDER,seed,100));
    expect(bundles(KEY_ORDER,0,100)).not.toEqual(bundles(KEY_ORDER,1,100));
    const b=bundles(["C","F"],42,200);
    expect(b.every((v,i)=>i===0||v!==b[i-1])).toBe(true);
    expect(bundles(["C"],42,20)).toEqual(Array(20).fill("C"));
  });
  it("preserves same-seed long-run order, without claiming a literal 2x rate",()=>{
    for(const [n,target] of [[3,.4],[12,1/7]]) {
      const keys=KEY_ORDER.slice(0,n), b=bundles(keys,0,4800);
      expect(b).toEqual(bundles(keys,0,4800));
      const share=b.filter(k=>k===keys.at(-1)).length/b.length;
      expect(Math.abs(share-target)).toBeLessThan(.035);
      expect(b.every((v,i)=>i===0||v!==b[i-1])).toBe(true);
    }
  });
});
