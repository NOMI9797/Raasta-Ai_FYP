// LinkedIn invite: the "Add a note to your invitation?" box. On 10 Dec 2026 the agent's invite to
// Aleena Khan failed with "Failed to send invite via modal" although the box was on screen (debug
// screenshot): the box's container matched twice, and a two-match locator throws, which read as
// "no modal". These pages copy that box locally, so nothing is sent to LinkedIn.
// Run: npx tsx --test tests/sales/linkedin-invite-modal.test.js   (needs Playwright's Chromium)
import "../../libs/load-env";
import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { chromium } from "playwright";
import { handleInviteModal } from "../../libs/linkedin-invite-automation";

// The box as LinkedIn showed it, inside two nested dialog containers; clicking "Send without a note"
// closes it and turns Connect into Pending, as on the real profile
const page2026 = (wrap) => `<!doctype html><body>
  <main><h1>Aleena Khan</h1><button id="connect" aria-label="Invite Aleena Khan to connect">Connect</button></main>
  ${wrap(`<h2>Add a note to your invitation?</h2>
    <p>Personalize your invitation to <strong>Aleena Khan</strong> by adding a note.</p>
    <button type="button"><span>Add a note</span></button>
    <button type="button" id="send"><span>Send without a note</span></button>`)}
  <script>
    document.getElementById("send").onclick = () => {
      document.getElementById("box").remove();
      const c = document.getElementById("connect");
      c.textContent = "Pending"; c.setAttribute("aria-label", "Pending, click to withdraw invitation");
      window.sent = (window.sent || 0) + 1;
    };
  </script></body>`;

describe("LinkedIn invite box (local copy, nothing sent)", () => {
  let browser;
  let available = true;
  before(async () => {
    try {
      browser = await chromium.launch();
    } catch {
      available = false;
    }
  });
  after(async () => browser?.close());

  const run = async (html) => {
    const page = await browser.newPage();
    await page.setContent(html);
    const ok = await handleInviteModal(page);
    const sent = await page.evaluate(() => window.sent || 0);
    await page.close();
    return { ok, sent };
  };

  test("two nested dialog containers (the 2026 layout): the box is found and the invite sent once", async (t) => {
    if (!available) return t.skip("Playwright's Chromium is not installed");
    const html = page2026((inner) => `<div id="box" role="dialog" aria-modal="true"><div role="dialog">${inner}</div></div>`);
    assert.deepEqual(await run(html), { ok: true, sent: 1 });
  });

  test("a <dialog> element with no role: found by its buttons", async (t) => {
    if (!available) return t.skip("Playwright's Chromium is not installed");
    const html = page2026((inner) => `<dialog id="box" open>${inner}</dialog>`);
    assert.deepEqual(await run(html), { ok: true, sent: 1 });
  });

  test("no box at all: reports failure and clicks nothing", async (t) => {
    if (!available) return t.skip("Playwright's Chromium is not installed");
    const page = await browser.newPage();
    await page.setContent("<body><button>Connect</button></body>");
    assert.equal(await handleInviteModal(page), false);
    await page.close();
  });
});
