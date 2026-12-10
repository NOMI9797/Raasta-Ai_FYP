// Candidate emails for the AI hiring pipeline (docs/ai-hiring/08-invitations.md).
// Raasta-AI branded, HTML + plain text. Never include scores.
// Sent through Mailgun (libs/mailgun.js) and/or SMTP such as Gmail (libs/smtp.js), whichever is set up,
// one after the other. When no email goes out (nothing set up, or every service failed) a copy is saved
// in storage under outbox/, so the recruiter can download it and send the link themselves.
// Links are never logged.
// Relative imports only — also runs in the hiring worker.
import config from "../../config";
import { MailError, defaultFrom, sendEmail } from "../mailgun";
import { isSmtpConfigured, sendSmtpEmail } from "../smtp";
import { getObjectBuffer, putObject } from "./storage";

const BRAND = config.appName || "Raasta-AI";
const INTERVIEWER = "Raasta AI Interviewer";
const ACCENT = "#4f46e5";

export function appUrl() {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "http://localhost:8085").replace(/\/$/, "");
}

export function interviewLink(token) {
  return `${appUrl()}/interview/${token}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** "Friday, 10 October 2026, 14:30 UTC" (candidate-friendly, with the timezone) */
export function formatExpiry(date, timeZone = process.env.EMAIL_TIMEZONE || "UTC") {
  const d = new Date(date);
  const formatted = new Intl.DateTimeFormat("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone,
  }).format(d);
  return `${formatted} ${timeZone === "UTC" ? "UTC" : `(${timeZone})`}`;
}

/** "in 5 hours" / "in 2 days" */
export function relativeExpiry(date, now = new Date()) {
  const ms = new Date(date) - now;
  if (ms < 3600000) return "within the hour";
  const hours = Math.round(ms / 3600000);
  if (hours < 48) return `in ${hours} hour${hours === 1 ? "" : "s"}`;
  return `in ${Math.round(hours / 24)} days`;
}

function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "there";
}

// ───────────────────────────── HTML building blocks ─────────────────────────────
// Email clients ignore most modern CSS, so the layout is nested tables with inline styles.

const FONT = "font-family:'Segoe UI',Helvetica,Arial,sans-serif;";

const para = (html, margin = "0 0 16px") => `<p style="margin:${margin};${FONT}font-size:15px;line-height:1.6;color:#1f2937">${html}</p>`;
const heading = (text) => `<h1 style="margin:0 0 18px;${FONT}font-size:22px;line-height:1.3;font-weight:700;color:#111827">${text}</h1>`;
const subheading = (text) => `<h2 style="margin:28px 0 10px;${FONT}font-size:13px;line-height:1.4;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#6b7280">${text}</h2>`;

function list(items, ordered = false) {
  const tag = ordered ? "ol" : "ul";
  const rows = items.map((item) => `<li style="margin:0 0 6px;padding-left:2px">${item}</li>`).join("");
  return `<${tag} style="margin:0 0 8px;padding-left:22px;${FONT}font-size:15px;line-height:1.55;color:#1f2937">${rows}</${tag}>`;
}

function detailsBox(rows) {
  const body = rows.map(([label, value], i) => `<tr>
<td style="padding:${i === 0 ? "14px" : "6px"} 12px ${i === rows.length - 1 ? "14px" : "6px"} 18px;${FONT}font-size:13px;color:#6b7280;white-space:nowrap;vertical-align:top">${label}</td>
<td style="padding:${i === 0 ? "14px" : "6px"} 18px ${i === rows.length - 1 ? "14px" : "6px"} 0;${FONT}font-size:14px;font-weight:600;color:#111827;vertical-align:top">${value}</td>
</tr>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;background:#f5f6ff;border:1px solid #e0e3ff;border-radius:10px">${body}</table>`;
}

function button({ label, href }) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 14px"><tr>
<td align="center" bgcolor="${ACCENT}" style="border-radius:8px"><a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 30px;${FONT}font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(label)}</a></td>
</tr></table>
<p style="margin:0 0 8px;${FONT}font-size:13px;line-height:1.5;color:#6b7280">If the button doesn't work, copy this link into your browser:<br><a href="${escapeHtml(href)}" style="color:${ACCENT};word-break:break-all">${escapeHtml(href)}</a></p>`;
}

function note(html, { tone = "muted", margin = "18px 0 0" } = {}) {
  const colours = tone === "warning"
    ? { bg: "#fffbeb", border: "#fde68a", text: "#92400e" }
    : { bg: "#f9fafb", border: "#e5e7eb", text: "#4b5563" };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:${margin};background:${colours.bg};border:1px solid ${colours.border};border-radius:8px"><tr>
<td style="padding:12px 16px;${FONT}font-size:13px;line-height:1.55;color:${colours.text}">${html}</td></tr></table>`;
}

function layout({ title, preheader, content, footer }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${escapeHtml(preheader || "")}${"&nbsp;&zwnj;".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">
<tr><td style="padding:0 4px 14px;${FONT}font-size:20px;font-weight:700;color:${ACCENT}">${escapeHtml(BRAND)}</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px 30px">${content}</td></tr>
<tr><td style="padding:16px 4px 0;${FONT}font-size:12px;line-height:1.6;color:#6b7280">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

function footerHtml({ team, jobTitle, canReply }) {
  const why = jobTitle ? `You are receiving this email because you applied for ${escapeHtml(jobTitle)}. ` : "";
  return `${why}Sent by ${escapeHtml(BRAND)} on behalf of ${escapeHtml(team)}.${canReply ? " Questions? Just reply to this email." : ""}`;
}

function footerText({ team, jobTitle, canReply }) {
  const why = jobTitle ? `You are receiving this email because you applied for ${jobTitle}.\n` : "";
  return `--\n${why}Sent by ${BRAND} on behalf of ${team}.${canReply ? " Questions? Just reply to this email." : ""}`;
}

// ───────────────────────────── invite / reminder ─────────────────────────────

function requirementsList({ recordVideo }) {
  return [
    "a quiet place",
    "Chrome or Edge on a laptop or desktop computer",
    recordVideo ? "a working microphone and camera" : "a working microphone",
    "a stable internet connection",
  ];
}

// What is recorded and analysed, in one sentence candidates read before they agree
function privacyLine({ recordVideo, trackBehavior, team }) {
  const analysed = recordVideo && trackBehavior ? ", analysed with the help of AI (including eye movement, head movement and facial expressions on camera)" : ", evaluated with the help of AI";
  return `Privacy: the interview is recorded (${recordVideo ? "audio and video" : "audio"})${analysed} and reviewed by ${team}.`;
}

const steps = () => [
  "Open the link and allow microphone access (and camera access if asked). A short check makes sure everything works.",
  `The ${INTERVIEWER} asks each question aloud. Answer by speaking, in English: the whole interview is conducted in English.`,
  "When you finish an answer, press <em>I've finished my answer</em>. You can repeat a question twice, or end the interview at any time.",
];

const stepsText = () => steps().map((s) => s.replace(/<\/?em>/g, '"'));

/** "up to 25 minutes" */
const lengthLabel = (minutes) => `up to ${minutes} minutes`;

/**
 * Invite email. vars: { candidateName, jobTitle, link, expiresAt, maxMinutes, recordVideo, trackBehavior,
 * hiringTeam, canReply }. `notice` (reminders) is a line shown above everything else.
 */
export function inviteEmail({ candidateName, jobTitle, link, expiresAt, maxMinutes, recordVideo, trackBehavior, hiringTeam, canReply = false, notice = null }) {
  const name = firstName(candidateName);
  const team = hiringTeam || "the hiring team";
  const expiry = formatExpiry(expiresAt);
  const reqs = requirementsList({ recordVideo });
  const length = lengthLabel(maxMinutes);
  const privacy = privacyLine({ recordVideo, trackBehavior, team });
  const subject = `Your AI interview for ${jobTitle}`;
  const intro = `Congratulations, you've been shortlisted for ${jobTitle}. The next step is a short voice interview with the ${INTERVIEWER}, which you can take whenever suits you before the deadline below.`;

  const text = [
    ...(notice ? [notice, ""] : []),
    `Hi ${name},`,
    "",
    intro,
    "",
    "INTERVIEW DETAILS",
    `  Role:         ${jobTitle}`,
    `  Format:       Voice interview with the ${INTERVIEWER}`,
    "  Language:     English only",
    `  Length:       ${length}`,
    `  Complete by:  ${expiry}`,
    "",
    "START YOUR INTERVIEW",
    link,
    "",
    "BEFORE YOU START, YOU WILL NEED",
    ...reqs.map((r) => `- ${r}`),
    "",
    "HOW IT WORKS",
    ...stepsText().map((s, i) => `${i + 1}. ${s}`),
    "",
    privacy,
    "",
    "Good luck!",
    `${team} via ${BRAND}`,
    "",
    footerText({ team, jobTitle, canReply }),
  ].join("\n");

  const html = layout({
    title: subject,
    preheader: `You've been shortlisted for ${jobTitle}. Your voice interview takes ${length}.`,
    footer: footerHtml({ team, jobTitle, canReply }),
    content: [
      notice ? note(escapeHtml(notice), { tone: "warning", margin: "0 0 22px" }) : "",
      heading(`Your interview for ${escapeHtml(jobTitle)}`),
      para(`Hi ${escapeHtml(name)},`),
      para(`Congratulations, you've been shortlisted for <strong>${escapeHtml(jobTitle)}</strong>. The next step is a short voice interview with the ${INTERVIEWER}, which you can take whenever suits you before the deadline below.`),
      detailsBox([
        ["Role", escapeHtml(jobTitle)],
        ["Format", `Voice interview with the ${INTERVIEWER}`],
        ["Language", "English only"],
        ["Length", escapeHtml(length)],
        ["Complete by", escapeHtml(expiry)],
      ]),
      button({ label: "Start my interview", href: link }),
      subheading("Before you start, you will need"),
      list(reqs.map(escapeHtml)),
      subheading("How it works"),
      list(steps(), true),
      note(escapeHtml(privacy)),
      para(`Good luck!<br>${escapeHtml(team)} via ${escapeHtml(BRAND)}`, "22px 0 0"),
    ].join(""),
  });
  return { subject, text, html };
}

/** Reminder email: same content, subject and a notice line say when it expires. */
export function reminderEmail(vars, now = new Date()) {
  const when = relativeExpiry(vars.expiresAt, now);
  const notice = `This is a reminder: your interview link expires ${when}. This link replaces the one in our earlier email.`;
  const invite = inviteEmail({ ...vars, notice });
  return { ...invite, subject: `Reminder: your AI interview for ${vars.jobTitle} expires ${when}` };
}

// ───────────────────────────── outcome ─────────────────────────────

/**
 * Outcome emails (Phase 7+, only with sendOutcomeEmails and after the recruiter approves).
 * outcome: "final_shortlisted" | "final_rejected" | "not_shortlisted"
 */
export function outcomeEmail({ outcome, candidateName, jobTitle, hiringTeam, canReply = false }) {
  const name = firstName(candidateName);
  const team = hiringTeam || "the hiring team";
  const positive = outcome === "final_shortlisted";
  const subject = positive ? `You've moved to the next round for ${jobTitle}` : `Your application for ${jobTitle}`;
  const lines = positive
    ? [`Hi ${name},`, `Good news: you've moved to the next round for ${jobTitle}.`, `${team} will contact you soon with the next steps.`]
    : [`Hi ${name},`, `Thank you for your interest in ${jobTitle} and for the time you spent on your application.`,
      `After careful consideration, ${team} has decided not to move forward with your application at this time.`, "We wish you the best in your search."];
  return {
    subject,
    text: `${lines.join("\n\n")}\n\n${team} via ${BRAND}\n\n${footerText({ team, jobTitle, canReply })}`,
    html: layout({
      title: subject,
      preheader: lines[1],
      footer: footerHtml({ team, jobTitle, canReply }),
      content: [
        heading(escapeHtml(positive ? "You've moved to the next round" : "An update on your application")),
        ...lines.map((line) => para(escapeHtml(line))),
        para(`${escapeHtml(team)} via ${escapeHtml(BRAND)}`, "22px 0 0"),
      ].join(""),
    }),
  };
}

// ───────────────────────────── delivery ─────────────────────────────

export const OUTBOX_PREFIX = "outbox/";

/**
 * The email services that are set up, in the order they are tried: "mailgun" (MAILGUN_API_KEY; a key
 * without a domain is tried and fails loudly) and "smtp" (SMTP_SERVER, SENDER_EMAIL, SENDER_PASSWORD).
 * Empty means emails are only saved as files.
 */
export function emailServices(env = process.env) {
  const services = [];
  if (String(env.MAILGUN_API_KEY ?? "").trim()) services.push("mailgun");
  if (isSmtpConfigured(env)) services.push("smtp");
  return services;
}

const safeName = (value) => String(value).replace(/[^a-z0-9@._-]/gi, "_").slice(0, 120);

/** Storage key of a saved interview invite: one per interview, the latest link wins. */
export function inviteFileKey(interviewId) {
  return `${OUTBOX_PREFIX}interview-${safeName(interviewId)}.html`;
}

/** The saved copy of an interview's invite (HTML), or null when none was saved. */
export async function readInviteFile(interviewId, { read = getObjectBuffer } = {}) {
  try {
    return await read(inviteFileKey(interviewId));
  } catch {
    return null;
  }
}

async function saveCopy({ to, subject, text, html }, saveAs, put) {
  const base = saveAs ? safeName(saveAs) : `${new Date().toISOString().replace(/[:.]/g, "-")}-${safeName(to)}`;
  const page = html || `<pre>${escapeHtml(text)}</pre>`;
  await put(`${OUTBOX_PREFIX}${base}.html`, Buffer.from(page, "utf8"), "text/html; charset=utf-8");
  await put(`${OUTBOX_PREFIX}${base}.txt`, Buffer.from(`To: ${to}\nSubject: ${subject}\n\n${text || ""}`, "utf8"), "text/plain; charset=utf-8");
  return `${base}.html`;
}

/**
 * Send an email through the services that are set up (emailServices), first one that works.
 *
 * Returns { delivered: "mailgun" | "smtp", id } when it was sent, or { delivered: "outbox", file } when
 * no service is set up: the email was only saved (outbox/<file>, plus a .txt copy).
 * Throws a MailError when every service failed; the copy is saved first and named in error.savedFile.
 * options.saveAs names the saved copy (invites use "interview-<id>", so the latest one can be found).
 * Never logs the body (it can contain an invite link).
 */
export async function deliverEmail({ to, subject, text, html, from, replyTo, tags }, { send, client, transport, saveAs, put = putObject, env = process.env } = {}) {
  const sender = from || defaultFrom(env);
  if (send) {
    await send({ to, subject, text, html, from: sender, replyTo, tags });
    return { delivered: "custom" };
  }
  const failures = [];
  for (const service of emailServices(env)) {
    try {
      if (service === "mailgun") {
        const result = await sendEmail({ to, subject, text, html, from: sender, replyTo, tags }, { client, env });
        return { delivered: "mailgun", id: result.id };
      }
      const result = await sendSmtpEmail({ to, subject, text, html, from: sender, replyTo }, { transport, env });
      return { delivered: "smtp", id: result.id };
    } catch (error) {
      failures.push({ service, error });
    }
  }

  // Nothing went out: keep a copy the recruiter can download and send themselves
  let file = null;
  try {
    file = await saveCopy({ to, subject, text, html }, saveAs, put);
  } catch {
    // storage is down too; the error below still says the email wasn't sent
  }
  if (!failures.length) return { delivered: "outbox", file };

  const label = { mailgun: "Mailgun", smtp: "SMTP" };
  const error = new MailError(
    failures.length === 1 ? failures[0].error.message : failures.map((f) => `${label[f.service]}: ${f.error.message}`).join("; "),
    { code: failures[failures.length - 1].error.code || "rejected", hint: failures.map((f) => f.error.hint).filter(Boolean).join(" ") || null },
  );
  error.savedFile = file;
  throw error;
}
