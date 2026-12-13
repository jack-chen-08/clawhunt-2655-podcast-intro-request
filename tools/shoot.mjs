#!/usr/bin/env node
/**
 * 复现 screenshots/ 里的七张验收截图。
 *
 *   npm i -D playwright-core        # 已随 devDependencies 安装
 *   node tools/shoot.mjs            # 需要本机有 Chromium，或用 CHROME_PATH 指定
 *   CHROME_PATH=/path/to/chrome node tools/shoot.mjs
 *
 * 原理：preview/index.html 是 index.wxml + index.wxss 的同构渲染（同一套 class 与文案常量），
 * 用 ?state= 切换结果态，?len= 控制留言字数，?purpose= 控制用途选中项。
 * 截图固定 375×812（iPhone 逻辑分辨率），deviceScaleFactor=1。
 */
import { chromium } from "playwright-core";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "screenshots");
const PAGE = "file://" + path.join(ROOT, "preview", "index.html");

// [文件名, 查询串] —— 与 README「三条验收标准怎么证明」里的每张图一一对应
const STATES = [
  ["01-弹层-表单", "state=sheet&len=86&purpose=business"],
  ["02-留言不足20字-按钮置灰", "state=short&len=12&purpose=business"],
  ["03-成功", "state=success"],
  ["04-409已提交过申请", "state=409"],
  ["05-429今日次数用完", "state=429"],
  ["06-401跳转认证页", "state=401"],
  ["07-状态按钮三种", "state=status"],
];

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const cache = path.join(process.env.HOME || "", ".cache", "ms-playwright");
  if (fs.existsSync(cache)) {
    for (const d of fs.readdirSync(cache).filter((x) => x.startsWith("chromium-")).sort()) {
      for (const rel of ["chrome-linux/chrome", "chrome-linux64/chrome"]) {
        const p = path.join(cache, d, rel);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return undefined; // 交给 playwright 自己找
}

const exe = chromePath();
const browser = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 1 });

fs.mkdirSync(OUT, { recursive: true });
for (const [name, query] of STATES) {
  await page.goto(`${PAGE}?${query}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.log(`✓ ${name}.png  (?${query})`);
}
await browser.close();
console.log(`\n${STATES.length} 张已写入 ${path.relative(process.cwd(), OUT)}/`);
