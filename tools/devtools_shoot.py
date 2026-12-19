#!/usr/bin/env python3
"""Drive the WeChat DevTools simulator to capture the 7 #2655 screenshots.

Real user interactions only: tap 请平台引荐 -> choose 业务合作 -> type in textarea
-> tap 提交申请 -> screenshot.
"""
import base64
import json
import os
import sys
import time

sys.path.insert(0, r"C:\wxdev")
from cdpwin import Conn, targets

OUT = r"C:\wxdev\p2655shots"
LONG_MSG = "我想就贵节目下一期选题做一次业务合作沟通，希望能安排一次连线，感谢！"
SHORT_MSG = "想聊下合作"

FIND = r"""
(() => {
  const wanted = %s;
  const els = Array.from(document.querySelectorAll('*'));
  const cand = els.filter(e => ((e.innerText || '').trim()) === wanted);
  if (!cand.length) return JSON.stringify({err:'not found'});
  let deep = cand.filter(e => !Array.from(e.children).some(ch => ((ch.innerText||'').trim()) === wanted));
  if (!deep.length) deep = cand;
  deep.sort((a,b)=>{const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();return ra.width*ra.height-rb.width*rb.height;});
  const el = deep[0];
  const r = el.getBoundingClientRect();
  return JSON.stringify({x:r.x+r.width/2, y:r.y+r.height/2, cls:String(el.className||''), w:r.width, h:r.height});
})()
"""


def sleep(n=1.0):
    time.sleep(n)


def find_target(sub, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            ts = [t for t in targets() if sub in (t.get("url", "") + " " + t.get("title", ""))]
            if ts:
                return ts[0]
        except Exception:
            pass
        time.sleep(0.4)
    raise RuntimeError("target not found: " + sub)


def js(c, expr):
    r = c.send("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True)
    return r.get("result", {}).get("value")


def click_xy(c, x, y):
    # empirical: after reconnect the mouse event hangs until a touch pair "wakes" the webview
    try:
        c.ws.settimeout(8)
        c.send("Input.dispatchTouchEvent", type="touchStart",
               touchPoints=[{"x": x, "y": y, "radiusX": 2, "radiusY": 2, "force": 1, "id": 0}])
        c.send("Input.dispatchTouchEvent", type="touchEnd", touchPoints=[])
    except Exception as e:
        print("touch wake err", type(e).__name__)
    for ev in ("mousePressed", "mouseReleased"):
        c.send("Input.dispatchMouseEvent", type=ev, x=x, y=y, button="left", clickCount=1)
        sleep(0.08)


CURRENT_SUB = {"sub": ""}


def click_text(c, text):
    last = None
    for attempt in range(6):
        try:
            try:
                c.ws.settimeout(10)
                c.send("Page.bringToFront")
                sleep(0.4)
            except Exception:
                pass
            v = json.loads(js(c, FIND % json.dumps(text, ensure_ascii=False)))
            assert "x" in v, ("click_text miss", text, v)
            click_xy(c, v["x"], v["y"])
            sleep(0.8)
            return v
        except Exception as e:  # noqa
            last = e
            print("click_text retry", attempt, type(e).__name__)
            try:
                c.close()
            except Exception:
                pass
            sleep(1.5)
            t = find_target(CURRENT_SUB["sub"])
            c.__init__(t["webSocketDebuggerUrl"])
    raise last


def body_text(c):
    return (js(c, "document.body.innerText||''") or "").replace("\n", " ")


def shot(c, name):
    r = c.send("Page.captureScreenshot", format="png")
    path = os.path.join(OUT, name)
    with open(path, "wb") as f:
        f.write(base64.b64decode(r["data"]))
    print("shot", path, os.path.getsize(path))
    return path


def click_textarea(c):
    r = json.loads(js(c, "(()=>{const t=document.querySelector('textarea');if(!t)return '{}';const r=t.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2})})()"))
    assert "x" in r, "no textarea"
    click_xy(c, r["x"], r["y"])
    sleep(0.6)


def goto(scene, current_scene=None):
    """wx.redirectTo from the current pageframe target to the scene page."""
    # find whichever pageframe target currently exists
    # prefer the real page webview (url contains /pages/), not the bare instanceframe
    cands = [t for t in targets() if "/__pageframe__/" in t.get("url", "")]
    pages = [t for t in cands if "/pages/" in t.get("url", "")]
    tgt = (pages or cands or [None])[0]
    assert tgt, "no pageframe target"
    c = Conn(tgt["webSocketDebuggerUrl"])
    try:
        js(c, "wx.redirectTo({url:'/pages/%s/index'});'ok'" % scene)
    finally:
        c.close()
    sleep(1.5)
    t = find_target("/pages/%s/index" % scene)
    CURRENT_SUB["sub"] = "/pages/%s/index" % scene
    c = Conn(t["webSocketDebuggerUrl"])
    # wait for render
    for _ in range(30):
        try:
            if "请平台引荐" in body_text(c):
                break
        except Exception:
            pass
        sleep(0.5)
    sleep(1.2)
    try:
        c.send("Page.bringToFront")  # without this Input.dispatchMouseEvent can hang forever
    except Exception:
        pass
    return c


SCENES = ["form", "short", "success", "conflict", "too_many", "unauthorized", "states"]

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[1:] or SCENES
    for scene in only:
        print("=== scene", scene)
        c = goto(scene)
        try:
            if scene == "states":
                sleep(1.0)
                shot(c, "07-状态按钮三种.png")
                print("text:", body_text(c)[:200])
                continue

            click_text(c, "请平台引荐")
            for _ in range(3):
                if "用途" in body_text(c):
                    break
                sleep(0.6)
                click_text(c, "请平台引荐")
            print("popup text:", body_text(c)[-160:])
            if "用途" not in body_text(c):
                raise RuntimeError("popup did not open for " + scene)

            if scene == "form":
                sleep(0.6)
                shot(c, "01-弹层-表单.png")
                continue

            click_text(c, "业务合作")
            click_textarea(c)
            c.send("Input.insertText", text=SHORT_MSG if scene == "short" else LONG_MSG)
            sleep(1.0)
            print("after type:", body_text(c)[-200:])
            if scene == "short":
                shot(c, "02-留言不足20字-按钮置灰.png")
                continue

            click_text(c, "提交申请")
            sleep(2.0)

            if scene == "success":
                print("result:", body_text(c)[-120:])
                shot(c, "03-成功.png")
            elif scene == "conflict":
                print("result:", body_text(c)[-120:])
                shot(c, "04-409已提交过申请.png")
            elif scene == "too_many":
                print("result:", body_text(c)[-120:])
                shot(c, "05-429今日次数用完.png")
            elif scene == "unauthorized":
                sleep(1.5)
                # after 401 the component navigates to /pages/auth/index
                t = find_target("/pages/auth/index", timeout=10)
                c2 = Conn(t["webSocketDebuggerUrl"])
                sleep(1.0)
                print("auth text:", body_text(c2)[:120])
                shot(c2, "06-401跳转认证页.png")
                c2.close()
        finally:
            try:
                c.close()
            except Exception:
                pass
