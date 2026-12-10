/* global globalThis */
// How many database queries one sales agent check (a "tick") makes, and how long it takes.
// With the database in the cloud (~230 ms a round trip), the number of queries made one after
// another is what makes the background worker slow. Creates a throwaway user and campaign with
// fake research, scoring and writing (nothing leaves the machine), then removes them.
// Run: npx tsx tests/sales/perf/agent-tick-queries.js
import "../../../libs/load-env";
import postgres from "postgres";

const stats = { count: 0, byTable: {}, trace: [], t0: 0 };
let counting = false;
globalThis.pgClient = postgres(process.env.DATABASE_URL, {
  ssl: process.env.DATABASE_SSL === "false" ? false : "require",
  max: 10,
  connection: { TimeZone: "UTC" },
  debug: (_conn, query) => {
    if (!counting) return;
    stats.count++;
    const m = query.match(/(?:from|into|update)\s+"?(\w+)"?/i);
    const key = `${query.trim().split(/\s/)[0].toLowerCase()} ${m ? m[1] : "?"}`;
    stats.byTable[key] = (stats.byTable[key] || 0) + 1;
    if (process.env.TRACE) stats.trace.push(`${String(Date.now() - stats.t0).padStart(6)} ms  ${query.replace(/\s+/g, " ").slice(0, 110)}`);
  },
});

async function main() {
  const { advanceSalesRun } = await import("../../../libs/sales/agent/sales-agent");
  const { db } = await import("../../../libs/db");
  const { leads, messages } = await import("../../../libs/schema");
  const { eq } = await import("drizzle-orm");
  const f = await import("../helpers/fixtures");

  const user = await f.createUser({ name: "Tick timing" });
  try {
    const campaign = await f.createCampaign(user.id, { name: "Tick timing" });
    for (const company of ["Acme", "Orbit Labs", "Low Fit Traders", "Northwind", "Globex"]) await f.createCompanyLead(user.id, campaign.id, { company });
    const run = await f.createRun(user.id, campaign.id, { mode: "assisted" });
    const deps = {
      tick: async () => {},
      notifyFn: async () => {},
      emailFn: async () => ({ ok: true }),
      researchFn: async (lead) => {
        const research = { status: "done", website: "https://x.test", emails: [`hr@${lead.id.slice(0, 6)}.test`], phones: [], decisionMakers: [] };
        const [u] = await db.update(leads).set({ sourceData: { ...lead.sourceData, research } }).where(eq(leads.id, lead.id)).returning();
        return u;
      },
      scoreFn: async ({ lead }) => ({ score: lead.company === "Low Fit Traders" ? 20 : 80, reason: "test", model: "fake", scoredAt: new Date().toISOString() }),
      writeFn: async ({ lead, userId }) => {
        const [message] = await db.insert(messages).values({ userId, leadId: lead.id, campaignId: lead.campaignId, source: lead.source, channel: "email", status: "draft", subject: "Hi", recipient: lead.sourceData?.research?.emails?.[0], content: "Hi", model: "fake" }).returning();
        return { message };
      },
    };

    const tick = async (label) => {
      stats.count = 0; stats.byTable = {}; stats.trace = []; stats.t0 = Date.now();
      counting = true;
      const t = Date.now();
      const out = await advanceSalesRun(run.id, deps);
      counting = false;
      const top = Object.entries(stats.byTable).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ×${v}`).join(", ");
      console.log(`${label}: ${stats.count} queries, ${((Date.now() - t) / 1000).toFixed(1)} s${out?.more ? " (more to do)" : ""}\n   ${top}`);
      if (process.env.TRACE && label.startsWith(process.env.TRACE)) console.log(stats.trace.join("\n"));
      return out;
    };

    let out = await tick("tick 1 (research, score, write)");
    for (let i = 2; i <= 4 && out?.more; i++) out = await tick(`tick ${i}`);
    await tick("quiet tick (nothing new: the 15-minute check)");
  } finally {
    await f.removeUser(user.id);
    await globalThis.pgClient.end();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
