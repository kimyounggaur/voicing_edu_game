#!/usr/bin/env python3
"""Isolated Chromium viewport and privacy smoke for Teacher / Rulebook.
Run after starting the dev or static-export server:
    python scripts/smoke-studio-presentations.py http://127.0.0.1:3217
The simulated touch viewports are not native phone hardware tests.
"""
import argparse
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

SIZES = [(559,320),(560,319),(560,320),(568,320),(640,360),(667,375),(740,360),
         (780,360),(812,375),(844,390),(896,414),(932,430),(320,560),(375,812),(390,844),
         (1024,768),(1366,768),(1440,810),(1920,1080)]
PROGRESS = {"version":2,"state":{"introSeen":True,"unlockedCount":2,"learnedKeys":["C"],
            "bestScore":17,"bestCombo":3,"roundsCompleted":2,"welcomeBackShown":True,
            "settings":{"sound":False,"labels":"all"}}}
STUDIO = {"version":1,"motion":"reduced","art":"still","lessonInput":"direct",
          "resume":{"key":"F","courseRevision":1,"stepIndex":0,"marks":["○"]*6,
                    "attempts":1,"helpUsed":False,"fingers":[{"id":1,"midi":55}]}}
TITLES=["세 음의 뼈대","두 모양","손을 남기기","역할 바뀌기","한 칸의 의미","첫 박","다시 짚기","놓친 이음"]


def check(cond,msg):
    if not cond:
        raise AssertionError(msg)


def press(page, locator, touch=False):
    locator.scroll_into_view_if_needed()
    check(locator.evaluate("el => el.offsetHeight >= 44"),f"action below 44px: {locator.inner_text()}")
    if touch:
        locator.tap()
    else:
        locator.click()


def assert_keyboard(screen):
    check(screen.locator("button[data-midi]").count()==29,"29-key keyboard missing")
    frame=screen.locator('[role="group"]').first
    frame.scroll_into_view_if_needed()
    box=frame.bounding_box()
    host=screen.bounding_box()
    check(box and host,"keyboard has no geometry")
    check(box["x"] >= host["x"]-1 and box["y"] >= host["y"]-1 and box["x"]+box["width"] <= host["x"]+host["width"]+1 and box["y"]+box["height"] <= host["y"]+host["height"]+1,
          f"keyboard cannot be scrolled fully into viewport: {box} in {host}")


def persisted(page):
    return page.evaluate("() => [localStorage.getItem('voicing-game'),localStorage.getItem('voicing-studio-ui-v1')]")


def teacher(page,touch):
    press(page,page.get_by_role("button",name="교사용 시범",exact=True),touch)
    screen=page.locator('[data-screen="teacher"]')
    screen.wait_for()
    check(screen.locator("[data-demo-revealed]").count()==0,"answer visible at problem stage")
    check(screen.get_by_text("Dm7 → G7",exact=True).count()==1,"default C transition incorrect")
    check(screen.locator("select").first.locator("option").count()==12,"12 keys should be selectable")
    screen.locator("select").first.select_option("B")
    check(screen.locator("[data-demo-revealed]").count()==0,"key change reveals answer")
    press(page,screen.get_by_role("button",name="남는 음",exact=True),touch)
    check(screen.get_by_text("남는 음:",exact=False).count()==1,"common note not shown")
    check(screen.locator("[data-demo-revealed]").count()==0,"common stage exposes answer")
    press(page,screen.get_by_role("button",name="경로 보기"),touch)
    screen.locator("[data-demo-revealed]").wait_for()
    check(screen.get_by_text("윗음 합계 1칸",exact=True).count()==1,"wrong shortest distance")
    assert_keyboard(screen)
    press(page,screen.get_by_role("button",name="전후 듣기"),touch)
    screen.get_by_role("status").wait_for()
    press(page,screen.get_by_role("button",name="정지",exact=True),touch)
    check(screen.get_by_role("status").count()==0,"playback did not stop")
    press(page,screen.get_by_role("button",name="다른 조로"),touch)
    check(screen.locator("[data-demo-revealed]").count()==0,"new key didn't conceal path")
    press(page,screen.get_by_role("button",name="큰 글자"),touch)
    check(screen.get_by_role("button",name="큰 글자").get_attribute("aria-pressed")=="true","presentation large text")
    press(page,screen.get_by_role("button",name="닫기"),touch)
    page.locator(".studio-home").wait_for()


def rulebook(page,touch):
    press(page,page.get_by_role("button",name="룰북",exact=True),touch)
    book=page.locator('[data-screen="rulebook"]')
    book.wait_for()
    for i,title in enumerate(TITLES):
        button=book.get_by_role("button",name=title,exact=True)
        press(page,button,touch)
        check(book.get_by_role("heading",name=title,exact=True).count()==1,f"scene {i+1} absent")
        check(button.get_attribute("aria-current")=="page",f"scene {i+1} navigation not current")
        assert_keyboard(book)
    # Actual example: G3 F4 C5 -> correct C5 down to B4.
    # Move via selected finger and keyboard shortcut; check through UI, not internal state.
    key=book.locator('button[data-midi="72"]')
    key.scroll_into_view_if_needed()
    # For direct movement mode, a physical tap on a held key removes it. Then place replacement.
    if touch:
        b=key.bounding_box()
        page.touchscreen.tap(b["x"]+b["width"]*.18,b["y"]+b["height"]*.5)
        b=book.locator('button[data-midi="71"]').bounding_box()
        page.touchscreen.tap(b["x"]+b["width"]*.18,b["y"]+b["height"]*.5)
    else:
        # Native keyboard path uses existing finger selection + semitone arrow.
        key.focus()
        page.keyboard.press("3")
        page.keyboard.press("ArrowLeft")
    press(page,book.get_by_role("button",name="확인",exact=True),touch)
    book.get_by_text("힌트 없이 출발 손부터 다시 이어 보세요.").wait_for()
    check(book.get_by_text("추천 예시",exact=False).count()==0,"retry leaks target hand")
    # Source hand restored. Keyboard movement via focus/shortcuts in all contexts.
    book.locator('button[data-midi="62"]').focus()
    page.keyboard.press("1")
    for _ in range(7): page.keyboard.press("ArrowLeft")
    page.keyboard.press("3")
    page.keyboard.press("ArrowLeft")
    press(page,book.get_by_role("button",name="확인",exact=True),touch)
    book.get_by_text("스스로 최단 이음에 성공했어요.").wait_for()
    press(page,book.get_by_role("button",name="닫기"),touch)
    page.locator(".studio-home").wait_for()


def run(browser,url,w,h):
    touch=h>w
    blocked=not touch and (w<560 or h<320)
    ctx=browser.new_context(viewport={"width":560 if blocked else w,"height":320 if blocked else h},
                            has_touch=touch,device_scale_factor=1)
    page=ctx.new_page()
    page.set_default_timeout(4500)
    errors=[]
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    page.add_init_script("localStorage.setItem('voicing-game',"+json.dumps(json.dumps(PROGRESS))+
                         ");localStorage.setItem('voicing-studio-ui-v1',"+json.dumps(json.dumps(STUDIO))+");")
    scenes=[]
    try:
        page.goto(url,wait_until="domcontentloaded")
        page.locator(".studio-home").wait_for()
        before=persisted(page)
        if blocked:
            for button,screen in [("교사용 시범","teacher"),("룰북","rulebook")]:
                press(page,page.get_by_role("button",name=button,exact=True))
                page.locator(f'[data-screen="{screen}"]').wait_for()
                page.set_viewport_size({"width":w,"height":h})
                page.locator('.logical-viewport > [role="alert"]').wait_for()
                check(page.locator(".logical-viewport > div").first.evaluate("el => el.inert"),"blocked screen should be inert")
                page.set_viewport_size({"width":560,"height":320})
                page.locator('.logical-viewport > [role="alert"]').wait_for(state="hidden")
                page.locator(f'[data-screen="{screen}"]').wait_for()
                press(page,page.get_by_role("button",name="닫기"))
                page.locator(".studio-home").wait_for()
                scenes.append(f"{screen}:boundary-block-recover")
        else:
            check(page.locator(".logical-viewport").get_attribute("data-rotated")==("yes" if touch else "no"),"rotation mismatch")
            teacher(page,touch)
            check(persisted(page)==before,"teacher changed student progress/settings/resume")
            scenes.append("teacher:reveal-12keys-play-stop-progress")
            rulebook(page,touch)
            scenes.append("rulebook:eight-scenes-fix-retry")
        check(persisted(page)==before,"presentation changed student progress/settings/resume")
        check(not errors,f"page errors {errors}")
        return {"size":f"{w}x{h}","status":"pass","scenes":scenes}
    except Exception as exc:
        return {"size":f"{w}x{h}","status":"fail","scenes":scenes,"reason":str(exc),"pageErrors":errors}
    finally:
        ctx.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("url",nargs="?",default="http://127.0.0.1:3217")
    parser.add_argument("--output",type=Path)
    parser.add_argument("--chromium",default=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"))
    parser.add_argument("--sizes",nargs="*",help="subset such as 560x320 390x844")
    args=parser.parse_args()
    selected=[tuple(map(int,s.split("x"))) for s in args.sizes] if args.sizes else SIZES
    reports=[]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=args.chromium,headless=True,args=["--no-sandbox"])
        for w,h in selected:
            report=run(browser,args.url,w,h)
            reports.append(report)
            print(json.dumps(report,ensure_ascii=False),flush=True)
        browser.close()
    summary={"scope":"Chromium Teacher/Rulebook viewport and progress isolation smoke; no real hardware/audio",
             "passed":sum(r["status"]=="pass" for r in reports),"total":len(reports),"results":reports}
    if args.output: args.output.write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(f'{summary["passed"]}/{summary["total"]} passed')
    return 0 if summary["passed"]==summary["total"] else 1

if __name__=="__main__":
    sys.exit(main())
