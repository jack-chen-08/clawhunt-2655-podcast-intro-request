#!/usr/bin/env python3
"""Generate a WeChat DevTools demo project for #2655 (podcast-intro-request screenshots).

Writes pages + app.json into the devtools project dir (Windows path given as argv[1]).
"""
import json
import os
import sys

PROJ = sys.argv[1] if len(sys.argv) > 1 else "/mnt/c/Users/X/WeChatProjects/miniprogram-1"

LONG_MSG = "我想就贵节目下一期选题做一次业务合作沟通，希望能安排一次连线，感谢！"
SHORT_MSG = "想聊下合作"

WXML = """<view class="demo-page">
  <view class="demo-title">创始人播客 · 嘉宾卡</view>
  <view class="demo-card">
    <view class="demo-avatar">林</view>
    <view class="demo-info">
      <view class="demo-name">林深</view>
      <view class="demo-role">《山海之间》主理人</view>
    </view>
  </view>
  <view class="demo-slot">
    <podcast-intro-request
      id="c"
      episode-id="ep_1001"
      guest-name="林深"
      open-request="{{openRequest}}"
      auth-state="{{authState}}"
      transport="{{transport}}"
    />
  </view>
</view>
"""

STATES_WXML = """<view class="demo-page">
  <view class="demo-title">创始人播客 · 嘉宾卡（已有未关闭申请的三种按钮状态）</view>
  <view class="demo-card">
    <view class="demo-avatar">林</view>
    <view class="demo-info">
      <view class="demo-name">林深</view>
      <view class="demo-role">《山海之间》主理人</view>
    </view>
    <view class="demo-slot">
      <podcast-intro-request open-request="{{reviewing}}" episode-id="ep_1001" guest-name="林深" />
    </view>
  </view>
  <view class="demo-card">
    <view class="demo-avatar">周</view>
    <view class="demo-info">
      <view class="demo-name">周野</view>
      <view class="demo-role">《慢慢地》主播</view>
    </view>
    <view class="demo-slot">
      <podcast-intro-request open-request="{{approved}}" episode-id="ep_1002" guest-name="周野" />
    </view>
  </view>
  <view class="demo-card">
    <view class="demo-avatar">陈</view>
    <view class="demo-info">
      <view class="demo-name">陈拾</view>
      <view class="demo-role">《拾光机》主播</view>
    </view>
    <view class="demo-slot">
      <podcast-intro-request open-request="{{rejected}}" episode-id="ep_1003" guest-name="陈拾" />
    </view>
  </view>
</view>
"""

WXSS = """.demo-page { padding: 32rpx; background: #f3f4f6; min-height: 100vh; }
.demo-title { font-size: 28rpx; color: #8b8b8b; margin-bottom: 24rpx; }
.demo-card { display: flex; align-items: center; background: #fff; border-radius: 24rpx; padding: 32rpx; margin-bottom: 24rpx; box-shadow: 0 8rpx 24rpx rgba(0,0,0,0.04); }
.demo-avatar { width: 96rpx; height: 96rpx; border-radius: 50%; background: #0052d9; color: #fff; font-size: 40rpx; display: flex; align-items: center; justify-content: center; }
.demo-info { margin-left: 24rpx; flex: 1; }
.demo-name { font-size: 32rpx; font-weight: 600; color: #111; }
.demo-role { font-size: 24rpx; color: #888; margin-top: 6rpx; }
.demo-slot { margin-left: 16rpx; }
"""

PAGE_JSON = '{"usingComponents": {"podcast-intro-request": "/components/podcast-intro-request/index"}}'
STATES_JSON = PAGE_JSON

JS_HEAD = """const { createMockTransport } = require("../../src/mock");

const LONG_MESSAGE = "%s";
const SHORT_MESSAGE = "%s";
""" % (LONG_MSG, SHORT_MSG)

# scene -> (js body parts, wxml)
SCENES = {
    "form": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("success") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
""",
    ),
    "short": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("success") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
    c.applyGate({ purpose: "business" });
    c.onInputMessage({ detail: { value: SHORT_MESSAGE } });
""",
    ),
    "success": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("success") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
    c.applyGate({ purpose: "business" });
    c.onInputMessage({ detail: { value: LONG_MESSAGE } });
    c.onSubmit();
""",
    ),
    "conflict": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("conflict") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
    c.applyGate({ purpose: "business" });
    c.onInputMessage({ detail: { value: LONG_MESSAGE } });
    c.onSubmit();
""",
    ),
    "too_many": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("too_many") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
    c.applyGate({ purpose: "business" });
    c.onInputMessage({ detail: { value: LONG_MESSAGE } });
    c.onSubmit();
""",
    ),
    "unauthorized": dict(
        data='{ openRequest: null, authState: "verified", transport: createMockTransport("unauthorized") }',
        onready="""
    const c = this.selectComponent("#c");
    if (!c) return;
    c.openPopup();
    c.applyGate({ purpose: "business" });
    c.onInputMessage({ detail: { value: LONG_MESSAGE } });
    c.onSubmit();
""",
    ),
}


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


for scene, spec in SCENES.items():
    base = os.path.join(PROJ, "pages", scene)
    write(os.path.join(base, "index.js"),
          JS_HEAD + "\nPage({\n  data: " + spec["data"] + "\n});\n")
    write(os.path.join(base, "index.json"), PAGE_JSON)
    write(os.path.join(base, "index.wxml"), WXML)
    write(os.path.join(base, "index.wxss"), WXSS)

# states page
base = os.path.join(PROJ, "pages", "states")
write(os.path.join(base, "index.js"),
      'Page({\n  data: {\n    reviewing: { status: "reviewing" },\n    approved: { status: "approved" },\n    rejected: { status: "rejected" }\n  }\n});\n')
write(os.path.join(base, "index.json"), STATES_JSON)
write(os.path.join(base, "index.wxml"), STATES_WXML)
write(os.path.join(base, "index.wxss"), WXSS)

# auth page (401 redirect target)
auth = os.path.join(PROJ, "pages", "auth")
write(os.path.join(auth, "index.js"), "Page({\n  data: {},\n});\n")
write(os.path.join(auth, "index.json"), '{"usingComponents": {}}')
write(os.path.join(auth, "index.wxml"),
      '<view class="auth-page">\n  <view class="auth-title">请先完成认证</view>\n'
      '  <view class="auth-desc">登录状态已失效，请重新认证。</view>\n'
      '  <view class="auth-btn">去认证</view>\n</view>\n')
write(os.path.join(auth, "index.wxss"),
      ".auth-page { padding: 64rpx 48rpx; }\n.auth-title { font-size: 40rpx; font-weight: 600; }\n"
      ".auth-desc { font-size: 28rpx; color: #666; margin-top: 16rpx; }\n"
      ".auth-btn { margin-top: 48rpx; background: #0052d9; color: #fff; text-align: center; padding: 24rpx; border-radius: 16rpx; }\n")

# app.json
pages = ["pages/form/index", "pages/short/index", "pages/success/index", "pages/conflict/index",
         "pages/too_many/index", "pages/unauthorized/index", "pages/states/index", "pages/auth/index"]
app = json.load(open(os.path.join(PROJ, "app.json"), encoding="utf-8"))
app["pages"] = pages
app["window"]["navigationBarTitleText"] = "引荐嘉宾申请 · 截图工程"
json.dump(app, open(os.path.join(PROJ, "app.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("wrote", len(pages), "pages into", PROJ)
