/**
 * Checks the email settings (Mailgun and SMTP) and, given an address, sends one real test email
 * the same way candidate emails go out: Mailgun first, then SMTP.
 *
 *   npm run mail:check                    # what is set (never prints a key or password)
 *   npm run mail:check -- you@example.com # also sends a test invitation to that address
 *
 * A Mailgun sandbox domain only delivers to authorized recipients. Gmail needs an app password.
 */
import "../libs/load-env";
import { mailgunSettings } from "../libs/mailgun";
import { smtpSettings } from "../libs/smtp";
import { deliverEmail, emailServices, inviteEmail } from "../libs/hiring/emails";

const mg = mailgunSettings();
const smtp = smtpSettings();
const yes = (value) => (value ? "set" : "NOT SET");

console.log("Mailgun");
console.log(`  MAILGUN_API_KEY   ${yes(mg.apiKey)}`);
console.log(`  MAILGUN_DOMAIN    ${mg.domain || "NOT SET"}${mg.sandbox ? "  (sandbox: authorized recipients only)" : ""}`);
console.log(`  region / API      ${mg.region} / ${mg.url}`);
console.log(`  sender            ${mg.from || "(needs MAILGUN_DOMAIN)"}`);
console.log("SMTP");
console.log(`  SMTP_SERVER       ${smtp.host || "NOT SET"}`);
console.log(`  SMTP_PORT         ${smtp.port}`);
console.log(`  SENDER_EMAIL      ${smtp.user || "NOT SET"}`);
console.log(`  SENDER_PASSWORD   ${yes(smtp.hasPassword)}`);

const services = emailServices();
if (!services.length) {
  console.error("\nNo email service is set up: invites are only saved as files (recruiters download them).");
  console.error("Quickest fix: a Gmail app password. Set SMTP_SERVER=smtp.gmail.com, SMTP_PORT=587, SENDER_EMAIL and SENDER_PASSWORD in .env.local.");
  process.exit(1);
}
console.log(`\nTried in this order: ${services.join(", then ")}`);

const to = process.argv[2];
if (!to) {
  console.log("Add an address to send a test email: npm run mail:check -- you@example.com");
  process.exit(0);
}

const message = inviteEmail({
  candidateName: "Test Candidate",
  jobTitle: "Test role (email check)",
  link: `${(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:8085").replace(/\/$/, "")}/interview/this-is-only-a-test-link`,
  expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
  maxMinutes: 25,
  recordVideo: true,
  trackBehavior: true,
  hiringTeam: "Raasta-AI",
});

deliverEmail({ to, ...message, subject: `[Test] ${message.subject}`, tags: ["mail-check"] }, { saveAs: "mail-check" })
  .then((result) => {
    console.log(`\nSent to ${to} through ${result.delivered}${result.id ? ` (${result.id})` : ""}. Check the inbox and the spam folder.`);
    process.exit(0);
  })
  .catch((error) => {
    console.error(`\nNot sent. ${error.message}`);
    if (error.hint) console.error(`Hint: ${error.hint}`);
    if (error.savedFile) console.error(`A copy was saved as outbox/${error.savedFile} in storage.`);
    process.exit(1);
  });
