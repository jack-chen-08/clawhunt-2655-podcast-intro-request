/**
 * 接口桩。S2-IAM 与申请接口都还没上线，本单先用 mock 覆盖四种返回。
 * 上线时把 `submitIntroRequest` 换成真实 request 即可，签名不变。
 */

export type MockScenario = "success" | "conflict" | "too_many" | "unauthorized" | "server_error";

export interface MockResponse {
  statusCode: number;
  data: Record<string, unknown>;
}

/** 四种返回对应的固定响应体，文案与后端约定保持一致。 */
export const MOCK_RESPONSES: Readonly<Record<MockScenario, MockResponse>> = {
  success: {
    statusCode: 200,
    data: { ok: true, request_id: "req_mock_0001", status: "reviewing" },
  },
  conflict: {
    statusCode: 409,
    data: { code: "INTRO_REQUEST_EXISTS", message: "你已提交过申请，请等待处理" },
  },
  too_many: {
    statusCode: 429,
    data: { code: "DAILY_LIMIT_REACHED", message: "今日申请次数已用完" },
  },
  unauthorized: {
    statusCode: 401,
    data: { code: "UNAUTHENTICATED", message: "请先完成认证" },
  },
  server_error: {
    statusCode: 500,
    data: { code: "INTERNAL", message: "服务异常" },
  },
};

export type Transport = (payload: {
  purpose: string;
  message: string;
}) => Promise<MockResponse>;

/** 造一个固定返回某场景的 transport，用于组件联调与截图。 */
export function createMockTransport(scenario: MockScenario): Transport {
  return async () => MOCK_RESPONSES[scenario];
}

/** 造一个按调用次序依次返回不同场景的 transport，用于录屏连续操作。 */
export function createSequenceTransport(scenarios: MockScenario[]): Transport {
  let i = 0;
  return async () => {
    const s = scenarios[Math.min(i, scenarios.length - 1)];
    i += 1;
    return MOCK_RESPONSES[s];
  };
}

/** 当前已有未关闭申请时的 mock 数据（用于状态按钮）。 */
export const MOCK_OPEN_REQUESTS = {
  reviewing: { status: "reviewing" as const, request_id: "req_mock_0101" },
  approved: { status: "approved" as const, request_id: "req_mock_0102" },
  rejected: { status: "rejected" as const, request_id: "req_mock_0103" },
  none: null,
};
