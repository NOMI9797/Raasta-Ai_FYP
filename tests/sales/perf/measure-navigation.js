// Measures how fast the sales screens open, first visit and revisit, and how long their main APIs take
// (docs/ai-hiring/21 §11). Run against a running app (npm run dev or npm run serve):
//
//   RAASTA_EMAIL=you@example.com RAASTA_PASSWORD=... node tests/sales/perf/measure-navigation.js
//   BASE_URL=http://localhost:8085 (default)   HEADED=1 to watch it
//
// It only reads: it opens screens and calls GET APIs, and changes no data. The password comes from the
// environment and is never printed.
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:8085";
const ROUTE = [
  "/dashboard/sales/campaigns",
  "/dashboard/sales/conversations",
  "/dashboard/sales/meetings",
  "/dashboard/sales/approvals",
  "/dashboard/sales/knowledge",
  "/dashboard/sales/campaigns",
  "/dashboard/sales/conversations",
  "/dashboard/sales/meetings",
  "/dashboard/sales/approvals",
  "/dashboard/sales/knowledge",
];
const APIS = ["/api/campaigns", "/api/sales/campaigns/overview", "/api/sales/conversations", "/api/sales/meetings", "/api/sales/agent/inbox", "/api/sales/knowledge"];
// Calls that belong to the screens (not the session, notifications or setup checks of the shell)
const SCREEN_API = /^\/api\/(sales|campaigns|agents|leads)/;

async function main() {
  const { RAASTA_EMAIL: email, RAASTA_PASSWORD: password } = process.env;
  if (!email || !password) throw new Error("Set RAASTA_EMAIL and RAASTA_PASSWORD");
  const browser = await chromium.launch({ headless: !process.env.HEADED });
  const page = await browser.newPage();
  try {
    await page.goto(`${BASE}/signin`);
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/, { timeout: 60000 });

    const calls = [];
    page.on("request", (r) => {
      if (r.url().startsWith(`${BASE}/api/`)) calls.push(new URL(r.url()).pathname);
    });

    console.log("Screen                              open (ms)  API calls");
    for (const [i, path] of ROUTE.entries()) {
      calls.length = 0;
      const t0 = Date.now();
      if (i === 0) await page.goto(BASE + path);
      else await page.click(`aside a[href="${path}"], nav a[href="${path}"]`);
      await page.waitForURL(`**${path}`);
      await page.waitForFunction(() => !document.querySelector("main .loading, main .animate-spin"), null, { timeout: 60000 }).catch(() => {});
      const ms = Date.now() - t0;
      await page.waitForTimeout(2000);
      const own = calls.filter((c) => SCREEN_API.test(c));
      console.log(`${path.padEnd(36)}${String(ms).padStart(9)}  ${own.join(", ") || "none (from cache)"}`);
    }

    console.log("\nAPI (3 calls each, ms)");
    const times = await page.evaluate(async (apis) => {
      const out = {};
      for (const u of apis) {
        const t = [];
        for (let i = 0; i < 3; i++) {
          const s = performance.now();
          const r = await fetch(u);
          await r.text();
          t.push(Math.round(performance.now() - s) + (r.ok ? "" : ` (${r.status})`));
        }
        out[u] = t.join(" / ");
      }
      return out;
    }, APIS);
    for (const [u, t] of Object.entries(times)) console.log(`${u.padEnd(36)}${t}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
