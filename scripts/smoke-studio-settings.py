"""Settings, isolated persistence, presentation return and WebGL fallback checks."""
import os, sys, json
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8140/"
BIN=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=BIN,headless=True,args=["--no-sandbox","--disable-gpu","--disable-dev-shm-usage"])
    for w,h in [(1366,768),(560,320),(390,844)]:
        c=b.new_context(viewport={"width":w,"height":h},has_touch=h>w)
        page=c.new_page(); errors=[]; page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(URL)
        # Complete intro itself without marking a learned key.
        for midi in [62,65,72]: page.locator(f'[data-screen=intro] [data-midi="{midi}"]').click()
        page.get_by_role("button",name="C조 배우기",exact=True).click()
        assert page.evaluate("JSON.parse(localStorage.getItem('voicing-game')).state.learnedKeys.length")==0
        lesson=page.locator('[data-screen=learn]')
        for midi in [62,65,72]: lesson.locator(f'[data-midi="{midi}"]').click()
        assert lesson.locator('[data-midi][aria-pressed=true]').count()==3
        lesson.get_by_role("button",name="시범",exact=True).click()
        teacher=page.get_by_role("dialog",name="교사용 시범")
        teacher.get_by_role("button",name="경로 보기").click()
        teacher.get_by_role("button",name="닫기").click()
        assert lesson.locator('[data-midi][aria-pressed=true]').count()==3
        lesson.get_by_role("button",name="홈으로").click()
        page.get_by_role("button",name="설정",exact=True).click()
        page.get_by_role("button",name="선택 후 이동").click()
        page.get_by_role("button",name="줄이기",exact=True).click()
        page.get_by_role("button",name="정지 이미지").click()
        stored=page.evaluate("JSON.parse(localStorage.getItem('voicing-studio-ui-v1'))")
        assert stored["lessonInput"]=="select" and stored["art"]=="still" and stored["motion"]=="reduced"
        page.get_by_role("button",name="홈으로").click()
        page.locator("[data-art]").wait_for()
        assert page.locator("[data-art]").get_attribute("data-art")=="poster"
        page.get_by_role("button",name="C조 1단계 이어하기").click()
        assert lesson.get_by_role("button",name="끌어서 이동").is_visible()
        # Tap-select one note and move to a free destination.
        lesson.locator('[data-midi="62"]').click()
        lesson.locator('[data-midi="63"]').click()
        assert lesson.locator('[data-midi="62"]').get_attribute("aria-pressed")=="false"
        assert lesson.locator('[data-midi="63"]').get_attribute("aria-pressed")=="true"
        lesson.get_by_role("button",name="홈으로").click()
        page.get_by_role("button",name="설정",exact=True).click()
        page.evaluate("localStorage.setItem('unrelated-app','preserve')")
        page.get_by_role("button",name="기록 지우기…").click()
        d=page.get_by_role("dialog",name="기록 지우기 확인")
        d.wait_for()
        assert d.get_by_role("button",name="취소").evaluate("el=>document.activeElement===el")
        d.get_by_role("button",name="취소").click()
        assert page.evaluate("!!JSON.parse(localStorage.getItem('voicing-studio-ui-v1')).resume")
        page.get_by_role("button",name="기록 지우기…").click()
        d.get_by_role("button",name="기록 지우기",exact=True).click()
        assert page.evaluate("localStorage.getItem('voicing-studio-ui-v1')")==None
        assert page.evaluate("localStorage.getItem('unrelated-app')")=="preserve"
        assert not errors, errors
        print(f"PASS settings, resume, teacher isolation, reset: {w}x{h}",flush=True)
        c.close()
    b.close()
