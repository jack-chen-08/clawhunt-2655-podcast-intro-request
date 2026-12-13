/**
 * 引荐嘉宾申请弹层组件。
 *
 * 组件只负责：取 properties → 调 src/logic.ts → setData 渲染。
 * 所有可判定逻辑（20 字下限、状态按钮、四种返回）都在 logic.ts 里，
 * 由 tests/logic.test.ts 覆盖，组件层没有独立的 if/else 业务分支。
 */

import {
  AUTH_PAGE_PATH,
  buildSubmitPayload,
  countChars,
  DEFAULT_BUTTON_TEXT,
  DISCLAIMER_TEXT,
  evaluateSubmitGate,
  MAX_MESSAGE_LENGTH,
  MIN_MESSAGE_LENGTH,
  mapSubmitResponse,
  PURPOSE_OPTIONS,
  resolveButtonState,
  resolveTap,
  type AuthState,
  type OpenRequest,
  type PurposePurpose,
} from "../../src/logic";

interface ComponentData {
  disclaimer: string;
  purposeOptions: typeof PURPOSE_OPTIONS;
  minLength: number;
  maxLength: number;
  buttonText: string;
  buttonDisabled: boolean;
  popupVisible: boolean;
  purpose: PurposePurpose | null;
  message: string;
  counterText: string;
  submitEnabled: boolean;
  submitBlockReason: string | null;
  submitting: boolean;
  resultKind: "success" | "error" | "redirect_auth" | null;
  resultMessage: string;
}

/** 组件实例：把 methods / properties 都挂上，方法间互相调用才有类型。 */
type Comp = WxComponentInstance & {
  properties: ComponentProps;
  syncButtonState: () => void;
  openPopup: () => void;
  applyGate: (patch: { purpose?: PurposePurpose }) => void;
};

interface ComponentProps {
  episodeId: string;
  guestName: string;
  openRequest: OpenRequest | null;
  authState: AuthState;
  transport: (payload: { purpose: string; message: string }) => Promise<{
    statusCode: number;
    data: Record<string, unknown>;
  }>;
}

Component({
  properties: {
    episodeId: { type: String, value: "" },
    guestName: { type: String, value: "" },
    // 已有未关闭的申请：{ status: "reviewing" | "approved" | "rejected" } 或 null
    openRequest: { type: Object, value: null },
    // anonymous | unverified | verified
    authState: { type: String, value: "verified" },
    // 接口桩，上线时换成真实 request
    transport: { type: Function, value: null },
  },

  data: {
    disclaimer: DISCLAIMER_TEXT,
    purposeOptions: PURPOSE_OPTIONS,
    minLength: MIN_MESSAGE_LENGTH,
    maxLength: MAX_MESSAGE_LENGTH,
    buttonText: DEFAULT_BUTTON_TEXT,
    buttonDisabled: false,
    popupVisible: false,
    purpose: null,
    message: "",
    counterText: "0/" + MAX_MESSAGE_LENGTH,
    submitEnabled: false,
    submitBlockReason: "purpose_missing",
    submitting: false,
    resultKind: null,
    resultMessage: "",
  } as ComponentData,

  lifetimes: {
    attached(this: Comp) {
      this.syncButtonState();
    },
  },

  observers: {
    openRequest(this: Comp) {
      this.syncButtonState();
    },
  },

  methods: {
    /** 根据 openRequest 同步按钮文案与可点状态 —— 验收标准 3 的渲染侧。 */
    syncButtonState(this: Comp) {
      const state = resolveButtonState(this.properties.openRequest ?? null);
      this.setData({
        buttonText: state.text,
        buttonDisabled: state.disabled,
        // 有未关闭请求时，弹层必须保持关闭
        popupVisible: state.opensPopup ? (this.data as unknown as ComponentData).popupVisible : false,
      });
    },

    onTapButton(this: Comp) {
      const outcome = resolveTap(this.properties.openRequest ?? null, this.properties.authState);
      if (outcome.action === "noop") {
        // 已有未关闭请求：按钮是状态展示，点击不弹表单、不跳转、不请求
        return;
      }
      if (outcome.action === "redirect_auth") {
        wx.navigateTo({ url: outcome.redirectTo ?? AUTH_PAGE_PATH });
        return;
      }
      this.openPopup();
    },

    openPopup(this: Comp) {
      this.setData({
        popupVisible: true,
        resultKind: null,
        resultMessage: "",
      });
    },

    onClosePopup(this: Comp) {
      this.setData({ popupVisible: false });
    },

    /**
     * TDesign t-radio-group 的 change 事件把选中值放在 e.detail.value；
     * 兼容性兜底再读一次 dataset.value（老版本 t-radio + data-value 写法）。
     */
    onSelectPurpose(
      this: Comp,
      e: {
        detail?: { value?: PurposePurpose };
        currentTarget?: { dataset?: { value?: PurposePurpose } };
      },
    ) {
      const purpose = e?.detail?.value ?? e?.currentTarget?.dataset?.value;
      if (!purpose) {
        return;
      }
      this.applyGate({ purpose });
    },

    onInputMessage(this: Comp, e: { detail: { value: string } }) {
      const message = e.detail.value ?? "";
      const length = countChars(message);
      this.setData({
        message,
        counterText: length + "/" + MAX_MESSAGE_LENGTH,
      });
      this.applyGate({});
    },

    /** 统一重算提交闸门，保证按钮状态和计数永远与当前输入一致。 */
    applyGate(this: Comp, patch: { purpose?: PurposePurpose }) {
      const data = this.data as unknown as ComponentData;
      const purpose = patch.purpose !== undefined ? patch.purpose : data.purpose;
      const gate = evaluateSubmitGate({ purpose, message: data.message });
      this.setData({
        purpose,
        counterText: gate.counterText,
        submitEnabled: gate.enabled,
        submitBlockReason: gate.reason,
      });
    },

    async onSubmit(this: Comp) {
      const data = this.data as unknown as ComponentData;
      const gate = evaluateSubmitGate({ purpose: data.purpose, message: data.message });
      if (!gate.enabled) {
        // 双重保险：按钮已置灰，这里再拦一次，防止 setData 异步竞态
        this.setData({ submitEnabled: false, submitBlockReason: gate.reason });
        return;
      }

      this.setData({ submitting: true, resultKind: null, resultMessage: "" });
      try {
        const payload = buildSubmitPayload({ purpose: data.purpose, message: data.message });
        const res = await this.properties.transport(payload);
        const ui = mapSubmitResponse(res.statusCode);

        if (ui.kind === "redirect_auth") {
          this.setData({ submitting: false, popupVisible: false });
          wx.navigateTo({ url: ui.redirectTo });
          return;
        }
        this.setData({
          submitting: false,
          resultKind: ui.kind,
          resultMessage: ui.message,
        });
      } catch (err) {
        this.setData({
          submitting: false,
          resultKind: "error",
          resultMessage: "提交失败，请稍后重试",
        });
      }
    },
  },
});
