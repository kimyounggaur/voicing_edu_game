import { describe, expect, it } from "vitest";
import { beginReview, createRoundReview, editReview, resetReview, roundReviews, selectPracticeReviews, submitReview, updateReviewDraft } from "../src/lib/reviewSession";
import { chordsForKey, parFor, placements } from "../src/lib/music";
import { fingersForHand, notesForFingers } from "../src/lib/fingers";
import { possibleLinks } from "../src/lib/picker";
import { statLinkId } from "../src/lib/stats";
import type { Miss } from "../src/lib/round";

const [ii,v] = chordsForKey("C");
const miss:Miss = {occurrence:2,firstBar:2,chordId:v.id,link:{fromId:ii.id,toId:v.id},fromHand:[62,65,72],attempted:[55,65,72],suggested:[55,65,71]};

describe("studio review",()=>{
  it("keeps the recorded original separate from editing and copies all input snapshots",()=>{
    const original=[55,65,72];
    const problem=createRoundReview("one",{...miss,attempted:original})!;
    const initial=beginReview(problem);
    original[2]=76;
    expect(problem.original).toEqual([55,65,72]);
    expect(Object.isFrozen(problem.original)).toBe(true);
    const edited=updateReviewDraft(editReview(initial),fingersForHand([55,65,71]));
    expect(problem.original).toEqual([55,65,72]);
    expect(notesForFingers(edited.draft)).toEqual([55,65,71]);
    expect(submitReview(edited).grade).toMatchObject({ok:true,kind:"ok.par",cost:1,par:1});
    const reset=resetReview(edited,true);
    expect(reset.phase).toBe("retryHidden");
    expect(notesForFingers(reset.draft)).toEqual(miss.fromHand);
    const retry=submitReview(updateReviewDraft(reset,fingersForHand([55,65,71])));
    expect(retry.phase).toBe("done");
    expect(problem.original).toEqual([55,65,72]);
  });
  it("accepts any valid solution, including longer voicings",()=>{
    const problem=createRoundReview("one",miss)!;
    const other=placements(v).find(p=>p.notes.some((n,i)=>n!==problem.suggested[i]))!.notes;
    const session=submitReview(updateReviewDraft(editReview(beginReview(problem)),fingersForHand(other)));
    expect(session.grade?.ok).toBe(true);
    expect(session.phase).toBe("edit");
    expect(submitReview(updateReviewDraft(resetReview(session,true),fingersForHand(other))).phase).toBe("done");
  });
  it("starts first-code and absent input review without fabricating a source or attempted note",()=>{
    const first:Miss = {...miss,occurrence:1,firstBar:0,chordId:ii.id,link:null,fromHand:null,attempted:[],suggested:[62,65,72]};
    const problem=createRoundReview("r",first)!;
    expect(problem.source).toBeNull();
    expect(problem.original).toEqual([]);
    expect(resetReview(beginReview(problem),true).draft).toEqual([]);
    expect(roundReviews("r",[miss,first]).map(p=>p.id)).toEqual([JSON.stringify(["r",1]),JSON.stringify(["r",2])]);
  });
  it("intersects active links, filters invalid and retired links, chooses lexicographically first smallest par",()=>{
    const links=possibleLinks(["C","F"]);
    const stats=Object.fromEntries(links.map(link=>[statLinkId(link.fromId,link.toId),{inReview:true,lastPlayed:null}]));
    const [cii,,ci]=chordsForKey("C");
    stats[statLinkId(ci.id,cii.id)]={inReview:true,lastPlayed:null};
    stats["not-valid"]={inReview:true,lastPlayed:null};
    const problems=selectPracticeReviews(2,["C","F"],stats);
    expect(problems).toHaveLength(links.length);
    expect(problems.every(p=>p.kind==="practice"&&p.original===null)).toBe(true);
    for (const problem of problems) {
      const source=problem.source!,target=problem.target;
      const sorted=placements(source).map(p=>p.notes).sort((a,b)=>parFor(a,target).cost-parFor(b,target).cost||a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
      expect(problem.start).toEqual(sorted[0]);
      expect(parFor(sorted[0],target).hands).toContainEqual(problem.suggested);
    }
    expect(selectPracticeReviews(1,["F"],stats)).toEqual([]);
  });
});
