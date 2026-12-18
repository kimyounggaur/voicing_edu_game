import {describe,it,expect} from "vitest";
import {GameDriver, type GameAudioPort, silentGameAudio} from "../src/lib/gameDriver";
import {createRound, type RoundResult} from "../src/lib/round";
import {buildPicker} from "../src/lib/picker";
import type {BandEvent} from "../src/lib/band";
const hands:Record<string,readonly number[]>={Dm7:[62,65,72],G7:[55,65,71],Cmaj7:[60,64,71]};
const create=(audio:GameAudioPort=silentGameAudio,tempo=80,roundSeconds=180,bars:"auto"|1|2="auto")=>{
  let t=0;const results:RoundResult[]=[];
  const driver=new GameDriver(createRound(buildPicker({learnedKeys:["C"],unlockedCount:1,seed:42}),{roundId:"fake",tempo,roundSeconds,bars}),{nowSec:()=>t},audio,r=>results.push(r));
  return {driver,results,now:()=>t,advanceTo:(n:number)=>{t=n;driver.poll();},hand:(notes:readonly number[],at:number)=>{t=at;driver.hand(notes);}};
};
describe("single-clock integration",()=>{
  it("does not start from 0, 1, 2, or invalid 3 notes; preserves first hand until the beat",()=>{
    const fake=create(),{driver}=fake;
    fake.hand([],0);fake.hand([62],.1);fake.hand([62,65],.2);fake.hand([62,65,69],.3);
    expect(driver.state.phase).toBe("ready");
    fake.hand(hands.Dm7,.4);expect(driver.state.phase).toBe("countIn");
    expect(driver.state.tally.score).toBe(0);
    fake.advanceTo(3.3);expect(driver.state.tally.score).toBe(0);
    fake.advanceTo(3.4);expect(driver.state.tally.score).toBe(100);
  });

  it.each([[-.100,true],[-.05,true],[0,true],[.149,true],[.15,true],[.151,false]])("honors exact first beat acceptance at delta %s", (delta,onTime)=>{
    const fake=create();
    fake.hand(hands.Dm7,0);fake.hand([],1);
    fake.hand(hands.Dm7,3+delta);
    fake.advanceTo(3.2);
    expect(fake.driver.state.tally.onTime).toBe(onTime?1:0);
  });

  it("captures a transient hand inside the window even if next poll finds two notes",()=>{
    const fake=create();
    fake.hand(hands.Dm7,0);fake.hand([],2);
    fake.advanceTo(2.885);
    fake.hand(hands.Dm7,2.905);fake.hand([62,65],2.91);
    expect(fake.driver.state.tally.passed).toBe(0);
    fake.advanceTo(3.01);expect(fake.driver.state.tally.score).toBe(100);
    expect(fake.driver.state.liveHand).toEqual([62,65]);
  });

  it("doesn't score a hand only before window and restores same bar after pause",()=>{
    const fake=create();
    fake.hand(hands.Dm7,0);fake.hand([],2);fake.hand(hands.Dm7,2.899);fake.hand([],2.8999);
    fake.advanceTo(3.16);expect(fake.driver.state.tally.onTime).toBe(0);
    fake.driver.pause();fake.hand(hands.Dm7,10);expect(fake.driver.state.liveHand).toEqual([]);
    fake.driver.resume();fake.hand(hands.Dm7,12.95);
    fake.advanceTo(13.1);
    expect(fake.driver.state.tally.score).toBe(0);expect(fake.driver.state.current?.caught).toBe(true);
    expect(fake.driver.state.tally.passed).toBe(1);
    expect(fake.driver.state.catches[0]?.onTime).toBe(false);
  });

  it.each([
    [80,180,"auto",60,41,19300,240,120,358,126],
    [92,90,"auto",35,22,7900,140,70,158,51],
    [92,90,1,35,27,10900,140,70,200,69],
  ] as const)("reproduces whole round band event totals at %s BPM / %ss / %s",
  (tempo,seconds,bars,barCount,codes,score,bass,hat,ride,comp)=>{
    const band:BandEvent[]=[]; const chords:{at:number;notes:readonly number[];kind:string}[]=[];
    const count:number[]=[];
    const audio:GameAudioPort={
      ...silentGameAudio,band:e=>band.push(e),count:(at)=>count.push(at),
      chord:(notes,at,kind)=>{chords.push({notes,at,kind});return true;},
    };
    const {driver,results,hand,advanceTo}=create(audio,tempo,seconds,bars);
    hand(hands.Dm7,0);
    const first=driver.timeline.barAt(0), barSec=driver.timeline.barSec,end=first+barCount*barSec;
    const events:{time:number; hand?:readonly number[]}[]=[];
    // 25ms polling plus exact bar lead trigger: deterministic fake clock, no sleeps.
    for(let t=.025;t<=end+.03;t+=.025)events.push({time:t});
    for(let bar=0;bar<barCount;bar++)events.push({time:first+bar*barSec-.101,hand:[]});
    events.sort((a,b)=>a.time-b.time);
    for(const event of events){
      if(event.hand){
        const s=driver.state,c=s.current;
        const next=(!c||c.caught&&c.playingFromBar!==null&&s.bar+1>=c.playingFromBar+c.bars)?s.picker.queue[0]:c.chord;
        hand(hands[next.id],event.time);
      } else advanceTo(event.time);
    }
    expect(results).toHaveLength(1);
    expect(results[0].tally.onTime).toBe(codes);
    expect(results[0].tally.score).toBe(score);
    expect(count).toHaveLength(4);
    expect(chords.filter(c=>c.kind==="catch")).toHaveLength(codes);
    expect(band.filter(e=>e.kind==="bass")).toHaveLength(bass);
    expect(band.filter(e=>e.kind==="hat")).toHaveLength(hat);
    expect(band.filter(e=>e.kind==="ride")).toHaveLength(ride);
    expect(band.filter(e=>e.kind==="comp").length*3).toBe(comp);
  });
});

it("does not replay a past ride hit when a grace-window success crosses a combo threshold",()=>{
  const band:BandEvent[]=[];
  const audio:GameAudioPort={...silentGameAudio,band:e=>band.push(e),chord:()=>true};
  const f=create(audio);f.hand(hands.Dm7,0);
  const target=f.driver.timeline.barAt(10);
  const events:{time:number;hand?:readonly number[]}[]=[];
  for(let t=.025;t<target+f.driver.timeline.barSec;t+=.025) events.push({time:t});
  for(const [bar,chord] of [[2,"G7"],[4,"Cmaj7"],[8,"Dm7"]] as const)
    events.push({time:f.driver.timeline.barAt(bar)-.101,hand:hands[chord]});
  // Five is the first ride threshold. The new hand arrives after its first beat.
  events.push({time:target+.020,hand:hands.G7});events.sort((a,b)=>a.time-b.time);
  for(const e of events) if(e.hand)f.hand(e.hand,e.time);else f.advanceTo(e.time);
  expect(f.driver.state.tally.combo).toBe(5);
  const rides=band.filter(e=>e.kind==="ride"&&e.at>=target&&e.at<target+f.driver.timeline.barSec);
  expect(rides).toHaveLength(5);
  expect(rides.every(e=>e.at>target+.02)).toBe(true);
  expect(f.driver.state.catches.at(-1)).toMatchObject({onTime:true,caughtBar:10});
});
