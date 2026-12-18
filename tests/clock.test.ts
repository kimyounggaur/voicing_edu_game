import { describe,expect,it } from "vitest";
import { BeatTimeline, MusicClock, type TimelineEvent } from "../src/lib/clock";
describe("continuous clock and bar transport",()=>{
  it("changes clock origins without jumping musical position",()=>{
    let performance=100,audio:number|null=null;
    const clock=new MusicClock(()=>performance,()=>audio);
    expect(clock.nowSec()).toBe(100);
    performance=101;audio=5;
    expect(clock.nowSec()).toBe(101);
    performance=101.5;audio=5.5;
    expect(clock.nowSec()).toBe(101.5);
    expect(clock.toAudioTime(102)).toBe(6);
    performance=103;audio=null;
    expect(clock.nowSec()).toBe(103);
  });
  it("uses exactly four count beats and 60 full bars",()=>{
    const t=new BeatTimeline(80,60,4,.1,.15);
    t.start(0,10);
    expect(t.countBeats(12.9).map(b=>b.at)).toEqual([10,10.75,11.5,12.25]);
    const events: TimelineEvent[]=[];
    t.advance(13+180-.1,e=>events.push(e));
    expect(events.filter(e=>e.type==="bar")).toHaveLength(60);
    expect(t.running).toBe(true);
    t.advance(13+180,e=>events.push(e));
    expect(events.filter(e=>e.type==="bar").at(-1)?.bar).toBe(60);
    expect(events.filter(e=>e.type==="open")).toHaveLength(60);
    expect(t.running).toBe(false);
  });
  it("includes both window boundaries and defers close until after its exact instant",()=>{
    const t=new BeatTimeline(80,3,4,.1,.15);
    const events: TimelineEvent[]=[];
    t.start(0,0);
    t.advance(2.899,e=>events.push(e));expect(events).toHaveLength(0);
    t.advance(2.9,e=>events.push(e));expect(events.map(e=>e.type)).toEqual(["open"]);
    t.advance(3.15,e=>events.push(e));expect(events.map(e=>e.type)).toEqual(["open","bar"]);
    t.advance(3.151,e=>events.push(e));expect(events.map(e=>e.type)).toEqual(["open","bar","close"]);
  });
  it("resumes on the same bar with no stale scheduled boundaries",()=>{
    const t=new BeatTimeline(80,60,4,.1,.15);
    t.start(0,0);
    const events: TimelineEvent[]=[];
    t.advance(8.8,e=>events.push(e));
    t.stop();t.advance(90,e=>events.push(e));
    t.start(1,90);
    const resumed: TimelineEvent[]=[];
    t.advance(93,e=>resumed.push(e));
    expect(resumed.map(e=>[e.type,e.bar])).toEqual([["open",1],["bar",1]]);
    expect(t.position(93).secondsLeft).toBe(177);
  });
});
