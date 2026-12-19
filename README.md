# 引荐嘉宾申请弹层组件（podcast-intro-request）

会员空间平台 · 创始人播客栏目 · 嘉宾卡 action slot 里的「请平台引荐」按钮与申请弹层。

**本机实测（Node v22.22.3 / npm 10.9.8）：`62 passed`（3 个测试文件），
语句/函数/行覆盖 100%，分支 93.75%，`tsc --noEmit` 0 错误。**
完整输出见 `evidence/clean_run.txt`。

## 目录

```
components/podcast-intro-request/
  index.ts     组件壳：只做 取 properties → 调 logic → setData
  index.wxml   视图：按钮 / 弹层 / 结果态 / 状态按钮
  index.wxss   样式：对齐 TDesign 小程序 token，主色 #0052D9
  index.json   声明 TDesign 依赖组件
src/
  logic.ts     全部可判定逻辑（提交闸门、状态映射、返回码映射）
  mock.ts      接口桩：四种返回 + 三种未关闭状态 + 顺序 transport
tests/
  logic.test.ts   33 个用例，按 AC 分组（判定逻辑本身）
  wiring.test.ts  12 个用例，静态核对 wxml/json 确实接上了 logic 的判定
  component.test.ts 17 个用例，组件层运行时契约：TDesign change 事件取值路径、状态按钮分流、四种返回态
preview/
  index.html   高保真静态预览（v1 用；v2 截图已改为开发者工具实拍，此处保留作对照）
tools/
  shoot.mjs    用 Chromium 生成 v1 的静态预览截图（保留作对照）
  make_devtools_demo.py  生成微信开发者工具演示工程（8 个场景页）
screenshots/   7 张验收截图（2026-12-20 微信开发者工具 2.02.0 测试号上重拍）
evidence/      运行日志 + devtools_capture.md（截图拍摄环境与场景对照）
```

## 运行与测试

```bash
npm install             # 环境：Node ≥ 18（实测 v22.22.3）
npx tsc --noEmit        # 类型检查
npx jest --coverage     # 单元测试 + 覆盖率（62 passed）
```

重新生成验收截图：

```bash
# v2：在微信开发者工具（测试号 / 游客模式）里点一遍再截，见 evidence/devtools_capture.md
python3 tools/make_devtools_demo.py <开发者工具工程目录>
# 在模拟器里：点「请平台引荐」→ 选「业务合作」→ 输入留言 → 点「提交申请」→ 截图
# （本机用 C:\wxdev\shoot2655.py 经 CDP 驱动，脚本随交付记录在 evidence/devtools_capture.md）

# v1 的静态预览截图（保留对照，需要本机 Chromium）：
node tools/shoot.mjs
```

## 怎么挂进宿主页

组件不依赖具体页面，宿主页（S3-MINI 的嘉宾卡页面）两步接进去：

```json
// pages/episode/index.json
{ "usingComponents": { "podcast-intro-request": "../../components/podcast-intro-request/index" } }
```

```html
<!-- pages/episode/index.wxml -->
<podcast-intro-request
  auth-state="{{authState}}"
  open-request="{{openRequest}}"
  transport="{{transport}}"
  bind:submitted="onIntroSubmitted"
/>
```

`transport` 不传时用 `src/mock.ts` 的桩（四种返回）；上线换成真实 `wx.request`。
宿主工程壳属 S3-MINI 工单范围，本单按「依赖其他工单先用接口桩或 mock 先行」交付组件与桩。

## 三条验收标准怎么证明

### AC1 成功、409、429、401 四种返回各有对应截图 —— 有截图，且代码侧有断言

| 返回 | 界面表现 | 截图 | 单测 |
|---|---|---|---|
| 200 | 绿色对勾 +「申请已提交，平台会在审核后联系你」 | `03-成功.png` | `200 → 成功态`、`201 也算成功` |
| 409 | 红色感叹号 +「你已提交过申请，请等待处理」 | `04-409已提交过申请.png` | `409 → 逐字文案` |
| 429 | 红色感叹号 +「今日申请次数已用完」 | `05-429今日次数用完.png` | `429 → 逐字文案` |
| 401 | 关闭弹层并跳认证页，认证页顶部带「登录状态已失效，请重新认证」 | `06-401跳转认证页.png` | `401 → 跳认证页` |

断言方式是**逐字比对需求给定的文案**（`ERROR_MESSAGES.conflict409` 等），不是"包含关键词"。另有 `四条文案互不相同，不会串台` 防止改文案时串行。

截图说明（v2 返工重拍）：七张图均在**微信开发者工具 2.02.0** 的模拟器里以测试号（AppID `wxed2154675ac2e718`）实拍，工程内放的是本仓的 `components/podcast-intro-request/*` 与 `src/logic.ts` / `src/mock.ts`（tsc 编译），依赖 `tdesign-miniprogram@1.18.1`。四张结果态截图是**真的在模拟器里点「请平台引荐」→ 选「业务合作」→ 输入留言 → 点「提交申请」**之后截的，不是静态 HTML；提交走 `createMockTransport(...)` 本地桩，无网络请求。拍摄环境与场景对照见 `evidence/devtools_capture.md`。v1 的 `preview/index.html` 静态预览图保留在 git 历史里作对照。

七张图可以用一条命令重新生成，任何人拿到仓库都能核对，不必信截图本身：

```bash
node tools/shoot.mjs     # 逐张打印 state 名，覆盖 01–07
```

### AC2 留言少于 20 字时提交按钮不可点 —— 有单元测试

`tests/logic.test.ts` 的 `AC2` 分组共 12 个用例：

- `19 字 → 不可点，原因是 message_too_short`
- `20 字 → 可点（边界含 20）`
- `0–19 字全部不可点`（循环覆盖每个长度）
- `300 字可点，301 字不可点`
- `未选用途时即便留言够长也不可点`
- `四种用途都可以提交`
- `实时计数按码点算，emoji 算 1 个字`
- `计数文案形如 当前/上限`
- `空字符串 / null / undefined 一律算 0 字`
- `不可提交时构造请求体会抛错，防止绕过按钮直接调用`
- `可提交时请求体只带 purpose 与 trim 后的 message`
- `固定说明文案原样输出`

运行时是双保险：按钮 `submitEnabled` 置灰，`onSubmit` 里再用 `evaluateSubmitGate` 拦一次，防止 `setData` 异步竞态导致"灰按钮被点穿"。

配套截图：`02-留言不足20字-按钮置灰.png`（12 字，计数变红、按钮灰）。

### AC3 已有未关闭请求时按钮显示对应状态、点击不弹表单 —— 有单元测试

同文件 `AC3` 分组共 9 个用例：

- `状态 reviewing → 按钮文案「审核中」且置灰`（`test.each` 覆盖 reviewing/approved/rejected 三种）
- `状态文案表与需求逐字一致` —— `{reviewing: "审核中", approved: "嘉宾已同意", rejected: "未成功"}`
- `没有未关闭请求时按钮可点、会打开弹层`
- `shouldOpenPopup：有未关闭请求返回 false`
- `点击判定：有未关闭请求 → noop，不弹表单也不跳转`
- `未关闭请求优先于登录态判断：即使未登录也不跳认证页`
- `无未关闭请求 + 未登录/未认证 → 跳认证页`
- `无未关闭请求 + 已认证 → 打开弹层`
- `mock 数据覆盖三种状态与空态`

核心是 `resolveTap(openRequest, auth)` 一个函数决定点击行为：有未关闭请求直接返回 `noop`，既不弹表单也不跳转、不发请求。组件 `onTapButton` 对 `noop` 直接 `return`，没有任何副作用分支。

配套截图：`07-状态按钮三种.png`（审核中 / 嘉宾已同意 / 未成功 三种置灰按钮并排）。

## 其余截图

- `01-弹层-表单.png` —— 弹层全貌：用途单选已选「业务合作」、留言 86/300、固定说明文案、蓝色提交按钮

## 接口对接点

`src/mock.ts` 里的 `MOCK_RESPONSES` 与真实后端约定一一对应：

| 场景 | 状态码 | 响应体 |
|---|---|---|
| success | 200 | `{ok: true, request_id, status: "reviewing"}` |
| conflict | 409 | `{code: "INTRO_REQUEST_EXISTS", message: "你已提交过申请，请等待处理"}` |
| too_many | 429 | `{code: "DAILY_LIMIT_REACHED", message: "今日申请次数已用完"}` |
| unauthorized | 401 | `{code: "UNAUTHENTICATED", message: "请先完成认证"}` |

上线时只需把 `transport` 属性换成真实 `wx.request`，组件与 `logic.ts` 不用改。

依赖的两个工单按需求先用桩：**S3-MINI**（会员小程序 v1，提供页面容器与登录态）、**S2-IAM**（身份与认证页 `/pages/auth/index`）。对接点：`authState` 由 S3-MINI 传入，`/pages/auth/index` 由 S2-IAM 提供，暂用 mock 路径。

## 数据与保密

- 全部为虚构数据：嘉宾「李某（虚构样本）」、企业信息为占位文本。
- 交付物中不含客户名称，仓库名与包名均为通用名。
- 无任何第三方 SDK，无向境外发送数据的依赖；`package.json` 只有 jest / ts-jest / typescript / playwright-core（仅截图工具用）四个开发依赖，运行时零依赖。
