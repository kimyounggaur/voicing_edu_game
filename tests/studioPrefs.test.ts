import { describe, expect, it } from "vitest";
import { createStudioPrefsStore, parseStudioPrefs, STUDIO_KEY, validateResume } from "../src/store/studioPrefs";
import type { LessonResume } from "../src/lib/lessonResume";
const ctx = { unlockedCount: 1, learnedKeys: [] };
const resume: LessonResume = { key:"C", courseRevision:1, stepIndex:1, marks:["●","○","○","○","○","○"], attempts:0, helpUsed:false, fingers:[{id:1,midi:62},{id:2,midi:65},{id:3,midi:72}] };
function memory() { const data = new Map<string,string>(); return { data, getItem: (k:string) => data.get(k) ?? null, setItem:(k:string,v:string) => {data.set(k,v)}, removeItem:(k:string) => {data.delete(k)} }; }
describe("studio separate storage", () => {
  it("round trips a checkpoint without modifying progress", () => {
    const store = memory(); store.setItem("voicing-game","unchanged");
    const a = createStudioPrefsStore(store); a.getState().hydrate(ctx); a.getState().configure({lessonInput:"select"});
    a.getState().checkpoint(resume,ctx);
    const b = createStudioPrefsStore(store); b.getState().hydrate(ctx);
    expect(b.getState().resume).toEqual(resume); expect(b.getState().lessonInput).toBe("select");
    b.getState().reset(); expect(store.getItem(STUDIO_KEY)).toBeNull(); expect(store.getItem("voicing-game")).toBe("unchanged");
  });
  it("rejects learned, locked, malformed, or duplicate notes", () => {
    expect(validateResume(resume,{...ctx,learnedKeys:["C"]})).toBeNull();
    expect(validateResume({...resume,key:"F"},ctx)).toBeNull();
    expect(validateResume({...resume,marks:["○","○","○","○","○","○"]},ctx)).toBeNull();
    expect(validateResume({...resume,fingers:[{id:1,midi:62},{id:2,midi:62}]},ctx)).toBeNull();
    expect(parseStudioPrefs("not json",ctx).prefs.resume).toBeNull();
  });
  it("does not overwrite or erase future preferences", () => {
    const store = memory(); store.setItem(STUDIO_KEY,'{"version":5}');
    const a = createStudioPrefsStore(store); a.getState().hydrate(ctx); a.getState().configure({art:"still"}); a.getState().reset();
    expect(a.getState().available).toBe(false); expect(store.getItem(STUDIO_KEY)).toBe('{"version":5}');
  });
  it("retains session-only changes after write denial", () => {
    const a = createStudioPrefsStore({ getItem:()=>null,setItem:()=>{throw new Error("denied")},removeItem:()=>{}});
    a.getState().hydrate(ctx); a.getState().checkpoint(resume,ctx);
    expect(a.getState().available).toBe(false); expect(a.getState().resume).toEqual(resume);
  });
  it("keeps the stage choice and falls back to auto for old or unknown values", () => {
    expect(parseStudioPrefs('{"version":1,"motion":"reduced"}',ctx).prefs).toMatchObject({motion:"reduced",stage:"auto"});
    expect(parseStudioPrefs('{"version":1,"stage":"3d"}',ctx).prefs.stage).toBe("auto");
    const store = memory(), a = createStudioPrefsStore(store); a.getState().hydrate(ctx); a.getState().configure({stage:"on"});
    const b = createStudioPrefsStore(store); b.getState().hydrate(ctx); expect(b.getState().stage).toBe("on");
    b.getState().configure({stage:"off"}); expect(JSON.parse(store.getItem(STUDIO_KEY)!)).toMatchObject({version:1,stage:"off"});
  });
});
