/**
 * 组件层（components/podcast-intro-request/index.ts）的运行时契约测试。
 *
 * 为什么要有这个文件：`tests/logic.test.ts` 只证明「纯函数算得对」，
 * 证不了「WXML 事件把值交给了正确的字段」。`tests/wiring.test.ts` 是静态断言，
 * 只证明「字符串出现了」，同样证不了取值路径。
 *
 * 这里手工搭一个最小的小程序运行时桩（global Component / wx），按 TDesign 真实
 * 事件契约投喂事件 detail，直接调用组件方法，检查 data 是否按预期变化。
 * 不依赖微信开发者工具，可在 CI/无 GUI 机器上跑。
 */

type AnyObj = Record<string, any>;

let def: AnyObj;
const navigateCalls: string[] = [];

(globalThis as AnyObj).Component = (d: AnyObj) => {
  def = d;
};
(globalThis as AnyObj).wx = {
  navigateTo: (o: { url: string }) => navigateCalls.push(o.url),
};

// 必须在给 global 打完桩之后 require，模块顶层会立即调用 Component()
// eslint-disable-next-line @typescript-eslint/no-var-requires
require("../components/podcast-intro-request/index");

function propDefaults(): AnyObj {
  const out: AnyObj = {};
  for (const [k, v] of Object.entries<AnyObj>(def.properties ?? {})) {
    out[k] = v && Object.prototype.hasOwnProperty.call(v, "value") ? v.value : undefined;
  }
  return out;
}

function makeInstance(props: AnyObj = {}): AnyObj {
  const inst: AnyObj = {
    data: JSON.parse(JSON.stringify(def.data ?? {})),
    properties: { ...propDefaults(), ...props },
    setData(patch: AnyObj) {
      Object.assign(inst.data, patch);
    },
  };
  for (const [k, fn] of Object.entries<Function>(def.methods ?? {})) {
    inst[k] = (fn as Function).bind(inst);
  }
  return inst;
}

/** 按 TDesign 契约投喂：t-radio-group 的 change 事件只给 detail.value */
function selectPurpose(inst: AnyObj, value: string) {
  inst.onSelectPurpose({ detail: { value } });
}

/** 按 TDesign 契约投喂：t-textarea 的 change 事件 detail.value 是当前文本 */
function typeMessage(inst: AnyObj, message: string) {
  inst.onInputMessage({ detail: { value: message } });
}

const OK_TRANSPORT = async () => ({ statusCode: 200, data: { ok: true } });
const transportOf = (statusCode: number) => async () => ({ statusCode, data: {} });

beforeEach(() => {
  navigateCalls.length = 0;
});

describe("组件契约 · 用途单选（TDesign t-radio-group change → detail.value）", () => {
  it("change 事件后 purpose 必须落到 data 上", () => {
    const inst = makeInstance();
    expect(inst.data.purpose).toBeNull();
    selectPurpose(inst, "business");
    expect(inst.data.purpose).toBe("business");
  });

  it("四种用途都能落值", () => {
    for (const v of ["business", "consult", "speak", "other"]) {
      const inst = makeInstance();
      selectPurpose(inst, v);
      expect(inst.data.purpose).toBe(v);
    }
  });

  it("选用途 + 留言满 20 字 → 提交按钮可点（AC1/AC2 的真实闭环）", () => {
    const inst = makeInstance();
    selectPurpose(inst, "business");
    typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
    expect(inst.data.submitEnabled).toBe(true);
  });

  it("只选留言、不选用途 → 不可点", () => {
    const inst = makeInstance();
    typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
    expect(inst.data.submitEnabled).toBe(false);
    expect(inst.data.submitBlockReason).toBe("purpose_missing");
  });
});

describe("组件契约 · 留言计数与闸门", () => {
  it("19 字不可点、20 字可点", () => {
    const inst = makeInstance();
    selectPurpose(inst, "consult");
    typeMessage(inst, "一".repeat(19));
    expect(inst.data.submitEnabled).toBe(false);
    expect(inst.data.counterText).toBe("19/300");
    typeMessage(inst, "一".repeat(20));
    expect(inst.data.submitEnabled).toBe(true);
    expect(inst.data.counterText).toBe("20/300");
  });

  it("emoji 按码点算 1 个字", () => {
    const inst = makeInstance();
    typeMessage(inst, "🙂".repeat(19));
    expect(inst.data.counterText).toBe("19/300");
  });
});

describe("组件契约 · 状态按钮与点击分流（AC3）", () => {
  it.each([
    ["reviewing", "审核中"],
    ["approved", "嘉宾已同意"],
    ["rejected", "未成功"],
  ])("openRequest=%s → 按钮「%s」且置灰、弹层保持关闭", (status, text) => {
    const inst = makeInstance({ openRequest: { status } });
    inst.syncButtonState();
    expect(inst.data.buttonText).toBe(text);
    expect(inst.data.buttonDisabled).toBe(true);
    expect(inst.data.popupVisible).toBe(false);
  });

  it("有未关闭请求时点击 → 不弹层、不跳转", () => {
    const inst = makeInstance({ openRequest: { status: "approved" } });
    inst.syncButtonState();
    inst.onTapButton();
    expect(inst.data.popupVisible).toBe(false);
    expect(navigateCalls).toEqual([]);
  });

  it("未认证时点击 → 跳认证页、不弹层", () => {
    const inst = makeInstance({ authState: "anonymous" });
    inst.onTapButton();
    expect(navigateCalls).toEqual(["/pages/auth/index"]);
    expect(inst.data.popupVisible).toBe(false);
  });

  it("已认证且无请求时点击 → 打开弹层", () => {
    const inst = makeInstance({ authState: "verified" });
    inst.onTapButton();
    expect(inst.data.popupVisible).toBe(true);
    expect(navigateCalls).toEqual([]);
  });
});

describe("组件契约 · 提交流程", () => {
  it("闸门未过时 onSubmit 不调 transport", async () => {
    const transport = jest.fn(OK_TRANSPORT);
    const inst = makeInstance({ transport });
    await inst.onSubmit();
    expect(transport).not.toHaveBeenCalled();
    expect(inst.data.resultKind).toBeNull();
  });

  it("200 → 成功态文案", async () => {
    const inst = makeInstance({ transport: OK_TRANSPORT });
    selectPurpose(inst, "business");
    typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
    await inst.onSubmit();
    expect(inst.data.resultKind).toBe("success");
    expect(inst.data.resultMessage).toBe("申请已提交，平台会在审核后联系你");
  });

  it("409 / 429 → 错误态逐字文案", async () => {
    for (const [code, text] of [
      [409, "你已提交过申请，请等待处理"],
      [429, "今日申请次数已用完"],
    ] as const) {
      const inst = makeInstance({ transport: transportOf(code) });
      selectPurpose(inst, "business");
      typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
      await inst.onSubmit();
      expect(inst.data.resultKind).toBe("error");
      expect(inst.data.resultMessage).toBe(text);
    }
  });

  it("401 → 关弹层并跳认证页", async () => {
    const inst = makeInstance({ transport: transportOf(401) });
    selectPurpose(inst, "business");
    typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
    await inst.onSubmit();
    expect(inst.data.popupVisible).toBe(false);
    expect(navigateCalls).toEqual(["/pages/auth/index"]);
  });

  it("transport 抛错 → 通用错误文案", async () => {
    const inst = makeInstance({
      transport: async () => {
        throw new Error("network");
      },
    });
    selectPurpose(inst, "business");
    typeMessage(inst, "想聊聊产业园区数字化改造的合作机会，我们做农业机器人");
    await inst.onSubmit();
    expect(inst.data.resultKind).toBe("error");
    expect(inst.data.resultMessage).toBe("提交失败，请稍后重试");
  });
});
