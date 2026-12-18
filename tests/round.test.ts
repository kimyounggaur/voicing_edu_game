import {describe,expect,it} from "vitest";
import {buildPicker} from "../src/lib/picker";
import {createRound,resultOf,transition,type RoundEvent,type RoundState,type RoundEffect} from "../src/lib/round";
import {chooseHint,type Hand} from "../src/lib/music";
import {seededRandom} from "../src/lib/rng";

const first:Hand=[62,65,72], g:Hand=[55,65,71], c:Hand=[60,64,71];
const alternate:Record<string,Hand>={Dm7:[50,60,65],G7:[55,59,65],Cmaj7:[48,59,64]};
const firstCycle:Record<string,Hand>={Dm7:first,G7:g,Cmaj7:c};
function factory(options:Parameters<typeof createRound>[1]={roundId:"test"}) {
  let state=createRound(buildPicker({unlockedCount:1,learnedKeys:["C"],seed:0}),options);
  const effects:RoundEffect[]=[];
  const send=(event:RoundEvent)=>{const res=transition(state,event);state=res.state;effects.push(...res.effects);return res;};
  const bar=(bar:number, hand?:readonly number[])=>{if(hand)send({type:"hand",hand});send({type:"open",bar});send({type:"bar",bar});send({type:"close",bar});};
  const start=(hand:readonly number[]=first)=>{send({type:"hand",hand});};
  return {get state(){return state},effects,send,bar,start};
}
function ideal(options:Parameters<typeof createRound>[1],cycle:Record<string,Hand>=firstCycle,firstOnly?:Hand){
  const f=factory(options);f.start(firstOnly??cycle.Dm7);
  for(let k=0;k<f.state.totalBars;k++){
    const current=f.state.current;
    const fresh=!current||(current.caught&&k>=current.playingFromBar!+current.bars);
    const chord=fresh?f.state.picker.queue[0]:current!.chord;
    f.bar(k,firstOnly&&(!current||current.occurrence===1&&!fresh)?firstOnly:cycle[chord.id]);
  }
  f.send({type:"bar",bar:f.state.totalBars});
  return f;
}
function checkInvariants(s:RoundState) {
  expect(s.tally.smooth).toBeLessThanOrEqual(s.tally.onTime);
  expect(s.tally.onTime).toBeLessThanOrEqual(s.tally.passed);
  expect(s.tally.moves).toBeGreaterThanOrEqual(resultOf(s).shortest);
  expect(new Set(s.catches.map(r=>r.occurrence)).size).toBe(s.catches.length);
  expect(new Set(s.misses.map(r=>r.occurrence)).size).toBe(s.misses.length);
  expect(new Set(s.linkRecords.map(r=>r.occurrence)).size).toBe(s.linkRecords.length);
}

describe("bar reducer",()=>{
  it("counts only after a shell in ready; pre-beat reservation has no visible score",()=>{
    const f=factory();f.start([62]);expect(f.state.phase).toBe("ready");f.start([62,65]);expect(f.state.phase).toBe("ready");f.start();
    expect(f.state.phase).toBe("countIn");f.send({type:"open",bar:0});
    expect(f.state.tally.passed).toBe(0);expect(f.state.tally.score).toBe(0);expect(f.state.current).toBeNull();
    expect(f.effects.map(e=>e.type)).toEqual(["countIn","reserve"]);
    f.send({type:"bar",bar:0});expect(f.state.phase).toBe("playing");expect(f.state.tally.score).toBe(100);
    expect(f.effects.find(e=>e.type==="catch")).toMatchObject({reserved:true,record:{points:100}});
  });
  it("matches Appendix C1: 60 bars, 41/41, 19,300 points, moves=53",()=>{
    const f=ideal({roundId:"ideal"}); const result=resultOf(f.state);
    expect(f.state.phase).toBe("ended");expect(result.tally).toEqual({score:19300,combo:41,bestCombo:41,passed:41,onTime:41,smooth:40,moves:53});
    expect(result.shortest).toBe(53);expect(result.linkRecords).toHaveLength(40);expect(result.catches.slice(0,6).map(r=>[r.issuedBar,r.points])).toEqual([[0,100],[2,150],[4,150],[8,150],[10,150],[12,300]]);
    expect(ideal({roundId:"alt"},alternate).state.tally.moves).toBe(53);
    const far=ideal({roundId:"far"},alternate,[50,53,60]);expect(far.state.tally.moves).toBe(63);expect(resultOf(far.state).shortest).toBe(53);expect(far.state.tally.score).toBe(19300);
  });
  it("matches 92 BPM auto vs fixed-one-bar experiments, with no extra last issue",()=>{
    const a=ideal({roundId:"a",tempo:92,roundSeconds:90});const b=ideal({roundId:"b",tempo:92,roundSeconds:90,bars:1});
    expect([a.state.totalBars,a.state.tally.passed,a.state.tally.score]).toEqual([35,22,7900]);
    expect([b.state.totalBars,b.state.tally.passed,b.state.tally.score]).toEqual([35,27,10900]);
    const prev=b.state;b.send({type:"bar",bar:35});b.send({type:"hand",hand:first});b.send({type:"close",bar:34});expect(b.state).toBe(prev);
    expect(b.effects.filter(e=>e.type==="end")).toHaveLength(1);
  });
  it("accepts transient valid pre-window hand at the next beat without resetting live hand",()=>{
    const f=factory();f.start();f.bar(0);f.bar(1);f.send({type:"open",bar:2});f.send({type:"hand",hand:g});f.send({type:"hand",hand:[55,65]});
    expect(f.state.tally.score).toBe(100);f.send({type:"bar",bar:2});
    expect(f.state.liveHand).toEqual([55,65]);expect(f.state.voicedHand).toEqual(g);expect(f.state.tally.score).toBe(250);
    expect(f.effects.filter(e=>e.type==="catch")).toHaveLength(2);
  });
  it("accepts grace-window input including the close boundary, not input before or after the window",()=>{
    const f=factory();f.start();f.bar(0);f.bar(1);f.send({type:"hand",hand:g});f.send({type:"hand",hand:[55,65]});
    f.send({type:"open",bar:2});f.send({type:"bar",bar:2});f.send({type:"hand",hand:g});f.send({type:"close",bar:2});
    expect(f.state.tally.score).toBe(250);expect(f.effects.at(-1)).toMatchObject({type:"catch",reserved:false});
    const late=factory();late.start();late.bar(0);late.bar(1);late.bar(2);late.send({type:"hand",hand:g});
    expect(late.state.tally.score).toBe(100);late.bar(3);expect(late.state.catches.at(-1)).toMatchObject({caughtBar:3,onTime:false,points:0});
  });
  it("records first-code miss once, without a review link",()=>{
    const f=factory();f.start();f.send({type:"hand",hand:[62,65]});f.bar(0);f.bar(1);
    expect(f.state.tally.passed).toBe(1);expect(f.state.tally.score).toBe(0);expect(f.state.misses).toHaveLength(1);expect(f.state.linkRecords).toHaveLength(0);
    expect(f.state.misses[0]).toMatchObject({link:null,firstBar:0,suggested:[50,60,65]});
    expect(f.effects.filter(e=>e.type==="miss").map(e=>e.first)).toEqual([true,false]);
  });
  it("misses bar fifteen, recovers next bar at 0 combo and base duration",()=>{
    const f=factory();f.start();for(let bar=0;bar<14;bar++) {const cur=f.state.current;const chord=!cur||bar>=cur.playingFromBar!+cur.bars?f.state.picker.queue[0]:cur.chord;f.bar(bar,firstCycle[chord.id]);}
    expect(f.state.tally.score).toBe(1000);f.bar(14);expect(f.state.tally.combo).toBe(0);f.bar(15,first);expect(f.state.current).toMatchObject({issuedBar:14,playingFromBar:15,bars:2,missed:true,caught:true});
    expect(f.state.tally.score).toBe(1000);expect(f.state.tally.passed).toBe(7);f.bar(16);f.bar(17,g);expect(f.state.current).toMatchObject({issuedBar:17,multiplier:1,bars:2});expect(f.state.tally.score).toBe(1150);
  });
  it("keeps one failed transition to end with a reviewable snapshot",()=>{
    const f=factory();f.start();for(let bar=0;bar<60;bar++)f.bar(bar);f.send({type:"bar",bar:60});
    const r=resultOf(f.state);expect(r.tally).toMatchObject({score:100,onTime:1,passed:2});expect(r.shortest).toBe(0);
    expect(r.misses).toHaveLength(1);expect(r.misses[0]).toMatchObject({link:{fromId:"Dm7",toId:"G7"},fromHand:first,attempted:first,suggested:g});expect(r.linkRecords).toHaveLength(1);
  });
  it("revoices a caught chord once without extra score, and uses the new reference",()=>{
    const f=factory();f.start();f.bar(0);f.send({type:"hand",hand:[50,60,65]});f.send({type:"hand",hand:[65,50,60]});
    expect(f.effects.filter(e=>e.type==="revoice")).toHaveLength(1);expect(f.state.tally.moves).toBe(12);expect(f.state.tally.score).toBe(100);
    f.bar(1);f.bar(2,[55,59,65]);expect(f.state.catches.at(-1)).toMatchObject({cost:1,fromHand:[50,60,65],points:150});expect(f.state.tally.moves).toBe(13);
  });
  it("still allows a revoice of the current chord before a future hand is reserved",()=>{
    const f=factory();f.start();f.bar(0);f.bar(1);f.send({type:"open",bar:2});
    f.send({type:"hand",hand:[50,60,65]});expect(f.effects.at(-1)).toMatchObject({type:"revoice",cost:12});
    f.send({type:"hand",hand:[55,59,65]});f.send({type:"bar",bar:2});expect(f.state.catches.at(-1)).toMatchObject({fromHand:[50,60,65],cost:1});
  });
  it("restarts paused bar with the same occurrence and failed status; ready pause does not start music",()=>{
    const f=factory();f.send({type:"pause"});f.send({type:"hand",hand:first});expect(f.state.liveHand).toEqual([]);f.send({type:"resume"});expect(f.state.phase).toBe("ready");
    f.start();f.bar(0);f.bar(1);f.bar(2);f.send({type:"pause"});const misses=f.state.misses;f.send({type:"hand",hand:g});expect(f.state.liveHand).toEqual(first);
    f.send({type:"resume"});f.bar(2,g);expect(f.state.tally).toMatchObject({score:100,combo:0,passed:2,onTime:1});expect(f.state.misses).toEqual(misses);expect(f.state.current).toMatchObject({occurrence:2,issuedBar:2,playingFromBar:2});
    f.send({type:"pause"});f.send({type:"resume"});f.bar(2,g);expect(f.state.tally.passed).toBe(2);expect(f.state.catches).toHaveLength(2);
  });
  it("cancels a pre-beat future catch on pause and doesn't duplicate issue, close, or end",()=>{
    const f=factory();f.start();f.bar(0);f.bar(1);f.send({type:"hand",hand:g});f.send({type:"open",bar:2});f.send({type:"pause"});
    expect(f.state.tally.score).toBe(100);expect(f.state.window).toBeNull();f.send({type:"resume"});f.bar(1);
    expect(f.state.tally.passed).toBe(1);f.bar(2);expect(f.state.tally.score).toBe(250);f.bar(2);expect(f.state.tally.passed).toBe(2);
  });
  it("abandon returns a single abandoned result with first failures present",()=>{
    const f=factory();f.start();f.bar(0);f.bar(1);f.bar(2);f.send({type:"abandon"});f.send({type:"abandon"});
    expect(resultOf(f.state).abandoned).toBe(true);expect(resultOf(f.state).linkRecords).toHaveLength(1);expect(f.effects.filter(e=>e.type==="end")).toHaveLength(1);
  });
  it("keeps a frozen prior state identical and deterministic for the same event",()=>{
    const f=factory();f.start();const before=JSON.stringify(f.state);Object.freeze(f.state);Object.freeze(f.state.liveHand);Object.freeze(f.state.tally);Object.freeze(f.state.picker.queue);
    expect(transition(f.state,{type:"open",bar:0})).toEqual(transition(f.state,{type:"open",bar:0}));expect(JSON.stringify(f.state)).toBe(before);
  });
  it("200 seeded randomized games satisfy score, moves, ordering and termination invariants",()=>{
    for(let i=0;i<200;i++) {
      const random=seededRandom(i);const f=factory({roundId:String(i),roundSeconds:45,tempo:[66,80,92][i%3]});f.start();
      let lastScore=0;
      for(let bar=0;bar<f.state.totalBars;bar++) {
        const curr=f.state.current;const next=!curr||curr.caught&&bar>=curr.playingFromBar!+curr.bars?f.state.picker.queue[0]:curr.chord;
        if(random()<.6)f.send({type:"hand",hand:chooseHint(f.state.voicedHand,next)});else f.send({type:"hand",hand:[48]});
        f.send({type:"open",bar});f.send({type:"bar",bar});
        if(random()<.3)f.send({type:"hand",hand:chooseHint(f.state.voicedHand,next)});
        f.send({type:"close",bar});f.send({type:"close",bar});
        expect(f.state.tally.score).toBeGreaterThanOrEqual(lastScore);lastScore=f.state.tally.score;checkInvariants(f.state);
      }
      f.send({type:"bar",bar:f.state.totalBars});expect(f.state.phase).toBe("ended");expect(f.effects.filter(e=>e.type==="end")).toHaveLength(1);
    }
  });
});
