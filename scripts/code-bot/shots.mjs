// Pictures of the screens before and after a change, on computer and phone.
// Usage: node shots.mjs take <before|after> <folder> <screens JSON>
//        node shots.mjs join <folder> <screens JSON>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = "http://127.0.0.1:3000";
const DEVICES = { computer: { width: 1280, height: 860 }, phone: { width: 390, height: 844 } };
const DEVICE_LABEL = { computer: "מחשב", phone: "טלפון" };
const SAFE = /^\/[a-z-]*$/;

const [mode, ...rest] = process.argv.slice(2);
const folder = mode === "take" ? rest[1] : rest[0];
const screens = JSON.parse(rest.at(-1)).filter((screen) => SAFE.test(screen)).slice(0, 3);
const file = (when, screen, device) => `${folder}/${when}-${screen.slice(1) || "home"}-${device}.png`;
mkdirSync(folder, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
if (mode === "take") {
  for (const [device, viewport] of Object.entries(DEVICES)) {
    const context = await browser.newContext({ viewport, locale: "he-IL", timezoneId: "Asia/Jerusalem", reducedMotion: "reduce" });
    const signIn = await context.request.post(`${BASE}/api/session`, { data: { email: "tal@playsmart.local" } });
    if (!signIn.ok()) throw new Error(`sign-in failed: ${signIn.status()}`);
    for (const screen of screens) {
      const page = await context.newPage();
      const response = await page.goto(BASE + screen, { waitUntil: "networkidle", timeout: 120_000 });
      if (!response?.ok()) throw new Error(`${screen} answered ${response?.status()}`);
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}*{caret-color:transparent!important}" });
      await page.waitForTimeout(800);
      await page.screenshot({ path: file(rest[0], screen, device) });
      await page.close();
    }
    await context.close();
  }
} else {
  const shots = [];
  for (const screen of screens) {
    for (const device of Object.keys(DEVICES)) {
      const [before, after] = ["before", "after"].map((when) => file(when, screen, device));
      if (!existsSync(before) || !existsSync(after)) continue;
      const [a, b] = [readFileSync(before), readFileSync(after)];
      const width = device === "computer" ? 900 : 390;
      const page = await browser.newPage({ viewport: { width: 2 * width + 72, height: 600 } });
      const side = (label, data) =>
        `<figure><figcaption>${label}</figcaption><img src="data:image/png;base64,${data.toString("base64")}"></figure>`;
      await page.setContent(`<html dir="rtl"><style>
        body{margin:0;padding:24px;display:flex;gap:24px;background:#e8ebf1;font:700 24px Arial,sans-serif;color:#14233b}
        figure{margin:0;width:${width}px}figcaption{margin-bottom:10px}img{width:100%;border-radius:10px;display:block}
        </style><body>${side(`לפני · ${DEVICE_LABEL[device]}`, a)}${side("אחרי", b)}</body></html>`);
      const name = `${screen.slice(1) || "home"}-${device}.png`;
      await page.locator("body").screenshot({ path: `${folder}/${name}` });
      await page.close();
      shots.push({ name, screen, device, same: a.equals(b) });
    }
  }
  writeFileSync(`${folder}/shots.json`, JSON.stringify(shots));
}
await browser.close();
