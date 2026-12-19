#!/usr/bin/env python3
"""Muted, isolated Chromium flow for a real round result and new practice review.

Run against a built static export or development server. Python Playwright and
a compatible installed Chromium are required. CHROMIUM_PATH may name an executable.
The round uses Playwright's virtual clock; physical timing/audio/touch hardware and
educational effectiveness are outside its scope.
"""
import argparse
import json
import os
import re
from playwright.sync_api import sync_playwright, expect

FIXTURE = {"version": 2, "state": {
    "introSeen": True, "learnedKeys": ["C"], "unlockedCount": 1,
    "welcomeBackShown": True, "settings": {"sound": False, "labels": "all"},
    "stats": {"Dm7→G7": {"appeared": 1, "onTime": 0, "shortestOnTime": 0, "streak": 0, "lastPlayed": "2026-12-18", "inReview": True}},
}}

def new_page(browser, url, width, height):
    ctx = browser.new_context(viewport={"width":width,"height":height},has_touch=height>width,device_scale_factor=1)
    page=ctx.new_page()
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.add_init_script("localStorage.setItem('voicing-game', "+json.dumps(json.dumps(FIXTURE))+
        ");localStorage.setItem('voicing-studio-ui-v1', "+json.dumps(json.dumps({"version":1,"art":"still","motion":"reduced","lessonInput":"direct","resume":None}))+");")
    page.goto(url,wait_until="networkidle")
    page.locator(".studio-home").wait_for()
    return ctx,page,errors

def button(page,name):
    return page.get_by_role("button",name=name,exact=True)

def tap(page,midi):
    key=page.locator(f'button[data-midi="{midi}"]')
    box=key.bounding_box()
    assert box is not None
    rotated=page.locator(".logical-viewport").get_attribute("data-rotated")=="yes"
    # White-key lower region: avoid the black touch targets at its upper edge.
    x=box["x"]+box["width"]*(.18 if rotated else .5)
    y=box["y"]+box["height"]*(.5 if rotated else .82)
    assert page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.closest('[data-midi]')?.dataset.midi", [x,y])==str(midi), f"tap {midi} hit another note"
    if rotated: page.touchscreen.tap(x,y)
    else: page.mouse.click(x,y)

def notes(page,midis):
    assert sorted(page.locator("button[data-midi][aria-pressed=true]").evaluate_all("els=>els.map(el=>Number(el.dataset.midi))"))==sorted(midis)

def check_view(page,action):
    primary=button(page,action)
    result=primary.evaluate("""el=>{const b=el.getBoundingClientRect(),v=document.querySelector('.logical-viewport').getBoundingClientRect();return {contained:b.left>=v.left-.5&&b.right<=v.right+.5&&b.top>=v.top-.5&&b.bottom<=v.bottom+.5,height:el.offsetHeight}}""")
    assert result["contained"] and result["height"]>=44, f"clipped/small action: {action}, {result}"
    assert page.locator("button[data-midi]").count()==29
    board=page.locator("button[data-midi='60']").evaluate("el=>({height:el.offsetHeight,width:el.offsetWidth})")
    assert board["height"]>=78, f"small white key {board}"

def saved(page):
    return page.evaluate("localStorage.getItem('voicing-game')")

def practice(browser,url,size):
    ctx,page,errors=new_page(browser,url,*size)
    try:
        before=saved(page)
        page.get_by_role("button",name=re.compile(r"복습할 이음\s+1개")).click()
        page.get_by_text("누적 복습 · 연습 예시").wait_for()
        check_view(page,"직접 짚기")
        assert page.get_by_text("내 입력:",exact=False).count()==0
        button(page,"추천 이음 보기").click()
        page.get_by_text("추천: G3 · B3 · F4",exact=True).wait_for()
        button(page,"직접 짚기").click()
        check_view(page,"확인")
        notes(page,[50,60,65])
        button(page,"탭 이동").click()
        tap(page,50); tap(page,55); tap(page,60); tap(page,59)
        notes(page,[55,59,65])
        button(page,"확인").click()
        check_view(page,"가이드 없이 한 번 더")
        button(page,"가이드 없이 한 번 더").click()
        notes(page,[50,60,65])
        assert page.get_by_text("추천:",exact=False).count()==0
        assert page.get_by_role("button",name="추천 이음 보기",exact=True).count()==0
        tap(page,50);tap(page,55);tap(page,60);tap(page,59)
        button(page,"확인").click()
        page.get_by_text("혼자 이었어요!").wait_for()
        assert saved(page)==before, "practice mutated progress"
        assert not errors, errors
        print(f"PASS practice {size}")
    finally:
        ctx.close()

def result(browser,url):
    ctx,page,errors=new_page(browser,url,844,390)
    try:
        page.clock.install()
        page.locator(".studio-primary").click()
        page.locator(".studio-game").wait_for()
        for m in (62,65,72):tap(page,m)
        page.clock.fast_forward(3500)
        # The first chord is already caught; leave G's root but the wrong C5.
        tap(page,62);tap(page,55)
        page.clock.fast_forward(181000)
        page.get_by_role("heading",name="합주 결과").wait_for()
        before=saved(page)
        button(page,"G7 다시 짚기").click()
        page.get_by_text("내 입력: G3 · F4 · C5",exact=True).wait_for()
        button(page,"A · 내 입력 보기").click()
        page.clock.run_for(950)
        page.get_by_text(re.compile(r"내 입력 · G3 · F4 · C5")).wait_for()
        button(page,"B · 추천 이음 보기").click()
        page.clock.run_for(950)
        page.get_by_text("추천: G3 · F4 · B4",exact=True).wait_for()
        button(page,"직접 고치기").click()
        notes(page,[55,65,72])
        tap(page,72);tap(page,71)
        button(page,"확인").click()
        page.get_by_text("내 입력: G3 · F4 · C5",exact=True).wait_for()
        button(page,"가이드 없이 한 번 더").click()
        notes(page,[62,65,72])
        tap(page,62);tap(page,55);tap(page,72);tap(page,71)
        button(page,"확인").click()
        page.get_by_text("혼자 이었어요!").wait_for()
        button(page,"돌아가기").click()
        button(page,"G7 다시 짚기").wait_for()
        assert saved(page)==before,"review mutated original result progress"
        assert not errors,errors
        print("PASS result actual gameplay + original/hint/edit/retry")
    finally:
        ctx.close()

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("url")
    args=parser.parse_args()
    with sync_playwright() as p:
        options={"headless":True,"args":["--no-sandbox","--disable-dev-shm-usage"]}
        if os.environ.get("CHROMIUM_PATH"):options["executable_path"]=os.environ["CHROMIUM_PATH"]
        browser=p.chromium.launch(**options)
        try:
            for size in [(1366,768),(560,320),(844,390),(390,844)]:
                practice(browser,args.url,size)
            result(browser,args.url)
        finally:
            browser.close()
