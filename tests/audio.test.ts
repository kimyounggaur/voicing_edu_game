import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioVoices, Piano } from '../src/lib/audio';

/** No audio hardware is needed to check gesture ownership, delayed first input, and cancellation. */
class Param {
  value=0;
  setValueAtTime=vi.fn(); linearRampToValueAtTime=vi.fn(); exponentialRampToValueAtTime=vi.fn();
  setTargetAtTime=vi.fn(); cancelAndHoldAtTime=vi.fn(); cancelScheduledValues=vi.fn();
}
class Node {
  gain=new Param();frequency=new Param();Q=new Param();playbackRate=new Param();
  onended: (()=>void)|null=null;
  buffer: unknown;type='';
  connect=vi.fn((target:Node)=>target);disconnect=vi.fn();start=vi.fn();stop=vi.fn();
}
class FakeContext {
  state: AudioContextState='suspended'; currentTime=10;sampleRate=1000; destination=new Node();
  sources:Node[]=[];
  listeners: (()=>void)[]=[];
  resolveWake:()=>void=()=>{};
  createGain=()=>new Node(); createBiquadFilter=()=>new Node();
  createOscillator=()=>{const source=new Node();this.sources.push(source);return source;};
  createBufferSource=()=>{const source=new Node();this.sources.push(source);return source;};
  createBuffer=(_channels:number,length:number,sampleRate:number)=>({duration:length/sampleRate,getChannelData:()=>new Float32Array(length)});
  addEventListener=(_name:string,callback:()=>void)=>{this.listeners.push(callback);};
  resume=vi.fn(()=>new Promise<void>(resolve=>{this.resolveWake=resolve;}));
  decodeAudioData=vi.fn(async ()=>({numberOfChannels:1,sampleRate:1000,length:1000,getChannelData:()=>new Float32Array(1000).fill(.2)}));
  wake(){this.state='running';this.resolveWake();this.listeners.forEach(cb=>cb());}
}
function setup(status:number){
  const holder:{ctx?:FakeContext}={};
  vi.stubGlobal('window',{AudioContext: class extends FakeContext {constructor(){super();holder.ctx=this;}}});
  vi.stubGlobal('document',{baseURI:'https://example.test/path/'});
  vi.stubGlobal('fetch',vi.fn(async ()=>({ok:status===200,status,arrayBuffer:async()=>new ArrayBuffer(4)})));
  return {piano:new Piano(),context:()=>holder.ctx};
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

describe('first gesture, audio fallback, and cancellation',()=>{
  it('preloads bytes from relative path without creating a context and only unlocks once',async ()=>{
    const {piano,context}=setup(200);
    await piano.load();expect(context()).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(11);expect(fetch).toHaveBeenCalledWith('https://example.test/path/samples/C5.mp3');
    piano.unlock();piano.unlock();expect(context()!.resume).toHaveBeenCalledTimes(1);
    context()!.wake();await piano.ready();expect(piano.sampleCount).toBe(11);expect(fetch).toHaveBeenCalledTimes(11);
  });
  it('retains only the first input during wake and cancels the sound when muted',async()=>{
    const {piano,context}=setup(404);piano.unlock();piano.play(60);piano.play(64);piano.play(67);
    expect(piano.activeVoices).toBe(0);context()!.wake();await piano.ready();
    expect(piano.sampleCount).toBe(0);expect(piano.activeVoices).toBe(1);
    expect(context()!.sources).toHaveLength(4); // unlock + three harmonic oscillators of a single fallback key
    piano.enabled=false;expect(piano.activeVoices).toBe(0);piano.play(62);expect(piano.activeVoices).toBe(0);
  });
  it('expires stale inputs after .6s and ready does not block progress',async()=>{
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']});
    const {piano,context}=setup(404);piano.unlock();piano.play(60);
    const ready=piano.ready();await vi.advanceTimersByTimeAsync(601);await ready;
    context()!.wake();await Promise.resolve();expect(piano.activeVoices).toBe(0);
    piano.play(60);expect(piano.activeVoices).toBe(1);
  });
  it('aligns prepared comparison to the actual audio clock, without late replay',async()=>{
    const {piano,context}=setup(404);piano.unlock();
    expect(piano.listenPrepared([62,65,72],[55,65,71])).toBeNull();
    context()!.wake();await piano.ready();expect(piano.activeVoices).toBe(0);
    expect(piano.listenPrepared([62,65,72],[55,65,71])).toEqual({start:10,arrival:10.9});
    expect(piano.activeVoices).toBe(6);
    expect(piano.listenPrepared(null,[60,64,71])).toEqual({start:10,arrival:10});
    expect(piano.activeVoices).toBe(3);
  });
  it('reports context interruption and cancels only the named group',async()=>{
    const {piano,context}=setup(404);piano.unlock();context()!.wake();await piano.ready();
    const changes=vi.fn();const off=piano.onStateChange(changes);piano.play(60);piano.scheduleChord([62,65,72],11,.6,'catch');
    expect(piano.activeVoices).toBe(4);piano.cancel('catch');expect(piano.activeVoices).toBe(1);
    context()!.state='suspended';context()!.listeners.forEach(cb=>cb());expect(piano.now()).toBeNull();expect(changes).toHaveBeenCalledWith('suspended');
    off();piano.cancel();expect(piano.activeVoices).toBe(0);
  });
  it('anchors gain before ramping when cancelAndHoldAtTime is missing and stops sibling sources after a throw',()=>{
    const ctx=new FakeContext();
    ctx.state='running';
    const order:string[]=[];
    const createGain=()=>{
      const node=new Node();
      node.gain.value=0.42;
      (node.gain as {cancelAndHoldAtTime?:unknown}).cancelAndHoldAtTime=undefined;
      node.gain.cancelScheduledValues=vi.fn(()=>{order.push('cancelScheduledValues');});
      node.gain.setValueAtTime=vi.fn(()=>{order.push('setValueAtTime');});
      node.gain.linearRampToValueAtTime=vi.fn(()=>{order.push('linearRampToValueAtTime');});
      return node;
    };
    ctx.createGain=createGain;
    const voices=new AudioVoices(ctx as unknown as BaseAudioContext);
    voices.key(60,9,0.5,'key');
    expect(ctx.sources).toHaveLength(3);
    order.length=0;
    ctx.sources[0].stop=vi.fn(()=>{throw new Error('already stopped');});
    voices.cancel('key');
    expect(order).toEqual(['cancelScheduledValues','setValueAtTime','linearRampToValueAtTime']);
    expect(ctx.sources[1].stop).toHaveBeenCalledWith(10.035);
    expect(ctx.sources[2].stop).toHaveBeenCalledWith(10.035);
  });
  it('throttles retries after preload failure and recovers missing samples after cooldown',async()=>{
    vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance']});
    const holder:{ctx?:FakeContext}={};
    let ok=false;
    const fetchMock=vi.fn(async ()=>({ok,status:ok?200:503,arrayBuffer:async()=>new ArrayBuffer(4)}));
    vi.stubGlobal('window',{AudioContext: class extends FakeContext {constructor(){super();holder.ctx=this;}}});
    vi.stubGlobal('document',{baseURI:'https://example.test/path/'});
    vi.stubGlobal('fetch',fetchMock);
    const piano=new Piano();
    piano.unlock();
    await piano.load();
    expect(fetchMock).toHaveBeenCalledTimes(11);
    expect(piano.sampleCount).toBe(0);
    expect(piano.loaded).toBe(false);
    await piano.load();
    expect(fetchMock).toHaveBeenCalledTimes(11);
    ok=true;
    await vi.advanceTimersByTimeAsync(10_001);
    await piano.load();
    expect(fetchMock).toHaveBeenCalledTimes(22);
    expect(piano.sampleCount).toBe(11);
    expect(piano.loaded).toBe(true);
  });
});
