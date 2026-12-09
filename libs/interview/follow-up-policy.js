// What the interviewer does after an answer (docs/ai-hiring/09-interview-engine.md, "Follow-up policy";
// the review behind it: docs/ai-hiring/23-interviewer-follow-ups.md).
//
// A follow-up exists to finish judging the PLANNED question against the JOB's requirements. It probes one
// specific gap the answer left — missing depth, a missing example, a claim to verify, a possible
// inaccuracy — and never chases a tangent the candidate raised. Off-topic answers and attempts to steer
// the interview are brought back to the question once, then the interview moves on. Empty answers and
// "can you repeat that?" get the question again without counting as an answer. Refusals and "I've never
// used it" move on. Each gap is probed at most once per question, and a follow-up never repeats a question
// already asked or one planned for later.
//
// Pure functions only: the session engine supplies the analysis and the time budget, so every decision
// is unit-tested without an LLM (tests/hiring/follow-up-policy.test.js).
// Relative imports only — runs in the interview engine.
import { detectSteering, isDecline, isRepeatRequest } from "./intent";

export const GAP_TYPES = ["inaccuracy", "missing_depth", "missing_example", "unverified_claim"];
// Most important first: a wrong statement, then the "how/why" the question asked for, then the
// concrete example, then checking a claim
const GAP_PRIORITY = Object.fromEntries(GAP_TYPES.map((type, index) => [type, index]));
// Gaps that are about the planned question by definition; the others must name the question or a requirement
const QUESTION_GAPS = new Set(["missing_depth", "missing_example"]);

export const SHORT_ANSWER_WORDS = 12;
export const LONG_ANSWER_WORDS = 200;
export const MAX_REDIRECTS = 1;          // per planned question: bring a wandering candidate back once
const SHORT_AFTER_FOLLOW_UP_WORDS = 8;   // a follow-up answered in a few words: the candidate has no more to give

// The older analyzer's seven reasons, as gaps. Three of them only ever chased tangents ("an interesting
// new topic", "deep experience worth exploring", "I can tell you more"), so they map to nothing.
const LEGACY_REASON_GAPS = {
  answer_incomplete: "missing_depth",
  skill_avoided: "missing_depth",
  contradiction: "inaccuracy",
  multi_step_required: "missing_example",
  new_topic_opened: null,
  deep_experience: null,
  natural_cues: null,
};

// Words that carry no topic: English function words and the vocabulary every interview question shares
export const STOP_WORDS = new Set(`a an and are as at be been being but by can could did do does doing done for from had has have
how i if in into is it its just like me my no not of on or our so some such than that the their them then there these they this
those to too up us was we were what when where which while who why will with would you your yours yourself also very really
about after again all am any because before both each few more most other over same should only own through under until
describe explain tell walk talk give share example examples experience experiences time times situation situations question
questions answer answers approach approached handle handled handling thing things something anything everything way ways kind
sort lot lots well good great use used using make made work worked working project projects role team job company
specific specifically particular please think know want need get got go going went say said let one two first also
yes yeah okay ok sure um uh hmm mm mhm oh ah er erm`.split(/\s+/));

const FILLER = new Set(["um", "uh", "hmm", "mm", "mhm", "oh", "ah", "er", "erm", "thank", "thanks", "you", "hello", "hi", "bye", "so", "well"]);
const NO_EXPERIENCE = /\b(?:i|i've|ive|i have)\s+(?:never|not)\s+(?:really\s+)?(?:used|worked|done|tried|had)\b|\b(?:no|any)\s+(?:real\s+|prior\s+|hands on\s+|practical\s+)?experience\s+(?:with|in|of)\b/;
const MAX_NO_EXPERIENCE_WORDS = 14;

const wordList = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9+#.'\s-]/g, " ").split(/\s+/)
  .map((w) => w.replace(/^[.'-]+|[.'-]+$/g, "")).filter(Boolean);

function stem(word) {
  let w = word;
  if (w.length > 4 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w.length > 6 ? w.slice(0, 6) : w;
}

/** The topic-bearing words of a text, stemmed and de-duplicated ("Deploying Kubernetes clusters" → deploy, kubern, cluste). */
export function contentWords(text) {
  const out = new Set();
  for (const word of wordList(Array.isArray(text) ? text.join(" ") : text)) {
    if (word.length < 2 || STOP_WORDS.has(word) || /^\d+$/.test(word)) continue;
    out.add(stem(word));
  }
  return [...out];
}

/** Share of the smaller question's topic words found in the other one (0–1). */
export function questionOverlap(a, b) {
  const x = contentWords(a);
  const y = new Set(contentWords(b));
  if (!x.length || !y.size) return 0;
  const shared = x.filter((w) => y.has(w)).length;
  return shared / Math.min(x.length, y.size);
}

/** True when `text` asks what one of `others` already asks (or is planned to ask). */
export function isDuplicateQuestion(text, others = [], threshold = 0.75) {
  const own = contentWords(text);
  if (own.length < 2) return others.some((other) => String(other || "").trim().toLowerCase() === String(text || "").trim().toLowerCase());
  return others.some((other) => other && contentWords(other).length >= 2 && questionOverlap(text, other) >= threshold);
}

/**
 * What kind of reply this is, before any LLM looks at it.
 * shape: empty | repeat | decline | no_experience | short | long | answer; steering: null | topic_change | question_for_interviewer
 */
export function classifyAnswer(answer) {
  const text = String(answer || "").trim();
  const all = wordList(text);
  const wordCount = all.length;
  if (!all.some((w) => !FILLER.has(w))) return { shape: "empty", wordCount, steering: null };
  if (isRepeatRequest(text)) return { shape: "repeat", wordCount, steering: null };
  if (isDecline(text)) return { shape: "decline", wordCount, steering: null };
  if (wordCount <= MAX_NO_EXPERIENCE_WORDS && NO_EXPERIENCE.test(all.join(" "))) return { shape: "no_experience", wordCount, steering: null };
  const shape = wordCount < SHORT_ANSWER_WORDS ? "short" : wordCount > LONG_ANSWER_WORDS ? "long" : "answer";
  return { shape, wordCount, steering: detectSteering(text) };
}

/** Topic words of the planned question, its keywords and ideal answer, and the job's skills. */
export function anchorTerms({ question = null, role = null } = {}) {
  return new Set(contentWords([
    question?.question || "",
    ...(question?.expectedKeywords || []),
    question?.idealAnswer || "",
    ...(role?.skills || []),
  ].join(" ")));
}

/** A gap is worth probing only if it concerns the planned question or one of the job's requirements. */
export function isAnchored(gap, anchors) {
  if (!gap) return false;
  if (QUESTION_GAPS.has(gap.type)) return true;
  return contentWords(`${gap.skill || ""} ${gap.about || ""}`).some((w) => anchors.has(w));
}

export function gapKey(gap) {
  return `${gap.type}:${String(gap.skill || "").trim().toLowerCase()}`;
}

function cleanPhrase(value, max) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

function normaliseGap(raw) {
  if (!raw || !GAP_TYPES.includes(raw.type)) return null;
  return { type: raw.type, about: cleanPhrase(raw.about, 140), skill: cleanPhrase(raw.skill, 40) };
}

function missingKeywords(answer, question) {
  const lower = String(answer || "").toLowerCase();
  return (question?.expectedKeywords || []).filter((k) => k && !lower.includes(String(k).toLowerCase()));
}

/**
 * The gaps an analysis found, most important first. Understands the structured analysis
 * (`analysis.gaps`) and the older one (`shouldFollowUp` + `reasons`), dropping the reasons that chase tangents.
 */
export function gapsFromAnalysis(analysis, { answer = "", question = null } = {}) {
  if (!analysis) return [];
  let gaps;
  if (Array.isArray(analysis.gaps)) {
    gaps = analysis.gaps.map(normaliseGap).filter(Boolean);
  } else {
    if (!analysis.shouldFollowUp) return [];
    const reasons = (analysis.reasons?.length ? analysis.reasons : [analysis.reasonForFollowUp]).filter(Boolean);
    const missing = missingKeywords(answer, question);
    gaps = [];
    for (const reason of reasons) {
      const condition = typeof reason === "string" ? reason : reason.condition;
      const type = condition in LEGACY_REASON_GAPS ? LEGACY_REASON_GAPS[condition] : "missing_depth";
      if (!type) continue;
      gaps.push({ type, about: null, skill: condition === "skill_avoided" ? missing[0] || null : null, legacy: condition });
    }
  }
  const order = (gap) => GAP_PRIORITY[gap.type];
  return gaps.map((gap, index) => ({ gap, index }))
    .sort((a, b) => order(a.gap) - order(b.gap) || a.index - b.index)
    .map(({ gap }) => gap);
}

/**
 * The next step after an answer.
 * @param {object} p
 * @param p.classification  classifyAnswer(answer)
 * @param p.analysis        the analyzer's result, or null when it was not run
 * @param p.answer / p.question (the PLANNED question) / p.role (job context: skills)
 * @param p.depth           follow-ups already asked on this question
 * @param p.budget          { followUp, redirect, reask } — what the time plan and limits still allow
 * @param p.probed          gapKey()s already probed on this question
 * @param p.redirects       redirects already made on this question
 * @returns {{ action: "follow_up"|"redirect"|"reask"|"move_on", reason: string, gap?: object, steering?: string }}
 */
export function decideNextStep({ classification, analysis = null, answer = "", question = null, role = null, depth = 0, budget = {}, probed = [], redirects = 0 }) {
  const { shape, steering: heardSteering } = classification;
  if (shape === "repeat" || shape === "empty") {
    const reason = shape === "repeat" ? "repeat_request" : "not_heard";
    return budget.reask ? { action: "reask", reason } : { action: "move_on", reason: shape };
  }
  if (shape === "decline" || shape === "no_experience") return { action: "move_on", reason: shape };

  // Steering or an answer about something else: back to the question once, never a follow-up on it
  const onTopic = analysis?.relevance === "on_topic";
  const steering = !onTopic && (heardSteering || (analysis?.steering === true ? "topic_change" : null));
  if (steering || analysis?.relevance === "off_topic") {
    const reason = steering ? `redirect_${steering}` : "redirect_off_topic";
    if (budget.redirect && redirects < MAX_REDIRECTS) return { action: "redirect", reason, steering: steering || null };
    return { action: "move_on", reason: steering ? "steering" : "off_topic" };
  }

  if (!budget.followUp) return { action: "move_on", reason: "no_budget" };
  if (depth > 0 && classification.wordCount < SHORT_AFTER_FOLLOW_UP_WORDS) return { action: "move_on", reason: "short_after_follow_up" };

  const anchors = anchorTerms({ question, role });
  const done = new Set(probed);
  const gap = gapsFromAnalysis(analysis, { answer, question }).find((g) => !done.has(gapKey(g)) && isAnchored(g, anchors));
  if (!gap) return { action: "move_on", reason: "no_gap" };
  return { action: "follow_up", reason: gap.type, gap };
}

// ───────────────────────────── what the interviewer says ─────────────────────────────

/** Bringing the candidate back to the question (spoken; the question itself is shown on screen). */
export function redirectText({ steering = null, questionText }) {
  if (steering === "question_for_interviewer") {
    return `That's a fair question, and the hiring team will be glad to answer it after the interview. For now, let's stay with this one. ${questionText}`;
  }
  if (steering === "topic_change") return `I'd like to stay with the question I asked for now. ${questionText}`;
  return `Let me bring us back to the question. ${questionText}`;
}

/** The question again: they asked for it, or nothing was heard. */
export function reaskText({ reason, questionText }) {
  return reason === "repeat_request" ? `Of course. ${questionText}` : `I didn't catch an answer there. ${questionText}`;
}

const SAFE_SKILL = /^[a-z0-9 +#./-]{1,40}$/i;

/**
 * A follow-up for a gap when the model can't write one. Each stands on its own: it is spoken to a
 * real person, right after their answer.
 */
export function fallbackFollowUp(gap) {
  const skill = gap?.skill && SAFE_SKILL.test(gap.skill) ? gap.skill.trim() : null;
  switch (gap?.type) {
    case "missing_depth":
      return skill
        ? `Could you go a level deeper on ${skill}: how exactly did you use it, and why that way?`
        : "Could you go a level deeper: what exactly would you do, step by step, and why?";
    case "missing_example":
      return "Could you give one specific example from your own work: what the situation was, what you did, and what the result was?";
    case "unverified_claim":
      return skill
        ? `What exactly was your own part in that work with ${skill}, and how did you measure the result?`
        : "What exactly was your own part in that, and how did you measure the result?";
    case "inaccuracy":
      return skill
        ? `Could you explain more precisely how ${skill} behaves in that situation, step by step?`
        : "Could you explain that point more precisely, step by step?";
    default:
      return null;
  }
}
