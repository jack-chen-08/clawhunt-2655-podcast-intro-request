/**
 * 组件接线测试：AC2 / AC3 的逻辑在 logic.ts 里有单测，这里补一层「组件确实接到了那些判定」。
 *
 * 为什么需要：纯逻辑测试能证明「19 字 → 不可点」，但证明不了 index.wxml 真的把
 * submitEnabled / buttonDisabled 绑到了按钮上。买家最容易质疑的正是这一层。
 * 静态解析 wxml，不依赖微信开发者工具，也不依赖渲染器。
 */
import * as fs from "fs";
import * as path from "path";

const DIR = path.join(__dirname, "..", "components", "podcast-intro-request");
const WXML = fs.readFileSync(path.join(DIR, "index.wxml"), "utf8");
const JSON_ = JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8"));
const TS = fs.readFileSync(path.join(DIR, "index.ts"), "utf8");
const LOGIC = fs.readFileSync(path.join(__dirname, "..", "src", "logic.ts"), "utf8");

describe("AC2 组件接线：提交按钮受 submitEnabled 控制", () => {
  test("提交按钮的 class 绑定 submitEnabled（置灰靠它）", () => {
    expect(WXML).toMatch(/intro-sheet__submit[^"]*\{\{\s*submitEnabled \? '' : 'is-disabled'\s*\}\}/);
  });

  test("提交按钮的点击走 onSubmit，而不是直接提交", () => {
    const submitBlock = WXML.slice(WXML.indexOf("intro-sheet__submit"), WXML.indexOf("intro-sheet__submit") + 220);
    expect(submitBlock).toContain('bindtap="onSubmit"');
  });

  test("onSubmit 内部先过闸门，未通过不发请求", () => {
    const body = TS.slice(TS.indexOf("onSubmit"));
    expect(body).toMatch(/evaluateSubmitGate|submitBlockReason|submitEnabled/);
  });

  test("闸门阈值 20 字与组件 data 里的 minLength 同源（都来自 logic.ts）", () => {
    expect(LOGIC).toContain("MIN_MESSAGE_LENGTH = 20");
    expect(TS).toMatch(/MIN_MESSAGE_LENGTH/);
    expect(TS).toMatch(/minLength:\s*MIN_MESSAGE_LENGTH/);
  });
});

describe("AC3 组件接线：有未关闭请求时按钮置灰且不弹表单", () => {
  test("触发按钮的 class 绑定 buttonDisabled", () => {
    expect(WXML).toMatch(/intro-request__trigger[^"]*\{\{\s*buttonDisabled \? 'is-disabled' : ''\s*\}\}/);
  });

  test("触发按钮的 aria-disabled 同步 buttonDisabled（无障碍也读得到状态）", () => {
    expect(WXML).toContain('aria-disabled="{{buttonDisabled}}"');
  });

  test("点击走 onTapButton → resolveTap，由它决定开不开弹层", () => {
    expect(WXML).toContain('bindtap="onTapButton"');
    expect(TS).toMatch(/resolveTap/);
  });

  test("弹层可见性只由 popupVisible 驱动", () => {
    expect(WXML).toContain('visible="{{popupVisible}}"');
  });

  test("状态按钮文案来自 resolveButtonState，不在 wxml 里写死三种状态", () => {
    expect(WXML).toContain("{{buttonText}}");
    expect(WXML).not.toMatch(/审核中<\/|嘉宾已同意<\/|未成功<\/>/);
    expect(TS).toMatch(/resolveButtonState/);
  });
});

describe("TDesign 组件声明完整", () => {
  test("wxml 里用到的每个 t-* 都在 index.json 的 usingComponents 里声明", () => {
    const used = new Set([...WXML.matchAll(/<(t-[a-z-]+)/g)].map((m) => m[1]));
    const declared = new Set(Object.keys(JSON_.usingComponents || {}));
    expect(used.size).toBeGreaterThan(0);
    for (const tag of used) expect(declared).toContain(tag);
  });

  test("声明为小程序组件（component: true）", () => {
    expect(JSON_.component).toBe(true);
  });

  test("依赖都指向 tdesign-miniprogram 官方路径", () => {
    for (const p of Object.values<string>(JSON_.usingComponents || {})) {
      expect(p.startsWith("tdesign-miniprogram/")).toBe(true);
    }
  });
});
