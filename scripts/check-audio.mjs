/**
 * 출시 전 로컬 오디오 검사 (제품 앱에는 포함하지 않음).
 * npm ci; node scripts/check-audio.mjs; 출력 URL을 Chromium/Safari/Firefox에서 연다.
 * AudioVoices의 실제 Web Audio 렌더 경로와 원본 MP3로 계산한다. 기기 스피커 청취/지연 시험은 별도다.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const allowed = new Set(['audio','band','config','music']);
const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>오프라인 오디오 검증</title><body><h1>오프라인 오디오 검증</h1><pre id="report">측정 중...</pre><script type="module">
import { AudioVoices, planBandBar } from './audio.js';
import { SAMPLE_FILES } from './band.js';
const rate=44100;
const report=document.querySelector('#report');
const rms = (buffer,start=0,end=buffer.length) => Math.sqrt(buffer.slice(start,end).reduce((sum,v)=>sum+v*v,0)/Math.max(1,end-start));
function peak(buffer) { let p=0;for(const x of buffer)p=Math.max(p,Math.abs(x));return p; }
function db(ratio){return 20*Math.log10(ratio);}
async function run(){
  const decode = new OfflineAudioContext(1,rate,rate);
  const originals = new Map(); const failed=[];
  await Promise.all(SAMPLE_FILES.map(async ([midi,file])=>{
    try {const res=await fetch('./samples/'+file+'.mp3');if(!res.ok)throw Error('HTTP '+res.status); originals.set(midi,await decode.decodeAudioData(await res.arrayBuffer()));}
    catch(error){failed.push([file,String(error)]);}
  }));
  if (originals.size!==11) throw Error('원본 누락: '+JSON.stringify(failed));
  const make = (seconds=1, samples=originals) => {const ctx=new OfflineAudioContext(1,Math.ceil(rate*seconds),rate);const voices=new AudioVoices(ctx);for(const [m,b] of samples)if(!voices.putSample(m,b))throw Error('무음/손상 샘플: '+m);return {ctx,voices};};
  const render = async (kind, sampleMap=originals) => {const {ctx,voices}=make(1,sampleMap);kind(voices);return (await ctx.startRendering()).getChannelData(0);};
  const levels=[];
  for(let midi=48;midi<=76;midi++){
    const pcm=await render(v=>v.key(midi,0,.5));levels.push({midi,rms:rms(pcm,0,rate*.3)});
  }
  const sorted=levels.map(x=>x.rms).sort((a,b)=>a-b);
  const dense=make(4); dense.voices.chord([62,65,72],0,.6,'catch');
  planBandBar({rootPc:0,quality:'maj7',barIndex:0,nextRootPc:2,combo:20,hand:[60,64,71],at:0,beatSec:.75}).forEach(e=>dense.voices.band(e));
  dense.voices.signal('shortest',0);
  const densePcm=(await dense.ctx.startRendering()).getChannelData(0);
  const partial=new Map(originals);partial.delete(72);
  const fallback=await render(v=>v.key(72,0,.5),partial);
  const allFallback=await render(v=>v.key(72,0,.5),new Map());
  const canceled=make(); canceled.voices.key(60,.3,.6,'learn');canceled.voices.cancel('learn');
  const canceledPcm=(await canceled.ctx.startRendering()).getChannelData(0);
  const active=make();active.voices.chord([62,65,72],0,.55,'learn');active.voices.chord([55,65,71],.9,.55,'learn');
  const at=.1; const suspended=active.ctx.suspend(at).then(()=>{active.voices.cancel('learn');return active.ctx.resume();});
  const rendering=active.ctx.startRendering();await suspended;const activePcm=(await rendering).getChannelData(0);
  const activeTailPeak=peak(activePcm.slice(Math.ceil((at+.04)*rate)));
  // 피아노와 베이스는 각 0.3초, 별도 400Hz 저역 통과 결과로 비교.
  const piano=await render(v=>v.key(60,0,.6));
  const bass=await render(v=>v.bass(48,0,.75));
  async function lowpass(data){const ctx=new OfflineAudioContext(1,data.length,rate);const src=ctx.createBufferSource();src.buffer=ctx.createBuffer(1,data.length,rate);src.buffer.getChannelData(0).set(data);const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=400;src.connect(f).connect(ctx.destination);src.start();return (await ctx.startRendering()).getChannelData(0);}
  const lowPiano=await lowpass(piano),lowBass=await lowpass(bass);
  const result={samples:originals.size,notes:levels.length,levels,first300msRmsRangeDb:db(sorted.at(-1)/sorted[0]),densePeak:peak(densePcm),bassRelativeDb400Hz:db(rms(lowBass,0,rate*.3)/rms(lowPiano,0,rate*.3)),partialFallbackPeak:peak(fallback),allFallbackPeak:peak(allFallback),canceledPeak:peak(canceledPcm),canceledActiveVoices:canceled.voices.activeVoices,activeTailPeak,activeCanceledVoices:active.voices.activeVoices};
  report.textContent=JSON.stringify(result,null,2); report.dataset.complete='true';
  if(result.densePeak>=1||result.canceledPeak>1e-6||result.activeTailPeak>1e-6||result.partialFallbackPeak<=0||result.allFallbackPeak<=0)throw Error('오디오 검사 실패');
}
run().catch(error=>{report.textContent+='\\n'+String(error);report.dataset.complete='error';});
</script></body></html>`;
const server=createServer(async (req,res)=>{
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
    const mod=path.slice(1).replace(/\.js$/,'');
    if(allowed.has(mod)){
      const source=await readFile(resolve(root,'src/lib',mod+'.ts'),'utf8');
      const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText.replace(/from ['"]\.\/([a-z]+)['"]/g, "from './$1.js'");
      res.setHeader('Content-Type','text/javascript;charset=utf-8');res.end(js);return;
    }
    if(/^\/samples\/(C|Ds|Fs|A)[345]\.mp3$/.test(path)){res.setHeader('Content-Type','audio/mpeg');res.end(await readFile(resolve(root,'public',path.slice(1))));return;}
    res.statusCode=404;res.end('not found');
  }catch(e){res.statusCode=500;res.end(String(e));}
});
server.listen(Number(process.env.PORT??4179),'127.0.0.1',()=>console.log('Open http://127.0.0.1:'+server.address().port+'/ in a local browser.'));
