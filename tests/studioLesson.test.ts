import { describe,expect,it } from "vitest";
import { chordsForKey,KEY_ORDER,KEYBOARD_LOW,KEYBOARD_HIGH,isBlackKey } from "@/lib/music";
import { createLearnState,confirmLearn,editLearn } from "@/lib/learn";
import { checkpointLesson,restoreLesson } from "@/lib/lessonResume";
import { fingersForHand } from "@/lib/fingers";
import { keyboardKeyCenter,voiceView,WHITE_KEYS } from "@/lib/voiceView";

describe("Shared unrotated keyboard geometry",()=>{
  it("matches every white/black key and black hit center",()=>{
    expect(WHITE_KEYS).toHaveLength(17);
    for(let m=KEYBOARD_LOW;m<=KEYBOARD_HIGH;m++){
      const x=keyboardKeyCenter(m)!;
      if(isBlackKey(m)) expect(x).toBeCloseTo((keyboardKeyCenter(m-1)!+keyboardKeyCenter(m+1)!)/2,9);
      else expect(x).toBeCloseTo((WHITE_KEYS.indexOf(m)+.5)/17*100,9);
    }
    expect(keyboardKeyCenter(47)).toBeUndefined();
    expect(keyboardKeyCenter(77)).toBeUndefined();
  });
});
describe("Voice view",()=>{
  it("shows only rank-matched movements, roles and signed directions",()=>{
    const [ii,v,i]=chordsForKey("C");
    const first=voiceView([62,65,72],[55,65,71],ii,v)!;
    expect(first.cost).toBe(1);
    expect(first.lines.map(l=>[l.delta,l.fromRole,l.toRole,l.held])).toEqual([[-7,"1","1",false],[0,"3","7",true],[-1,"7","3",false]]);
    expect(first.lines[2].description).toContain("반음 아래");
    const second=voiceView([55,65,71],[60,64,71],v,i)!;
    expect(second.lines[2]).toMatchObject({held:true,fromRole:"3",toRole:"7"});
    expect(second.cost).toBe(1);
    expect(voiceView(null,[55,65,71],ii,v)).toBeNull();
    expect(voiceView([48,49,50],[55,65,71],ii,v)).toBeNull();
  });
  it("renders valid noninitial transitions for all 12 keys",()=>{
    for(const key of KEY_ORDER)for(const step of createLearnState(key).steps){
      if(step.start) expect(voiceView(step.start,step.answer,step.previousChord,step.chord)?.cost).toBe(step.distance);
    }
  });
});
describe("Lesson checkpoint",()=>{
  it("restores solving, preserves slot IDs, never certifies an incomplete course",()=>{
    const first=confirmLearn(editLearn(createLearnState("C"),[62,65,72]));
    const next=confirmLearn(first);
    const hands=[{id:3 as const,midi:72},{id:1 as const,midi:55},{id:2 as const,midi:65}];
    const saved=checkpointLesson("C",next,hands,true)!;
    expect(restoreLesson("C",false,saved)).toMatchObject({state:{index:1,notes:[55,65,72],status:"solving",marks:["●","○","○","○","○","○"]},fingers:hands,helpUsed:true});
    expect(restoreLesson("F",false,saved).state.index).toBe(0);
    expect(restoreLesson("C",true,saved).state.index).toBe(0);
    expect(restoreLesson("C",false,{...saved,marks:["○","○","○","○","○","○"]}).state.index).toBe(0);
  });
  it("reopens assisted/correct as solving with the current mark cleared",()=>{
    let state=confirmLearn(editLearn(createLearnState("C"),[48,49,50]));
    state=confirmLearn(state);
    const saved=checkpointLesson("C",state,fingersForHand(state.notes),false)!;
    expect(saved.helpUsed).toBe(true);
    expect(restoreLesson("C",false,saved).state.status).toBe("solving");
    const corrected=confirmLearn(state);
    expect(checkpointLesson("C",corrected,fingersForHand(corrected.notes),true)?.marks).toEqual(["○","○","○","○","○","○"]);
  });
});
