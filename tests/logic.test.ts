/**
 * 引荐申请组件单元测试。
 *
 * 按验收标准分组：
 *   AC2 —— 留言少于 20 字时提交按钮不可点
 *   AC3 —— 已有未关闭请求时按钮显示对应状态，点击不弹出表单
 *   AC1 的代码侧保障 —— 成功 / 409 / 429 / 401 四种返回各自的界面表现
 */

import {
  AUTH_PAGE_PATH,
  buildSubmitPayload,
  countChars,
  DEFAULT_BUTTON_TEXT,
  DISCLAIMER_TEXT,
  ERROR_MESSAGES,
  evaluateSubmitGate,
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_LENGTH,
  mapSubmitResponse,
  PURPOSE_OPTIONS,
  resolveButtonState,
  resolveTap,
  shouldOpenPopup,
  STATUS_BUTTON_TEXT,
} from "../src/logic";
import { createMockTransport, createSequenceTransport, MOCK_OPEN_REQUESTS, MOCK_RESPONSES } from "../src/mock";

/** 造一个恰好 n 个字的中文留言。 */
function msgOf(n: number): string {
  return "字".repeat(n);
}

// ───────────────────────────── AC2 ─────────────────────────────

describe("AC2 留言少于 20 字时提交按钮不可点", () => {
  test("19 字 → 不可点，原因是 message_too_short", () => {
    const gate = evaluateSubmitGate({ purpose: "business", message: msgOf(19) });
    expect(gate.enabled).toBe(false);
    expect(gate.reason).toBe("message_too_short");
    expect(gate.length).toBe(19);
  });

  test("20 字 → 可点（边界含 20）", () => {
    const gate = evaluateSubmitGate({ purpose: "business", message: msgOf(20) });
    expect(gate.enabled).toBe(true);
    expect(gate.reason).toBeNull();
    expect(gate.length).toBe(20);
  });

  test("0–19 字全部不可点", () => {
    for (let n = 0; n < MIN_MESSAGE_LENGTH; n += 1) {
      const gate = evaluateSubmitGate({ purpose: "business", message: msgOf(n) });
      expect(gate.enabled).toBe(false);
      expect(gate.reason).toBe("message_too_short");
    }
  });

  test("300 字可点，301 字不可点（上限边界）", () => {
    expect(evaluateSubmitGate({ purpose: "business", message: msgOf(MAX_MESSAGE_LENGTH) }).enabled).toBe(true);
    const over = evaluateSubmitGate({ purpose: "business", message: msgOf(MAX_MESSAGE_LENGTH + 1) });
    expect(over.enabled).toBe(false);
    expect(over.reason).toBe("message_too_long");
  });

  test("未选用途时即便留言够长也不可点", () => {
    const gate = evaluateSubmitGate({ purpose: null, message: msgOf(50) });
    expect(gate.enabled).toBe(false);
    expect(gate.reason).toBe("purpose_missing");
  });

  test("四种用途都可以提交", () => {
    for (const opt of PURPOSE_OPTIONS) {
      expect(evaluateSubmitGate({ purpose: opt.value, message: msgOf(20) }).enabled).toBe(true);
    }
  });

  test("实时计数按码点算，emoji 算 1 个字", () => {
    expect(countChars("😀")).toBe(1);
    expect(countChars("😀😀😀")).toBe(3);
    // 3 个 emoji（JS length 是 6）仍然不足 20 字
    const gate = evaluateSubmitGate({ purpose: "business", message: "😀".repeat(19) });
    expect(gate.length).toBe(19);
    expect(gate.enabled).toBe(false);
    expect(gate.counterText).toBe("19/300");
  });

  test("计数文案形如 当前/上限", () => {
    expect(evaluateSubmitGate({ purpose: "business", message: msgOf(25) }).counterText).toBe("25/300");
    expect(evaluateSubmitGate({ purpose: null, message: "" }).counterText).toBe("0/300");
  });

  test("空字符串 / null / undefined 一律算 0 字", () => {
    expect(countChars("")).toBe(0);
    expect(countChars(null)).toBe(0);
    expect(countChars(undefined)).toBe(0);
  });

  test("不可提交时构造请求体会抛错，防止绕过按钮直接调用", () => {
    expect(() => buildSubmitPayload({ purpose: "business", message: msgOf(19) })).toThrow(/message_too_short/);
    expect(() => buildSubmitPayload({ purpose: null, message: msgOf(50) })).toThrow(/purpose_missing/);
  });

  test("可提交时请求体只带 purpose 与 trim 后的 message", () => {
    const payload = buildSubmitPayload({ purpose: "consult", message: "  " + msgOf(20) + "  " });
    expect(payload).toEqual({ purpose: "consult", message: msgOf(20) });
  });

  test("固定说明文案原样输出", () => {
    expect(DISCLAIMER_TEXT).toBe("平台工作人员会先审核，嘉宾同意后再为双方引荐，嘉宾联系方式不会公开");
  });
});

// ───────────────────────────── AC3 ─────────────────────────────

describe("AC3 已有未关闭请求时按钮显示对应状态，点击不弹出表单", () => {
  test.each([
    ["reviewing", "审核中"],
    ["approved", "嘉宾已同意"],
    ["rejected", "未成功"],
  ] as const)("状态 %s → 按钮文案「%s」且置灰", (status, expectedText) => {
    const state = resolveButtonState({ status });
    expect(state.text).toBe(expectedText);
    expect(state.disabled).toBe(true);
    expect(state.opensPopup).toBe(false);
  });

  test("状态文案表与需求逐字一致", () => {
    expect(STATUS_BUTTON_TEXT).toEqual({
      reviewing: "审核中",
      approved: "嘉宾已同意",
      rejected: "未成功",
    });
  });

  test("没有未关闭请求时按钮可点、会打开弹层", () => {
    const state = resolveButtonState(null);
    expect(state.text).toBe(DEFAULT_BUTTON_TEXT);
    expect(state.disabled).toBe(false);
    expect(state.opensPopup).toBe(true);
  });

  test("shouldOpenPopup：有未关闭请求返回 false", () => {
    expect(shouldOpenPopup({ status: "reviewing" })).toBe(false);
    expect(shouldOpenPopup({ status: "approved" })).toBe(false);
    expect(shouldOpenPopup({ status: "rejected" })).toBe(false);
    expect(shouldOpenPopup(null)).toBe(true);
  });

  test("点击判定：有未关闭请求 → noop，不弹表单也不跳转", () => {
    for (const status of ["reviewing", "approved", "rejected"] as const) {
      const outcome = resolveTap({ status }, "verified");
      expect(outcome.action).toBe("noop");
      expect(outcome.reason).toBe("open_request_exists");
      expect(outcome.redirectTo).toBeUndefined();
    }
  });

  test("未关闭请求优先于登录态判断：即使未登录也不跳认证页", () => {
    expect(resolveTap({ status: "reviewing" }, "anonymous").action).toBe("noop");
    expect(resolveTap({ status: "reviewing" }, "unverified").action).toBe("noop");
  });

  test("无未关闭请求 + 未登录/未认证 → 跳认证页", () => {
    expect(resolveTap(null, "anonymous")).toMatchObject({
      action: "redirect_auth",
      redirectTo: AUTH_PAGE_PATH,
      reason: "anonymous",
    });
    expect(resolveTap(null, "unverified")).toMatchObject({
      action: "redirect_auth",
      redirectTo: AUTH_PAGE_PATH,
    });
  });

  test("无未关闭请求 + 已认证 → 打开弹层", () => {
    expect(resolveTap(null, "verified").action).toBe("open_popup");
  });

  test("mock 数据覆盖三种状态与空态", () => {
    expect(Object.keys(MOCK_OPEN_REQUESTS).sort()).toEqual(["approved", "none", "rejected", "reviewing"]);
    for (const key of ["reviewing", "approved", "rejected"] as const) {
      expect(MOCK_OPEN_REQUESTS[key].status).toBe(key);
    }
    expect(MOCK_OPEN_REQUESTS.none).toBeNull();
  });
});

// ─────────────────── AC1 的代码侧：四种返回 ───────────────────

describe("AC1 成功 / 409 / 429 / 401 四种返回的界面表现", () => {
  test("200 → 成功态", () => {
    const ui = mapSubmitResponse(200);
    expect(ui.kind).toBe("success");
    expect(ui.message).toContain("已提交");
  });

  test("201 也算成功", () => {
    expect(mapSubmitResponse(201).kind).toBe("success");
  });

  test("409 → 逐字文案「你已提交过申请，请等待处理」", () => {
    const ui = mapSubmitResponse(409);
    expect(ui.kind).toBe("error");
    expect(ui.message).toBe("你已提交过申请，请等待处理");
  });

  test("429 → 逐字文案「今日申请次数已用完」", () => {
    const ui = mapSubmitResponse(429);
    expect(ui.kind).toBe("error");
    expect(ui.message).toBe("今日申请次数已用完");
  });

  test("401 → 跳认证页，不在弹层里显示错误", () => {
    const ui = mapSubmitResponse(401);
    expect(ui.kind).toBe("redirect_auth");
    expect(ui.kind === "redirect_auth" && ui.redirectTo).toBe(AUTH_PAGE_PATH);
  });

  test("其他错误码 → 通用文案，不暴露后端细节", () => {
    expect(mapSubmitResponse(500)).toEqual({ kind: "error", message: ERROR_MESSAGES.generic });
    expect(mapSubmitResponse(400)).toEqual({ kind: "error", message: ERROR_MESSAGES.generic });
    expect(mapSubmitResponse(503)).toEqual({ kind: "error", message: ERROR_MESSAGES.generic });
  });

  test("四条文案互不相同，不会串台", () => {
    const messages = [
      mapSubmitResponse(200).message,
      mapSubmitResponse(409).message,
      mapSubmitResponse(429).message,
      mapSubmitResponse(500).message,
    ];
    expect(new Set(messages).size).toBe(4);
  });

  test("mock transport 能分别产出四种状态码", async () => {
    for (const scenario of ["success", "conflict", "too_many", "unauthorized"] as const) {
      const res = await createMockTransport(scenario)({ purpose: "business", message: msgOf(20) });
      const expected = MOCK_RESPONSES[scenario].statusCode;
      expect(res.statusCode).toBe(expected);
      expect(mapSubmitResponse(res.statusCode).kind).toBe(
        expected === 200 ? "success" : expected === 401 ? "redirect_auth" : "error",
      );
    }
  });

  test("sequence transport 按次序返回，末位重复（用于录屏连续操作）", async () => {
    const t = createSequenceTransport(["conflict", "too_many", "success"]);
    const p = { purpose: "business", message: msgOf(20) };
    expect((await t(p)).statusCode).toBe(409);
    expect((await t(p)).statusCode).toBe(429);
    expect((await t(p)).statusCode).toBe(200);
    // 超出长度后停在最后一个场景，不会 undefined 崩掉
    expect((await t(p)).statusCode).toBe(200);
    expect((await t(p)).statusCode).toBe(200);
  });

  test("mock 响应体里的 message 与界面文案一致，避免前后端各写一套", () => {
    expect(MOCK_RESPONSES.conflict.data.message).toBe(ERROR_MESSAGES.conflict409);
    expect(MOCK_RESPONSES.too_many.data.message).toBe(ERROR_MESSAGES.tooMany429);
  });
});
