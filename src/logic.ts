/**
 * 引荐申请的全部可判定逻辑。
 *
 * 组件层（components/podcast-intro-request/index.ts）只做「取数据 → 调这里 → 渲染」，
 * 不做任何 if/else 业务判断，所以所有验收点都能被单元测试直接覆盖，
 * 不需要起小程序运行时。
 */

/** 留言长度下限（含）。少于这个数提交按钮不可点 —— 验收标准 2。 */
export const MIN_MESSAGE_LENGTH = 20;
/** 留言长度上限（含）。 */
export const MAX_MESSAGE_LENGTH = 300;

/** 固定说明文案，必须原样展示，不允许前端改写。 */
export const DISCLAIMER_TEXT =
  "平台工作人员会先审核，嘉宾同意后再为双方引荐，嘉宾联系方式不会公开";

/** 用途单选，四选一，默认不选。 */
export interface PurposeOption {
  value: PurposePurpose;
  label: string;
}

export type PurposePurpose = "business" | "consult" | "speak" | "other";

export const PURPOSE_OPTIONS: readonly PurposeOption[] = [
  { value: "business", label: "业务合作" },
  { value: "consult", label: "请教咨询" },
  { value: "speak", label: "邀请分享" },
  { value: "other", label: "其他" },
] as const;

/** 已有未关闭的申请时的三种状态。 */
export type OpenRequestStatus = "reviewing" | "approved" | "rejected";

export interface OpenRequest {
  status: OpenRequestStatus;
}

/** 状态 → 按钮文案。有未关闭请求时按钮不可点，只展示状态 —— 验收标准 3。 */
export const STATUS_BUTTON_TEXT: Readonly<Record<OpenRequestStatus, string>> = {
  reviewing: "审核中",
  approved: "嘉宾已同意",
  rejected: "未成功",
};

/** 默认按钮文案（没有未关闭请求时）。 */
export const DEFAULT_BUTTON_TEXT = "请平台引荐";

/**
 * 按 Unicode 码点计数：一个 emoji / 一个汉字都算 1 个字，
 * 不用 String.length（那是 UTF-16 码元，中文正常但 emoji 会算 2）。
 */
export function countChars(text: string | null | undefined): number {
  if (!text) return 0;
  return Array.from(text).length;
}

export interface SubmitGateInput {
  purpose: PurposePurpose | null;
  message: string;
}

export type SubmitBlockReason =
  | "purpose_missing"
  | "message_too_short"
  | "message_too_long"
  | null;

/** 提交按钮是否可点；同时给出不可点的具体原因，便于埋点和无障碍提示。 */
export function evaluateSubmitGate(input: SubmitGateInput): {
  enabled: boolean;
  reason: SubmitBlockReason;
  length: number;
  counterText: string;
} {
  const length = countChars(input.message);
  const counterText = `${length}/${MAX_MESSAGE_LENGTH}`;

  if (!input.purpose) {
    return { enabled: false, reason: "purpose_missing", length, counterText };
  }
  if (length < MIN_MESSAGE_LENGTH) {
    return { enabled: false, reason: "message_too_short", length, counterText };
  }
  if (length > MAX_MESSAGE_LENGTH) {
    return { enabled: false, reason: "message_too_long", length, counterText };
  }
  return { enabled: true, reason: null, length, counterText };
}

/** 按钮当前该显示什么、能不能点。 */
export interface ButtonState {
  text: string;
  disabled: boolean;
  /** 有未关闭请求时，按钮不是"打开弹层"，而是纯状态展示。 */
  opensPopup: boolean;
}

export function resolveButtonState(openRequest: OpenRequest | null): ButtonState {
  if (!openRequest) {
    return { text: DEFAULT_BUTTON_TEXT, disabled: false, opensPopup: true };
  }
  return {
    text: STATUS_BUTTON_TEXT[openRequest.status] ?? DEFAULT_BUTTON_TEXT,
    disabled: true,
    opensPopup: false,
  };
}

/**
 * 点击按钮时到底要不要弹表单 —— 验收标准 3 的直接判据。
 * 有未关闭请求 → false，且不产生任何副作用。
 */
export function shouldOpenPopup(openRequest: OpenRequest | null): boolean {
  return openRequest === null;
}

/** 认证状态。未登录或未认证都要先跳认证页。 */
export type AuthState = "anonymous" | "unverified" | "verified";

export interface TapOutcome {
  /** open_popup = 打开表单；redirect_auth = 跳认证页；noop = 什么都不做 */
  action: "open_popup" | "redirect_auth" | "noop";
  redirectTo?: string;
  reason?: string;
}

export const AUTH_PAGE_PATH = "/pages/auth/index";

/** 用户点「请平台引荐」时的判定顺序：先看有没有未关闭请求，再看登录态。 */
export function resolveTap(
  openRequest: OpenRequest | null,
  auth: AuthState,
): TapOutcome {
  if (!shouldOpenPopup(openRequest)) {
    return { action: "noop", reason: "open_request_exists" };
  }
  if (auth !== "verified") {
    return { action: "redirect_auth", redirectTo: AUTH_PAGE_PATH, reason: auth };
  }
  return { action: "open_popup" };
}

/** 提交接口的返回映射。 */
export type SubmitUiState =
  | { kind: "success"; message: string }
  | { kind: "error"; message: string }
  | { kind: "redirect_auth"; redirectTo: string; message?: string };

export const ERROR_MESSAGES = {
  conflict409: "你已提交过申请，请等待处理",
  tooMany429: "今日申请次数已用完",
  generic: "提交失败，请稍后重试",
} as const;

/**
 * HTTP 状态码 → 界面表现。
 * 409 / 429 / 401 的文案由需求逐字给定，不能自创。
 */
export function mapSubmitResponse(status: number): SubmitUiState {
  if (status >= 200 && status < 300) {
    return { kind: "success", message: "申请已提交，平台会在审核后联系你" };
  }
  if (status === 409) {
    return { kind: "error", message: ERROR_MESSAGES.conflict409 };
  }
  if (status === 429) {
    return { kind: "error", message: ERROR_MESSAGES.tooMany429 };
  }
  if (status === 401) {
    return { kind: "redirect_auth", redirectTo: AUTH_PAGE_PATH, message: "登录状态已失效，请重新认证" };
  }
  return { kind: "error", message: ERROR_MESSAGES.generic };
}

/** 请求体构造：只带表单需要的字段，不夹带用户标识（由后端从会话取）。 */
export interface SubmitPayload {
  purpose: PurposePurpose;
  message: string;
}

export function buildSubmitPayload(input: SubmitGateInput): SubmitPayload {
  const gate = evaluateSubmitGate(input);
  if (!gate.enabled) {
    throw new Error(`cannot submit: ${gate.reason}`);
  }
  return {
    purpose: input.purpose as PurposePurpose,
    message: input.message.trim(),
  };
}
