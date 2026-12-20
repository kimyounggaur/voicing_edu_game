"""Run against exported app with Chromium/Playwright. Local-only synthetic tests."""
import os, sys, json
from playwright.sync_api import sync_playwright
sizes=[(559,320),(560,319),(560,320),(568,320),(640,360),(667,375),(740,360),(780,360),(812,375),(844,390),(896,414),(932,430),(320,560),(375,812),(390,844),(1024,768),(1366,768),(1440,810),(1920,1080)]
url=os.getenv("STUDIO_URL","http://127.0.0.1:8135/")
binary=os.getenv("CHROMIUM_PATH","/usr/bin/chromium")
results=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=binary,headless=True,args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for w,h in sizes:
        context=browser.new_context(viewport={"width":w,"height":h},has_touch=h>w,is_mobile=h>w)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        try:
            page.goto(url,wait_until="domcontentloaded")
            page.locator('[data-screen=intro]').wait_for(timeout=10000)
            if w<560 and h<=320 or h<320:
                assert page.locator(".logical-viewport > [role=alert]").is_visible()
                page.set_viewport_size({"width":560,"height":320})
                page.locator(".logical-viewport > [role=alert]").wait_for(state="hidden")
                results.append({"size":f"{w}x{h}","status":"blocked"})
                continue
            page.get_by_role("button",name="바로 배우기").click(timeout=5000)
            lesson=page.locator('[data-screen=learn]')
            lesson.wait_for()
            assert lesson.get_attribute("data-stage")=="1"
            # 29 exact MIDI hit targets; physical click at a white/black-key point.
            keyboard=lesson.locator('[data-midi]')
            assert keyboard.count()==29
            # Click keyboard notes via pointer, not DOM dispatch.
            for midi in (62,65,72):
                key=lesson.locator(f'[data-midi="{midi}"]')
                if h>w: key.tap(timeout=4000)
                else: key.click(timeout=4000)
            assert lesson.locator('[data-midi][aria-pressed=true]').count()==3
            page.get_by_role("button",name="확정",exact=True).click()
            assert lesson.get_attribute("data-learn-status")=="correct"
            page.get_by_role("button",name="다음 단계",exact=True).click()
            assert lesson.get_attribute("data-stage")=="2"
            # Wrong original hand; reveal permitted only after failure.
            assert lesson.get_by_role("button",name="해설 보기").count()==0
            lesson.get_by_role("button",name="확정",exact=True).click()
            actual=lesson.locator('[data-midi][aria-pressed=true]').evaluate_all('(a)=>a.map(x=>+x.dataset.midi).sort((a,b)=>a-b)')
            lesson.get_by_role("button",name="해설 보기").click()
            assert lesson.locator('[data-voice-ribbon]').count()==1
            lesson.get_by_role("button",name="직접 짚기").click()
            assert actual==lesson.locator('[data-midi][aria-pressed=true]').evaluate_all('(a)=>a.map(x=>+x.dataset.midi).sort((a,b)=>a-b)')
            # Rulebook opens without changing the lesson.
            lesson.get_by_role("button",name="룰북").click()
            dialog=page.get_by_role("dialog",name="룰북")
            dialog.wait_for()
            page.keyboard.press("Escape")
            assert dialog.count()==0
            assert lesson.get_attribute("data-stage")=="2"
            # Resume is saved by leaving, then by reload.
            page.get_by_role("button",name="홈으로").click()
            page.reload(wait_until="domcontentloaded")
            page.get_by_role("button",name="C조 2단계 이어하기").click()
            assert lesson.get_attribute("data-stage")=="2"
            assert actual==lesson.locator('[data-midi][aria-pressed=true]').evaluate_all('(a)=>a.map(x=>+x.dataset.midi).sort((a,b)=>a-b)')
            assert not errors,errors
            results.append({"size":f"{w}x{h}","status":"pass"})
        except Exception as e:
            results.append({"size":f"{w}x{h}","status":"fail","error":str(e)[:500],"pageerrors":errors})
        finally:
            context.close()
    browser.close()
print(json.dumps(results,ensure_ascii=False,indent=2))
sys.exit(int(any(r["status"]=="fail" for r in results)))
