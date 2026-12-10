// Invite / reminder / outcome emails, sending (Mailgun, SMTP) and the saved copy (docs/ai-hiring/08-invitations.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { deliverEmail, emailServices, formatExpiry, inviteEmail, inviteFileKey, outcomeEmail, readInviteFile, relativeExpiry, reminderEmail } from "../../libs/hiring/emails";

const VARS = {
  candidateName: "Sara Malik",
  jobTitle: "Platform <Engineer>",
  link: "http://localhost:8085/interview/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG",
  expiresAt: new Date("2026-10-10T14:30:00Z"),
  maxMinutes: 25,
  recordVideo: true,
  hiringTeam: "Acme Hiring",
};

test("invite: subject, link, expiry with timezone, requirements and privacy note", () => {
  const { subject, text, html } = inviteEmail(VARS);
  assert.equal(subject, "Your AI interview for Platform <Engineer>");
  for (const body of [text, html]) {
    assert.ok(body.includes(VARS.link), "contains the interview link");
    assert.match(body, /Saturday, 10 October 2026(,| at) 14:30 UTC/);
    assert.match(body, /Raasta AI Interviewer/);
    assert.match(body, /Chrome or Edge/);
    assert.match(body, /microphone and camera/);
    assert.match(body, /audio and video/);
    assert.match(body, /up to 25 minutes/);
    assert.match(body, /English only/);
  }
  assert.match(html, /Start my interview/);
  assert.match(html, /If the button doesn't work/);
  assert.ok(html.includes("Platform &lt;Engineer&gt;"), "job title is escaped in HTML");
  assert.ok(!html.includes("<Engineer>"));
});

test("invite without video asks only for a microphone", () => {
  const { text } = inviteEmail({ ...VARS, recordVideo: false, hiringTeam: null });
  assert.match(text, /a working microphone\n/);
  assert.match(text, /recorded \(audio\)/);
  assert.match(text, /the hiring team/);
});

test("reminder: relative expiry in the subject and a replacement-link note", () => {
  const now = new Date("2026-10-09T14:30:00Z");
  const { subject, text, html } = reminderEmail(VARS, now);
  assert.equal(subject, "Reminder: your AI interview for Platform <Engineer> expires in 24 hours");
  assert.match(text, /replaces the one in our earlier email/);
  assert.ok(html.includes(VARS.link));
  assert.equal(relativeExpiry(new Date(now.getTime() + 30 * 60000), now), "within the hour");
  assert.equal(relativeExpiry(new Date(now.getTime() + 72 * 3600000), now), "in 3 days");
});

test("emails never mention scores", () => {
  const all = [inviteEmail(VARS), reminderEmail(VARS), outcomeEmail({ outcome: "final_rejected", ...VARS }), outcomeEmail({ outcome: "final_shortlisted", ...VARS })];
  for (const { subject, text, html } of all) {
    assert.ok(!/score|%|points|rating/i.test(`${subject} ${text} ${html.replace(/width:\d+%|100%/g, "")}`));
  }
  assert.match(outcomeEmail({ outcome: "final_shortlisted", ...VARS }).subject, /next round/);
  assert.match(outcomeEmail({ outcome: "not_shortlisted", ...VARS }).text, /not to move forward/);
});

test("formatExpiry honours a configured timezone", () => {
  assert.match(formatExpiry("2026-10-10T14:30:00Z", "Asia/Karachi"), /19:30 \(Asia\/Karachi\)$/);
});

// No email service in these env values; tests that need one set it
const NO_MAIL = { MAILGUN_API_KEY: undefined, MAILGUN_DOMAIN: undefined, SMTP_SERVER: undefined, SENDER_EMAIL: undefined, SENDER_PASSWORD: undefined };
const SMTP = { SMTP_SERVER: "smtp.gmail.com", SMTP_PORT: "587", SENDER_EMAIL: "raasta.hiring@gmail.com", SENDER_PASSWORD: "app-password" };
const memoryStore = () => {
  const files = new Map();
  return { files, put: async (key, buffer) => { files.set(key, buffer.toString("utf8")); return { key }; }, read: async (key) => { if (!files.has(key)) throw new Error("not found"); return Buffer.from(files.get(key)); } };
};

test("deliverEmail: no email service set up, the email is saved as a file (real storage), and the link is never logged", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "outbox-"));
  const logged = [];
  const originals = { log: console.log, error: console.error, warn: console.warn };
  console.log = console.error = console.warn = (...args) => logged.push(args.join(" "));
  try {
    await withEnv({ ...NO_MAIL, STORAGE_DRIVER: "local", STORAGE_LOCAL_DIR: dir, NODE_ENV: "production" }, async () => {
      const result = await deliverEmail({ to: "sara@example.com", ...inviteEmail(VARS) }, { saveAs: "interview-iv1" });
      assert.deepEqual(result, { delivered: "outbox", file: "interview-iv1.html" }, "production saves the file too: nothing is lost");
      assert.ok(fs.readFileSync(path.join(dir, "outbox", "interview-iv1.html"), "utf8").includes(VARS.link));
      assert.match(fs.readFileSync(path.join(dir, "outbox", "interview-iv1.txt"), "utf8"), /^To: sara@example.com\nSubject: /);
      assert.ok((await readInviteFile("iv1")).toString("utf8").includes(VARS.link), "the recruiter's download finds it");
      assert.equal(await readInviteFile("iv-other"), null);
    });
    assert.ok(!logged.join("\n").includes(VARS.link), "the link is never logged");
  } finally {
    Object.assign(console, originals);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("deliverEmail: a custom sender gets the default from address", async () => {
  const sent = [];
  const custom = await deliverEmail({ to: "a@b.co", ...inviteEmail(VARS) }, { send: async (m) => sent.push(m) });
  assert.equal(custom.delivered, "custom");
  assert.match(sent[0].from, /noreply/);
});

test("emailServices: Mailgun first, then SMTP; SMTP needs server, sender and password", () => {
  assert.deepEqual(emailServices({}), []);
  assert.deepEqual(emailServices({ ...SMTP, SENDER_PASSWORD: "" }), []);
  assert.deepEqual(emailServices(SMTP), ["smtp"]);
  assert.deepEqual(emailServices({ ...SMTP, MAILGUN_API_KEY: "key-1" }), ["mailgun", "smtp"]);
  assert.equal(inviteFileKey("iv1"), "outbox/interview-iv1.html");
  assert.equal(inviteFileKey("../x"), "outbox/interview-.._x.html", "an id can't leave the outbox folder");
});

test("deliverEmail: through SMTP (Gmail) from SENDER_EMAIL with the display name kept, replies to the recruiter", async () => {
  const mails = [];
  const transport = { sendMail: async (m) => { mails.push(m); return { messageId: "<m1@gmail.com>" }; } };
  const store = memoryStore();
  const result = await deliverEmail({ to: "sara@example.com", replyTo: "recruiter@acme.com", ...inviteEmail(VARS) }, { transport, put: store.put, env: { ...NO_MAIL, ...SMTP } });
  assert.deepEqual(result, { delivered: "smtp", id: "<m1@gmail.com>" });
  assert.deepEqual(mails[0].from, { name: "Raasta-AI", address: "raasta.hiring@gmail.com" });
  assert.equal(mails[0].to, "sara@example.com");
  assert.equal(mails[0].replyTo, "recruiter@acme.com");
  assert.ok(mails[0].html.includes(VARS.link) && mails[0].text.includes(VARS.link));
  assert.equal(store.files.size, 0, "a sent email isn't saved");
});

test("deliverEmail: Mailgun failing falls back to SMTP", async () => {
  const client = { messages: { create: async () => { throw Object.assign(new Error("Forbidden"), { status: 403 }); } } };
  const transport = { sendMail: async () => ({ messageId: "<m2@gmail.com>" }) };
  const result = await deliverEmail({ to: "sara@example.com", ...inviteEmail(VARS) }, { client, transport, env: { ...SMTP, MAILGUN_API_KEY: "key-1", MAILGUN_DOMAIN: "sandbox1.mailgun.org" } });
  assert.deepEqual(result, { delivered: "smtp", id: "<m2@gmail.com>" });
});

test("deliverEmail: every service failing throws with what to fix, after saving the copy", async () => {
  const transport = { sendMail: async () => { throw Object.assign(new Error("Invalid login"), { code: "EAUTH", responseCode: 535 }); } };
  const store = memoryStore();
  await assert.rejects(
    deliverEmail({ to: "sara@example.com", ...inviteEmail(VARS) }, { transport, put: store.put, saveAs: "interview-iv9", env: { ...NO_MAIL, ...SMTP } }),
    (e) => /could not send/.test(e.message) && /app password/.test(e.hint) && e.savedFile === "interview-iv9.html" && !e.message.includes("app-password"),
  );
  assert.ok(store.files.get("outbox/interview-iv9.html").includes(VARS.link));
});

// ───────────────────────────── layout ─────────────────────────────

test("invite layout: details first, then the button, requirements and steps; English only is stated", () => {
  const { text, html } = inviteEmail({ ...VARS, canReply: true });

  // Plain text reads in sections
  const order = ["INTERVIEW DETAILS", "START YOUR INTERVIEW", "BEFORE YOU START", "HOW IT WORKS", "Privacy:", "Good luck!"].map((h) => text.indexOf(h));
  assert.ok(order.every((i) => i >= 0), "every section is there");
  assert.deepEqual(order, [...order].sort((a, b) => a - b), "in a sensible order");
  assert.match(text, /Language:\s+English only/);
  assert.match(text, /Length:\s+up to 25 minutes/);
  assert.match(text, /Complete by:\s+Saturday, 10 October 2026(,| at) 14:30 UTC/);
  assert.match(text, /Questions\? Just reply to this email\./);

  // HTML is a table layout with the details box before the button
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<table role="presentation"/);
  assert.ok(html.indexOf("Complete by") < html.indexOf("Start my interview"));
  assert.ok(html.indexOf("Start my interview") < html.indexOf("Before you start"));
  assert.match(html, /<ol /);
  assert.match(html, /Questions\? Just reply to this email\./);
  assert.match(html, /display:none[^>]*>You(&#39;|')ve been shortlisted for Platform &lt;Engineer&gt;\./, "a preheader for the inbox preview");
  assert.ok(!/<script|javascript:/i.test(html));
});

test("invite footer promises a reply only when replies reach someone", () => {
  const withReply = inviteEmail({ ...VARS, canReply: true });
  const without = inviteEmail(VARS);
  assert.match(withReply.html, /Just reply to this email/);
  assert.ok(!/reply to this email/i.test(without.text.replace(/replaces the one in our earlier email/, "")));
  assert.ok(!/Just reply/.test(without.html));
});

test("reminder: a notice above the content, and the link of the invite", () => {
  const now = new Date("2026-10-09T14:30:00Z");
  const { text, html } = reminderEmail(VARS, now);
  assert.ok(text.startsWith("This is a reminder: your interview link expires in 24 hours."));
  assert.ok(html.indexOf("This is a reminder") < html.indexOf("Your interview for"));
  assert.ok(html.includes(VARS.link));
});

test("outcome emails: a heading, the team, a footer, and a decline is kind and short", () => {
  const no = outcomeEmail({ outcome: "final_rejected", ...VARS });
  assert.match(no.html, /An update on your application/);
  assert.match(no.text, /Acme Hiring has decided not to move forward/);
  assert.match(no.text, /Acme Hiring via Raasta-AI/);
  const yes = outcomeEmail({ outcome: "final_shortlisted", ...VARS, canReply: true });
  assert.match(yes.html, /You(&#39;|')ve moved to the next round/);
  assert.match(yes.text, /Questions\? Just reply/);
});

// ───────────────────────────── delivery through Mailgun ─────────────────────────────

function withEnv(values, fn) {
  const saved = {};
  for (const key of Object.keys(values)) saved[key] = process.env[key];
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  return Promise.resolve(fn()).finally(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
}

test("deliverEmail: with a key and a domain the email goes through Mailgun, from the configured sender, replies to the recruiter", async () => {
  const calls = [];
  const client = { messages: { create: async (domain, data) => { calls.push({ domain, data }); return { id: "<id@mg.example.com>", message: "Queued." }; } } };
  await withEnv({ ...NO_MAIL, MAILGUN_API_KEY: "key-1", MAILGUN_DOMAIN: "mg.example.com", MAILGUN_FROM: undefined, NODE_ENV: "production" }, async () => {
    const message = inviteEmail(VARS);
    const result = await deliverEmail({ to: "sara@example.com", replyTo: "recruiter@acme.com", tags: ["interview-invite"], ...message }, { client });
    assert.deepEqual(result, { delivered: "mailgun", id: "<id@mg.example.com>" });
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].domain, "mg.example.com");
  assert.equal(calls[0].data.from, "Raasta-AI <noreply@mg.example.com>");
  assert.deepEqual(calls[0].data.to, ["sara@example.com"]);
  assert.equal(calls[0].data["h:Reply-To"], "recruiter@acme.com");
  assert.equal(calls[0].data["o:tracking"], "no");
  assert.ok(calls[0].data.html.includes(VARS.link), "the link reaches Mailgun untouched");
  assert.ok(calls[0].data.text.includes(VARS.link));
});

test("deliverEmail: a key without a domain fails loudly instead of quietly using the outbox", async () => {
  const store = memoryStore();
  await withEnv({ ...NO_MAIL, MAILGUN_API_KEY: "key-1", NODE_ENV: "development" }, async () => {
    await assert.rejects(deliverEmail({ to: "a@b.co", ...inviteEmail(VARS) }, { put: store.put }), /MAILGUN_DOMAIN is not set/);
  });
});
