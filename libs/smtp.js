// SMTP sender for candidate emails (interview invites, reminders, outcome emails), used when Mailgun is
// not set up or fails. Gmail works with an app password (an ordinary Gmail password is refused):
//
//   SMTP_SERVER       smtp.gmail.com (or any SMTP server)
//   SMTP_PORT         587 (STARTTLS, default) or 465 (TLS)
//   SENDER_EMAIL      the account that sends, e.g. raasta.hiring@gmail.com
//   SENDER_PASSWORD   its app password (Google Account > Security > App passwords)
//
// The same settings send the sales emails (libs/sales/send/email.js). Nothing here logs the password,
// a body or a link. Relative imports only: also runs in the hiring worker.
import { MailError } from "./mailgun";

const clean = (value) => String(value ?? "").trim();

/** What the environment says about SMTP. Never returns the password. */
export function smtpSettings(env = process.env) {
  const host = clean(env.SMTP_SERVER);
  const user = clean(env.SENDER_EMAIL);
  const hasPassword = Boolean(clean(env.SENDER_PASSWORD));
  const port = Number(env.SMTP_PORT) || 587;
  const missing = [];
  if (!host) missing.push("SMTP_SERVER");
  if (!user) missing.push("SENDER_EMAIL");
  if (!hasPassword) missing.push("SENDER_PASSWORD");
  return { host, port, user, hasPassword, missing, configured: missing.length === 0, gmail: /gmail\.com$/i.test(host) };
}

export function isSmtpConfigured(env = process.env) {
  return smtpSettings(env).configured;
}

let cached = null; // { signature, transport }

async function getTransport(env) {
  const s = smtpSettings(env);
  const signature = `${s.host}|${s.port}|${s.user}|${env.SENDER_PASSWORD}`;
  if (cached?.signature === signature) return cached.transport;
  const nodemailer = (await import("nodemailer")).default;
  const transport = nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.port === 465, // 587 upgrades with STARTTLS
    auth: { user: s.user, pass: clean(env.SENDER_PASSWORD) },
    // Fail in seconds, not minutes: a recruiter is waiting on the invite button
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
  cached = { signature, transport };
  return transport;
}

function explain(error, s) {
  const code = error?.code;
  const status = Number(error?.responseCode) || null;
  if (code === "EAUTH" || status === 535 || status === 534) {
    return s.gmail
      ? "Gmail refused the sign-in. SENDER_PASSWORD must be an app password (Google Account > Security > 2-Step Verification > App passwords), not the account password."
      : "The SMTP server refused SENDER_EMAIL / SENDER_PASSWORD.";
  }
  if (["ETIMEDOUT", "ECONNECTION", "ECONNREFUSED", "ENOTFOUND", "ESOCKET", "EDNS"].includes(code)) {
    return `Couldn't reach ${s.host}:${s.port}. Check SMTP_SERVER and SMTP_PORT (587 or 465), and that this network allows outgoing mail.`;
  }
  if (status === 550 || status === 553 || code === "EENVELOPE") return "The mail server refused the recipient address.";
  return null;
}

// "Raasta-AI <noreply@x>" -> "Raasta-AI"; a bare address has no name
function displayName(from) {
  const match = /^\s*"?([^"<]*?)"?\s*<[^>]+>\s*$/.exec(String(from || ""));
  return match ? match[1].replace(/["<>]/g, "").trim() : "";
}

/**
 * Send one email over SMTP. The sender address is always SENDER_EMAIL (Gmail rewrites anything else);
 * only the display name of `from` is kept. Returns { id }. Throws a MailError with a hint.
 */
export async function sendSmtpEmail({ to, subject, text, html, from, replyTo }, { transport, env = process.env } = {}) {
  const s = smtpSettings(env);
  if (!s.configured && !transport) {
    throw new MailError(`SMTP is not configured: ${s.missing.join(", ")} not set`, { code: "not_configured" });
  }
  const name = displayName(from);
  try {
    const info = await (transport || (await getTransport(env))).sendMail({
      from: name ? { name, address: s.user } : s.user,
      to,
      subject: clean(subject).replace(/[\r\n]+/g, " "),
      ...(text ? { text } : {}),
      ...(html ? { html } : {}),
      ...(replyTo ? { replyTo } : {}),
    });
    return { id: info?.messageId || null };
  } catch (error) {
    const hint = explain(error, s);
    const status = Number(error?.responseCode) || null;
    // error.response can quote the server's reply; keep it short and never include the message
    const detail = clean(error?.code || "") + (status ? ` ${status}` : "");
    throw new MailError(`The SMTP server could not send the email${detail ? ` (${detail.trim()})` : ""}`, {
      code: status ? "rejected" : "unreachable",
      status,
      hint,
    });
  }
}
