import { CONFIG } from './config';
import { SAMPLE_FILES, type BandEvent, bassRoot, midiFrequency, nearestSample, normaliseChannels, pitchRate } from './band';
export { planBandBar, type BandEvent } from './band';

export type AudioGroup = 'band' | 'catch' | 'learn' | 'result' | 'key' | 'signal' | 'count';
export type AudioSignal = 'correct' | 'wrong' | 'move' | 'miss' | 'shortest';
export type ListeningHand = { notes: readonly number[]; rootPc: number };
type WithAudioSession = Navigator & {audioSession?: {type: string}};

type Voice = {group: AudioGroup; start: number; gain: GainNode; sources: AudioScheduledSourceNode[]; nodes: AudioNode[]};
const {gains} = CONFIG;

/** 목적지와 독립적으로 재생 가능한 렌더러. 실시간/오프라인 컨텍스트가 같은 경로를 사용한다. */
export class AudioVoices {
  readonly buffers = new Map<number, AudioBuffer>();
  private voices = new Set<Voice>();
  private readonly master: GainNode;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(readonly ctx: BaseAudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = .78;
    this.master.connect(ctx.destination);
  }
  get activeVoices() { return this.voices.size; }

  /** 원본은 건드리지 않고 0.5초 RMS가 가장 큰 채널을 단일 채널로 복사한다. */
  putSample(base: number, source: AudioBuffer): boolean {
    const channels = Array.from({length:source.numberOfChannels}, (_,c) => source.getChannelData(c));
    const normal = normaliseChannels(channels, source.sampleRate);
    if (!normal.usable) return false;
    const mono = this.ctx.createBuffer(1, source.length, source.sampleRate);
    mono.getChannelData(0).set(normal.data);
    this.buffers.set(base,mono);
    return true;
  }

  private register(group: AudioGroup, start: number, amp: GainNode, sources: AudioScheduledSourceNode[], nodes: AudioNode[], duration: number, offset?: number) {
    const voice: Voice = {group,start,gain:amp,sources,nodes};
    this.voices.add(voice);
    let remaining = sources.length;
    const ended = () => {
      if (--remaining !== 0) return;
      this.voices.delete(voice);
      for (const node of nodes) node.disconnect();
      amp.disconnect();
    };
    amp.connect(this.master);
    for (const s of sources) {
      s.onended = ended;
      if (offset !== undefined) (s as AudioBufferSourceNode).start(start,offset);
      else s.start(start);
      s.stop(start+duration);
    }
  }

  key(midi: number, at: number, volume: number, group: AudioGroup = 'key') {
    if (!Number.isFinite(at) || !Number.isFinite(midi)) return;
    const ctx = this.ctx;
    const t = Math.max(at,ctx.currentTime);
    const base = nearestSample(midi);
    const sample = this.buffers.get(base);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume,t);
    if (sample) {
      const source = ctx.createBufferSource();
      source.buffer = sample;
      source.playbackRate.setValueAtTime(pitchRate(midi,base),t);
      g.gain.setTargetAtTime(0,t+1.6,.35);
      source.connect(g);
      this.register(group,t,g,[source],[source],3,Math.min(CONFIG.sampleOffsetSec,sample.duration/2));
      return;
    }
    // 샘플이 하나라도 실패했다면 원래 위치만 합성 피아노로 대신한다.
    // 부드러운 사인 기본음 + 감쇠하는 2·3차 배음. 강한 입력에서도 클리핑하지 않는다.
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(.17*volume,t+.004);
    g.gain.setTargetAtTime(0,t+.012,.22);
    const sources: OscillatorNode[] = [];
    const nodes: AudioNode[] = [];
    [1,2,3].forEach((harmonic,index) => {
      const osc = ctx.createOscillator(), mix = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(midiFrequency(midi)*harmonic,t);
      mix.gain.value = [1,.22,.08][index];
      osc.connect(mix).connect(g); sources.push(osc); nodes.push(osc,mix);
    });
    this.register(group,t,g,sources,nodes,1.5);
  }

  chord(notes: readonly number[], at: number, volume: number, group: AudioGroup, roll: number = CONFIG.rollSec) {
    [...notes].sort((a,b)=>a-b).forEach((m,i)=>this.key(m,at+i*roll,volume,group));
  }

  bass(midi: number, at: number, beatSec: number, group: AudioGroup='band') {
    const ctx = this.ctx, t = Math.max(at,ctx.currentTime), duration = Math.max(.08,beatSec*.92);
    const filter = ctx.createBiquadFilter();
    filter.type='lowpass'; filter.frequency.value=1500; filter.Q.value=.5;
    const amp = ctx.createGain();
    // 베이스는 피아노보다 뒤로 물러나고 타격 후 음이 자연스럽게 사라진다.
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(gains.bass*.28,t+.007);
    amp.gain.exponentialRampToValueAtTime(.001,t+duration-.01);
    amp.gain.linearRampToValueAtTime(0,t+duration);
    const sources: OscillatorNode[] = [];
    const nodes: AudioNode[] = [filter];
    for (const [type,mix] of [['sawtooth',.7],['triangle',.3]] as const) {
      const osc=ctx.createOscillator(), g=ctx.createGain();
      osc.type=type; osc.frequency.value=midiFrequency(midi); g.gain.value=mix;
      osc.connect(g).connect(filter); sources.push(osc); nodes.push(osc,g);
    }
    filter.connect(amp);
    this.register(group,t,amp,sources,nodes,duration);
  }

  private noise() {
    if (this.noiseBuffer) return this.noiseBuffer;
    const n = Math.ceil(this.ctx.sampleRate*.6), b = this.ctx.createBuffer(1,n,this.ctx.sampleRate), data = b.getChannelData(0);
    let state=0x74b1a1cb;
    for(let i=0;i<n;i++){state^=state<<13;state^=state>>>17;state^=state<<5;data[i]=(state>>>0)/0x80000000-1;}
    this.noiseBuffer=b;
    return b;
  }
  noiseHit(at: number, volume: number, hz: number, duration: number, filterType: BiquadFilterType, group: AudioGroup) {
    const ctx=this.ctx,t=Math.max(at,ctx.currentTime),source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();
    source.buffer=this.noise(); filter.type=filterType; filter.frequency.value=Math.min(hz,ctx.sampleRate*.45); filter.Q.value=.8;
    g.gain.setValueAtTime(volume*.17,t);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration-.005);
    g.gain.linearRampToValueAtTime(0,t+duration);
    source.connect(filter).connect(g);
    this.register(group,t,g,[source],[source,filter],duration,0);
  }
  band(e: BandEvent) {
    if (e.kind==='bass') this.bass(e.midi,e.at,e.beatSec);
    else if (e.kind==='hat') this.noiseHit(e.at,gains.hat,7000,.12,'highpass','band');
    else if (e.kind==='ride') this.noiseHit(e.at,gains.ride,6200,.35,'bandpass','band');
    else if(e.kind==='comp') this.chord(e.notes,e.at,gains.comping,'band');
  }
  countIn(at:number,index:number) { this.noiseHit(at,gains.countIn,index===-4||index===0?2400:1800,.055,'bandpass','count'); }
  signal(kind:AudioSignal,at:number) {
    const signals: Record<AudioSignal,[number,number,number]> = {correct:[1.2,4200,.04],wrong:[.85,1100,.10],move:[.6,2400,.035],miss:[1.8,800,.15],shortest:[1.4,6500,.065]};
    const [gain,hz,duration]=signals[kind];
    this.noiseHit(at,gain,hz,duration,'bandpass','signal');
  }
  cancel(group?: AudioGroup) {
    const now=this.ctx.currentTime;
    for(const voice of [...this.voices]) {
      if(group && voice.group!==group) continue;
      this.voices.delete(voice);
      // 아직 재생되지 않은 노드도 즉시 정지. 활성 노드는 35ms 이내 짧은 감쇠로 제거.
      const at=voice.start>now?now:now+.035;
      try {
        if(voice.start<=now){
          if (typeof voice.gain.gain.cancelAndHoldAtTime==='function') voice.gain.gain.cancelAndHoldAtTime(now);
          else {
            voice.gain.gain.cancelScheduledValues(now);
            voice.gain.gain.setValueAtTime(voice.gain.gain.value,now);
          }
          voice.gain.gain.linearRampToValueAtTime(0,at);
        }
      } catch { /* 이미 종료된 게인 노드 */ }
      for(const source of voice.sources) {
        try { source.stop(at); } catch { /* 이미 종료된 노드 */ }
      }
    }
  }
}

export class Piano {
  private ctx: AudioContext | null = null;
  private voices: AudioVoices | null = null;
  private readonly loadedBytes = new Map<number, ArrayBuffer>();
  private loadingBytes: Promise<ReadonlyMap<number, ArrayBuffer>> | null = null;
  private nextRetryAt = 0;
  private loadingSamples: Promise<void> | null = null;
  private awakening: Promise<void> | null = null;
  private pending: {deadline:number; group:AudioGroup; run:()=>void} | null = null;
  private listeners = new Set<(state:AudioContextState)=>void>();
  private sound = true;
  loaded = false;
  get enabled() {return this.sound;}
  set enabled(on: boolean) {this.sound=on;if(!on)this.cancel();}
  get activeVoices() {return this.voices?.activeVoices ?? 0;}
  get sampleCount() {return this.voices?.buffers.size??0;}

  /** 제스처 경계에서만 호출된다. SSR/무음에서는 AudioContext를 만들지 않는다. */
  private context() {
    if(this.ctx?.state==='closed'){
      this.ctx=null;this.voices=null;this.loadingSamples=null;this.awakening=null;this.loaded=false;
    }
    if(this.ctx)return this.ctx;
    if(typeof window==='undefined'||!this.enabled)return null;
    const AC=window.AudioContext ?? (window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!AC)return null;
    try {
      const nav=navigator as WithAudioSession;
      if(nav.audioSession)nav.audioSession.type='playback';
    } catch {/* 지원하지 않는 쓰기 */}
    try {
      const context=new AC({latencyHint:'interactive'});
      this.ctx=context;this.voices=new AudioVoices(context);
      context.addEventListener('statechange',()=>{
        if(this.ctx!==context)return;
        this.flushPending();
        for(const fn of this.listeners)fn(context.state);
      });
    } catch {this.ctx=null;this.voices=null;}
    return this.ctx;
  }

  now():number|null {return this.enabled && this.ctx?.state==='running' ? this.ctx.currentTime : null;}
  onStateChange(cb:(state:AudioContextState)=>void):()=>void {this.listeners.add(cb);return ()=>{this.listeners.delete(cb);};}

  /** 네트워크는 미리 시작해도 좋지만 소리 장치를 열지 않는다. */
  private preload() {
    if(this.loadedBytes.size===SAMPLE_FILES.length)return Promise.resolve(this.loadedBytes);
    if(this.loadingBytes)return this.loadingBytes;
    if(typeof document==='undefined')return Promise.resolve(this.loadedBytes);
    const now=typeof performance!=='undefined'?performance.now():Date.now();
    if(this.nextRetryAt>now)return Promise.resolve(this.loadedBytes);
    const missing=SAMPLE_FILES.filter(([note])=>!this.loadedBytes.has(note));
    const run=Promise.all(missing.map(async ([note,file])=>{
      try {
        const res=await fetch(new URL(`samples/${file}.mp3`,document.baseURI).toString());
        if(!res.ok)throw new Error(`HTTP ${res.status}`);
        return [note,await res.arrayBuffer()] as const;
      } catch {return null;}
    })).then(data=>{
      for(const entry of data)if(entry)this.loadedBytes.set(entry[0],entry[1]);
      const after=typeof performance!=='undefined'?performance.now():Date.now();
      this.nextRetryAt=this.loadedBytes.size<SAMPLE_FILES.length?after+10_000:0;
      return this.loadedBytes;
    }).finally(()=>{
      if(this.loadingBytes===run)this.loadingBytes=null;
    });
    this.loadingBytes=run;
    return run;
  }
  load():Promise<void> {
    const bytes=this.preload(), ctx=this.ctx, voices=this.voices;
    if(!ctx||!voices)return bytes.then(()=>{});
    if(this.loadingSamples)return this.loadingSamples;
    if(voices.buffers.size===SAMPLE_FILES.length){this.loaded=true;return Promise.resolve();}
    const run=bytes.then(async sources=>{
      const pending=[...sources].filter(([note])=>!voices.buffers.has(note));
      await Promise.all(pending.map(async ([note,data])=>{
        if(this.ctx!==ctx||this.voices!==voices)return;
        try {
          const decoded=await ctx.decodeAudioData(data.slice(0));
          if(this.ctx===ctx&&this.voices===voices)voices.putSample(note,decoded);
        } catch {/* 이 원본 위치만 합성 */}
      }));
      if(this.ctx===ctx&&this.voices===voices)this.loaded=voices.buffers.size===SAMPLE_FILES.length;
    }).finally(()=>{
      if(this.loadingSamples===run)this.loadingSamples=null;
    });
    this.loadingSamples=run;
    return run;
  }
  /** 로딩/깨우기 대기 상한. 시간 초과 시 합성 또는 무음으로 계속. */
  async ready():Promise<void> {
    if(!this.enabled)return;
    let timer: ReturnType<typeof setTimeout>|undefined;
    try {
      await Promise.race([Promise.all([this.load(),this.awakening??Promise.resolve()]),new Promise<void>(resolve=>{timer=setTimeout(resolve,CONFIG.audioReadySec*1000);})]);
    } finally {if(timer!==undefined)clearTimeout(timer);}
  }
  unlock() {
    const ctx=this.context();
    if(!ctx||!this.enabled)return;
    if(ctx.state!=='running'&&!this.awakening){
      // 실제 user gesture 스택 안에서 resume 호출. iOS용 무음 1샘플도 같은 최초 세션에서 한 번만.
      try {
        const s=ctx.createBufferSource();s.buffer=ctx.createBuffer(1,1,ctx.sampleRate);s.connect(ctx.destination);s.onended=()=>s.disconnect();s.start();
        this.awakening=ctx.resume().catch(()=>{}).finally(()=>{this.awakening=null;this.flushPending();});
      } catch {/* 장치가 불가능해도 게임 진행 */}
    }
    void this.load();
  }
  private flushPending(){
    if(this.now()===null)return;
    const pending=this.pending;this.pending=null;
    if(pending&&performance.now()<=pending.deadline)pending.run();
  }
  private immediate(group:AudioGroup,fn:(at:number)=>void) {
    if(!this.enabled||!this.ctx)return;
    const now=this.now();
    if(now!==null){this.flushPending();fn(now);return;}
    // 단 한 번의 첫 입력만 보관하고 0.6초가 지난 예약은 버린다.
    if(!this.pending||performance.now()>this.pending.deadline) {
      this.pending={group,deadline:performance.now()+CONFIG.audioReadySec*1000,run:()=>{const t=this.now();if(t!==null)fn(t);}};
    }
  }
  play(midi:number,gain:number=gains.key,delay=0,group:AudioGroup='key') {
    this.immediate(group,t=>this.voices?.key(midi,t+delay,gain,group));
  }
  chord(notes:readonly number[],roll:number=CONFIG.rollSec) {
    this.immediate('learn',t=>this.voices?.chord([...notes],t,gains.learnCurrent,'learn',roll));
  }
  scheduleChord(notes:readonly number[],at:number,gain:number=gains.caught,group:AudioGroup='catch') {
    if(this.now()!==null)this.voices?.chord([...notes],at,gain,group);
  }
  band(event:BandEvent){if(this.now()!==null)this.voices?.band(event);}
  countIn(at:number,beatIndex:number){if(this.now()!==null)this.voices?.countIn(at,beatIndex);}
  signal(kind:AudioSignal,at?:number){if(at!==undefined){if(this.now()!==null)this.voices?.signal(kind,at);}else this.immediate('signal',t=>this.voices?.signal(kind,t));}
  listen(previous:readonly number[]|null,current:readonly number[],delay=0,group:AudioGroup='learn') {
    this.cancel(group);
    const before=previous?[...previous]:[],after=[...current];
    this.immediate(group,t=>{
      if(before.length)this.voices?.chord(before,t+delay,gains.learnPrevious,group);
      if(after.length)this.voices?.chord(after,t+delay+(before.length?CONFIG.listenIntervalSec:0),gains.learnCurrent,group);
    });
  }
  /** For an A/B comparison after ready(): schedule on the actual audio clock or show silently.
   * Unlike a first keyboard input this timeline must never begin later on resume. */
  listenPrepared(previous:readonly number[]|null,current:readonly number[],group:AudioGroup='result') {
    this.cancel(group);
    const at=this.now();
    if(at===null)return null;
    const before=previous?[...previous]:[],after=[...current];
    if(before.length)this.voices?.chord(before,at,gains.learnPrevious,group);
    const arrival=at+(before.length?CONFIG.listenIntervalSec:0);
    if(after.length)this.voices?.chord(after,arrival,gains.learnCurrent,group);
    return {start:at,arrival};
  }
  listenCycle(hands:readonly ListeningHand[],delay=.3,group:AudioGroup='learn') {
    this.cancel(group);
    const cycle=hands.map(h=>({...h,notes:[...h.notes]}));
    this.immediate(group,t=>{
      cycle.forEach((hand,i)=>{
        if(!hand.notes.length)return;
        const at=t+delay+i;
        this.voices?.bass(bassRoot(hand.rootPc),at,.9,group);
        this.voices?.chord(hand.notes,at,gains.learnCurrent,group);
      });
    });
  }
  cancel(group?:AudioGroup){if(!group||this.pending?.group===group)this.pending=null;this.voices?.cancel(group);}
}
export const piano = new Piano();
export function isIOS():boolean {
  if(typeof navigator==='undefined')return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}
