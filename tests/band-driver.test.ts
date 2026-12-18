import {expect,it,describe} from 'vitest';
import {GameDriver, type GameAudioPort} from '../src/lib/gameDriver';
import {buildPicker} from '../src/lib/picker';
import {createRound, type RoundResult} from '../src/lib/round';
import type {BandEvent} from '../src/lib/band';
const hands:Record<string,readonly number[]>={Dm7:[62,65,72],G7:[55,65,71],Cmaj7:[60,64,71]};

function simulate(tempo:number,roundSeconds:number,bars:'auto'|1,lateFifth=false) {
  let now=0,result:RoundResult|null=null;
  const chords:{notes:readonly number[];at:number}[]=[],band:BandEvent[]=[],count:number[]=[];
  const audio:GameAudioPort={count:at=>count.push(at),chord:(notes,at)=>{chords.push({notes,at});return true;},band:event=>band.push(event),signal:()=>{},cancel:()=>{}};
  const driver=new GameDriver(createRound(buildPicker({unlockedCount:1,learnedKeys:['C'],seed:0}),{roundId:'audio-test',tempo,roundSeconds,bars}),{nowSec:()=>now},audio,r=>{result=r;});
  driver.hand(hands.Dm7);
  let polls=1;
  const pollTo=(until:number)=>{while(polls*.025<until-1e-9){now=polls++*.025;driver.poll();}now=until;driver.poll();};
  for(let bar=0;bar<driver.state.totalBars;bar++){
    const at=driver.timeline.barAt(bar);pollTo(at-.14);
    const current=driver.state.current;
    if(!current||current.caught&&bar>=current.playingFromBar!+current.bars){
      const next=driver.state.picker.queue[0];
      if(lateFifth&&driver.state.tally.passed===4) {pollTo(at+.1);driver.hand(hands[next.id]);}else driver.hand(hands[next.id]);
    }
    pollTo(at+.2);
  }
  pollTo(driver.timeline.barAt(driver.state.totalBars));
  if(!result)throw Error('Game did not complete');
  return {result:result as RoundResult,chords,band,count};
}

describe('real transport scheduling – C3 event counts',()=>{
  it.each([[80,180,'auto',60,41,358,126],[92,90,'auto',35,22,158,51],[92,90,1,35,27,200,69]] as const)('schedules complete %i BPM / %i s / %s', (tempo,sec,bars,total,expectedCodes,rides,compNotes)=>{
    const run=simulate(tempo,sec,bars);
    expect(run.result.tally.passed).toBe(expectedCodes);expect(run.result.tally.onTime).toBe(expectedCodes);
    expect(run.count).toHaveLength(4);expect(run.chords).toHaveLength(expectedCodes);
    expect(run.band.filter(e=>e.kind==='bass')).toHaveLength(total*4);expect(run.band.filter(e=>e.kind==='hat')).toHaveLength(total*2);
    expect(run.band.filter(e=>e.kind==='ride')).toHaveLength(rides);
    expect(run.band.reduce((n,e)=>n+(e.kind==='comp'?e.notes.length:0),0)).toBe(compNotes);
    for (const chord of run.chords) expect(run.band.some(e=>e.kind==='bass'&&Math.abs(e.at-chord.at)<1e-8)).toBe(true);
  });
  it('late-in-window success never piles up earlier ride hits',()=>{
    const run=simulate(80,180,'auto',true);
    expect(run.result.tally.onTime).toBe(41);
    const fifth=run.chords[4];
    expect(run.band.filter(e=>e.kind==='ride'&&e.at<fifth.at).length).toBe(0);
    expect(run.band.some(e=>e.kind==='ride'&&e.at>fifth.at)).toBe(true);
  });
});
