/** 微信小程序运行时最小类型声明（只声明本组件实际用到的 API）。 */

declare function Component(options: Record<string, unknown>): void;

interface WxNavigateToOption {
  url: string;
  success?: () => void;
  fail?: () => void;
}

interface WxShowToastOption {
  title: string;
  icon?: "success" | "error" | "loading" | "none";
  duration?: number;
}

interface WxSetDataOption {
  [key: string]: unknown;
}

declare const wx: {
  navigateTo(option: WxNavigateToOption): void;
  showToast(option: WxShowToastOption): void;
  showLoading(option?: { title?: string }): void;
  hideLoading(): void;
};

declare interface WxComponentInstance {
  data: WxSetDataOption;
  setData(data: WxSetDataOption, callback?: () => void): void;
  triggerEvent(name: string, detail?: unknown, options?: Record<string, unknown>): void;
  properties: Record<string, unknown>;
}
