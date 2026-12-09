// What an invite records when its email doesn't reach the candidate (libs/hiring/invitations.js):
// saved as a file because no email service is set up, or a failed send (retryable, copy saved).
import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, interviews, jobs, users } from "../../libs/schema";
import { EMAIL_FAILED_PREFIX, EMAIL_SAVED_PREFIX, InviteError, sendReminder } from "../../libs/hiring/invitations";
import { MailError } from "../../libs/mailgun";

const NOW = new Date("2026-12-09T10:00:00Z");

function fakeDb() {
  const interview = { id: "iv1", candidateId: "c1", status: "invited", openedAt: null, reminderSentAt: null, expiresAt: new Date(NOW.getTime() + 48 * 3600e3), errorMessage: null };
  const rows = new Map([
    [interviews, [interview]],
    [candidates, [{ id: "c1", jobId: "j1", name: "Sara Malik", email: "sara@example.com" }]],
    [jobs, [{ id: "j1", userId: "u1", title: "Engineer", hiringConfig: {} }]],
    [users, [{ name: "Acme Hiring", email: "recruiter@acme.com" }]],
  ]);
  return {
    interview,
    // select(fields) with candidate/job keys is the joined candidate + job + owner read; otherwise one table
    select: (fields) => {
      const joined = fields && "candidate" in fields;
      const result = (table) => (joined
        ? [{ candidate: rows.get(candidates)[0], job: rows.get(jobs)[0], ownerName: rows.get(users)[0].name, ownerEmail: rows.get(users)[0].email }]
        : rows.get(table) || []);
      const chain = (table) => ({ innerJoin: () => chain(table), leftJoin: () => chain(table), where: () => ({ limit: async () => result(table) }) });
      return { from: chain };
    },
    update: () => ({
      set: (values) => {
        Object.assign(interview, values);
        const after = { returning: async () => [{ id: "iv1" }], then: (resolve) => resolve() };
        return { where: () => after };
      },
    }),
  };
}

test("invite email: no email service set up, saved as a file under the interview's name, and the row says so", async () => {
  const database = fakeDb();
  const calls = [];
  const result = await sendReminder("iv1", {
    database, now: () => NOW,
    deliver: async (message, options) => { calls.push({ message, options }); return { delivered: "outbox", file: `${options.saveAs}.html` }; },
  });
  assert.equal(calls[0].options.saveAs, "interview-iv1");
  assert.equal(calls[0].message.to, "sara@example.com");
  assert.equal(calls[0].message.replyTo, "recruiter@acme.com");
  assert.deepEqual(result, { interviewId: "iv1", delivered: "outbox", emailed: false });
  assert.ok(database.interview.errorMessage.startsWith(`${EMAIL_SAVED_PREFIX}:`));
});

test("invite email: sent clears any earlier problem", async () => {
  const database = fakeDb();
  database.interview.errorMessage = `${EMAIL_SAVED_PREFIX}: earlier`;
  const result = await sendReminder("iv1", { database, now: () => NOW, deliver: async () => ({ delivered: "smtp", id: "<m@x>" }) });
  assert.equal(result.emailed, true);
  assert.equal(database.interview.errorMessage, null);
});

test("invite email: a failed send keeps the reason and hint, mentions the saved copy, and is retryable", async () => {
  const database = fakeDb();
  const failure = Object.assign(new MailError("The SMTP server could not send the email (EAUTH 535)", { hint: "Use an app password." }), { savedFile: "interview-iv1.html" });
  await assert.rejects(
    sendReminder("iv1", { database, now: () => NOW, deliver: async () => { throw failure; } }),
    (e) => e instanceof InviteError && e.retryable && e.code === "email_failed" && /EAUTH 535/.test(e.message) && /copy was saved/.test(e.message),
  );
  assert.equal(database.interview.errorMessage, `${EMAIL_FAILED_PREFIX}: The SMTP server could not send the email (EAUTH 535) — Use an app password.`);
});
