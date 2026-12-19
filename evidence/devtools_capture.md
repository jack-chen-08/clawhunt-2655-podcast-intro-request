# 验收截图拍摄环境（rework round 1 · 微信开发者工具）

- 拍摄日期：2026-12-20
- 工具：微信开发者工具 2.02.0（Windows，`C:\wxdev`），**测试号登录**，AppID `wxed2154675ac2e718`
- 模拟器：开发者工具内置模拟器，页面视口 488×941，`pages/<scene>/index`
- 工程来源：
  - 组件 `components/podcast-intro-request/*`、`src/logic.ts`、`src/mock.ts` 直接取自本仓（tsc 编译为 JS 后放进工程）
  - `tdesign-miniprogram@1.18.1`（npm install → `miniprogram_npm/tdesign-miniprogram`）
  - 页面由 `tools/make_devtools_demo.py` 生成（form / short / success / conflict / too_many / unauthorized / states / auth 共 8 页），各页只通过 mock transport 指定预期返回码
- 交互方式：**在模拟器里真实操作**（CDP 派发鼠标事件）：点「请平台引荐」→ 选「业务合作」→ 在 textarea 输入留言 → 点「提交申请」→ 截结果态。**不是**静态 HTML 预览。
- 提交走的是 `createMockTransport(...)` 本地桩，**不发起任何网络请求**，不产生真实申请。

| 文件 | 场景 | 触发路径 |
|---|---|---|
| `01-弹层-表单.png` | 点「请平台引荐」后的空表单 | 点触发按钮 |
| `02-留言不足20字-按钮置灰.png` | 选「业务合作」+ 输入「想聊下合作」(5 字) | 提交按钮置灰 |
| `03-成功.png` | mock 200 | 34 字留言 → 提交申请 |
| `04-409已提交过申请.png` | mock 409 | 同上 |
| `05-429今日次数用完.png` | mock 429 | 同上 |
| `06-401跳转认证页.png` | mock 401 | 提交后跳 `/pages/auth/index`（「请先完成认证 / 登录状态已失效，请重新认证。」） |
| `07-状态按钮三种.png` | 三张卡分别 openRequest = reviewing / approved / rejected | 无交互，状态按钮「审核中 / 嘉宾已同意 / 未成功」 |
