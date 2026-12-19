#!/usr/bin/env python3
"""Chromium viewport smoke for the studio Home and Game (design §13.2).

Install Python Playwright separately and start this repo's dev or exported site.
Usage: python scripts/smoke-studio-layout.py http://127.0.0.1:3217
This script deliberately uses an isolated test browser with a synthetic C-only
progress record and muted sound; it does not validate native audio latency,
concurrent finger motion, iOS/Android hardware, or the other screens.
"""
import argparse
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

SIZES = [
    (559,320),(560,319),(560,320),(568,320),
    (640,360),(667,375),(740,360),(780,360),(812,375),(844,390),(896,414),(932,430),
    (320,560),(375,812),(390,844),(1024,768),(1366,768),(1440,810),(1920,1080),
]
FIXTURE = {"version": 2, "state": {
    "introSeen": True, "learnedKeys": ["C"], "unlockedCount": 1,
    "welcomeBackShown": True, "settings": {"sound": False, "labels": "all"},
}}

def check(condition, message):
    if not condition:
        raise AssertionError(message)

def layout(page, selector):
    return page.locator(selector).evaluate("""el => {
        const r=el.getBoundingClientRect(),v=document.querySelector('.logical-viewport').getBoundingClientRect();
        return { x:r.x,y:r.y,w:r.width,h:r.height,ow:el.offsetWidth,oh:el.offsetHeight,
          contained:r.x>=v.x-.6 && r.right<=v.right+.6 && r.y>=v.y-.6 && r.bottom<=v.bottom+.6,
          scroll:el.scrollHeight,client:el.clientHeight };
    }""")

def hit(page, selector, description):
    r = layout(page, selector)
    check(r["contained"] and r["ow"]>0 and r["oh"]>=44, f"{description}: invalid or clipped {r}")
    page.locator(selector).click()

def notes(page, rotated):
    for midi in [62,65,72]:
        box = page.locator(f'button[data-midi="{midi}"]').bounding_box()
        check(box is not None, f"missing {midi}")
        x=box["x"]+box["width"]*(.20 if rotated else .5)
        y=box["y"]+box["height"]*(.5 if rotated else .80)
        if rotated: page.touchscreen.tap(x,y)
        else: page.mouse.click(x,y)

def run(browser, url, width, height):
    rotated = height > width
    ctx = browser.new_context(viewport={"width":width,"height":height}, has_touch=rotated,
                              device_scale_factor=1)
    page=ctx.new_page()
    page.set_default_timeout(9000)
    page.clock.install()
    errors=[]
    page.on("pageerror",lambda exc: errors.append(str(exc)))
    page.add_init_script("localStorage.setItem('voicing-game', "+json.dumps(json.dumps(FIXTURE))+");")
    marks=[]
    try:
        page.goto(url,wait_until="networkidle")
        page.locator(".logical-viewport").wait_for()
        if width < 560 and not rotated or height < 320 and not rotated:
            page.locator(".logical-viewport > [role=alert]").get_by_text("가로 560 × 세로 320 이상으로 화면을 넓혀 주세요.").wait_for()
            marks.append("boundary:block")
            page.set_viewport_size({"width":560,"height":320})
            page.locator(".studio-home").wait_for()
            page.locator(".logical-viewport > [role=alert]").wait_for(state="hidden")
            marks.append("boundary:recover")
            hit(page,".studio-primary","recovered home primary")
            page.locator(".studio-game").wait_for()
            page.set_viewport_size({"width":width,"height":height})
            page.locator(".logical-viewport > [role=alert]").wait_for()
            page.set_viewport_size({"width":560,"height":320})
            page.get_by_role("dialog",name="일시정지").wait_for()
            marks.append("boundary:game-pauses")
        else:
            page.locator(".studio-home").wait_for()
            check(page.locator(".logical-viewport").get_attribute("data-rotated")==("yes" if rotated else "no"),"incorrect rotation")
            for sel in [".studio-primary",".studio-header-button"]:
                for button in page.locator(sel).all():
                    check(button.evaluate("b=>b.offsetHeight")>=44,"button less than 44 logical px")
            primary=layout(page,".studio-primary")
            check(primary["contained"],f"home primary clipped: {primary}")
            page.get_by_role("button",name="전체 조",exact=False).click()
            check(page.locator(".studio-key-jacket").count()==12,"shelf count")
            check(page.locator(".studio-key-jacket:disabled").count()==11,"shelf unlock count")
            page.get_by_role("button",name="전체 조",exact=False).click()
            marks.append("home")
            hit(page,".studio-primary","home primary")
            page.locator(".studio-game").wait_for()
            check(page.locator("button[data-midi]").count()==29,"keyboard key count")
            keyboard=layout(page,".studio-game-keyboard")
            check(keyboard["oh"]>=132 and keyboard["contained"],f"keyboard clipped: {keyboard}")
            code=layout(page,".studio-code")
            check(code["contained"] and code["oh"]>0,f"current code clipped: {code}")
            check(page.locator(".studio-beat").count()==4,"four beats")
            check(page.locator(".studio-game-header .btn").evaluate("el=>el.offsetHeight")>=44,"pause button too short")
            for i in range(4):
                beat=layout(page,f".studio-beat:nth-child({i+1})")
                check(beat["contained"] and beat["oh"]>=24,"beat strip clipping")
            if width<1100 or height<600:
                check(page.locator(".studio-later-code:visible").count()==0,"extra next codes on smaller screen")
            marks.append("game-ready")
            notes(page,rotated)
            check(page.locator('button[data-midi][aria-pressed="true"]').count()==3,"3 physical input taps did not hold")
            page.locator(".studio-beat.is-current").wait_for()
            check(page.locator(".studio-beat.is-current").inner_text() in ("1","2","3","4"),"invalid beat")
            marks.append("game-count")
            page.locator(".studio-pause").click()
            page.get_by_role("dialog",name="일시정지").wait_for()
            check(page.locator(".studio-game-content").evaluate("el=>el.inert"),"paused underlying content not inert")
            check(page.get_by_role("button",name="계속하기").evaluate("el=>el.offsetHeight")>=44,"resume button too short")
            page.get_by_role("button",name="계속하기").click()
            page.get_by_role("dialog",name="일시정지").wait_for(state="hidden")
            check(page.locator('button[data-midi][aria-pressed="true"]').count()==3,"hand lost after resume")
            marks.append("pause-resume")
            # Keep the input at Dm7 while the existing game driver advances past
            # the first G7 deadline. Audio is muted; clock acceleration merely
            # skips real waiting, not the reducer or timing thresholds.
            page.clock.fast_forward(10_000)
            page.locator(".studio-current-chord.is-waiting").wait_for()
            check(page.locator(".studio-current-chord.is-waiting").count()==1,"missed chord not identified")
            check(page.locator(".studio-code").inner_text()=="G7","first missed G7 not retained")
            check(page.locator('button[data-midi][aria-pressed="true"]').count()==3,"miss overwrote live hand")
            marks.append("game-miss")
        check(not errors, f"page errors {errors}")
        return {"size":f"{width}x{height}","status":"pass","scenes":marks}
    except Exception as exc:
        return {"size":f"{width}x{height}","status":"fail","scenes":marks,"reason":str(exc)[:1500], "pageErrors":errors}
    finally:
        ctx.close()

def main():
    cli=argparse.ArgumentParser()
    cli.add_argument("url",nargs="?",default="http://127.0.0.1:3217")
    cli.add_argument("--output",type=Path)
    cli.add_argument("--chromium",default=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"))
    args=cli.parse_args()
    reports=[]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,headless=True,args=["--no-sandbox"])
        for width,height in SIZES:
            report=run(browser,args.url,width,height); reports.append(report)
            print(json.dumps(report,ensure_ascii=False),flush=True)
        browser.close()
    summary={"scope":"Chromium viewport smoke of Home/Game/size boundary only",
             "passed":sum(x["status"]=="pass" for x in reports),"total":len(reports),"results":reports}
    if args.output: args.output.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f'{summary["passed"]}/{summary["total"]} passed')
    return 0 if summary["passed"]==summary["total"] else 1

if __name__ == "__main__":
    sys.exit(main())
