// What a candidate's words mean for the interview itself: "end the interview" and "I'd rather not
// answer". Plain rules, no LLM: they run on every answer and must be predictable, and a wrong guess
// has a cost either way (ending an interview by mistake, or asking someone who refused to elaborate).
// Relative imports only — runs in the interview engine.

const MAX_END_REQUEST_WORDS = 40;   // a long answer that mentions "end the interview" is not a request
const MAX_SHORT_REQUEST_WORDS = 14; // "please stop", "can we end this"
const MAX_DECLINE_WORDS = 14;

const words = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9'\s]/g, " ").replace(/\s+/g, " ").trim();
const count = (text) => (text ? text.split(" ").length : 0);

// "end the interview", "kindly end my interview right now", "trigger the ending of the interview"
const END_THE_INTERVIEW = /\b(end|ending|stop|stopping|finish|finishing|terminate|terminating|conclude|cancel|close|closing|wrap up)\b(?:\s+\w+){0,4}?\s+(?:the\s+|this\s+|my\s+|our\s+)?interview\b/;
const DONE_WITH_INTERVIEW = /\b(done|finished|through)\s+with\s+(?:this|the|my)\s+interview\b/;
// "I don't want to continue (with this interview)", but not "I don't want to continue with Angular"
const DONT_CONTINUE = /\b(?:i\s+)?(?:don'?t|do not)\s+want\s+to\s+(?:continue|go on|proceed)\b((?:\s+\w+){0,4})\s*$/;
// "I quit", "I quit this interview", but not "I quit my last job because ..."
const QUIT = /\bi\s+quit\b((?:\s+\w+){0,3})\s*$/;
// Short requests with no object: "please end it", "let's stop here", "I want to stop"
const SHORT_REQUEST = /\b(?:please|kindly|let'?s|can we|could we|can you|could you|i want to|i wanna|i would like to|i'd like to|i need to|just)\s+(end|stop|finish|quit|leave|wrap up)\b((?:\s+\w+){0,3})\s*$/;
const REQUEST_FILLER = new Set(["this", "it", "here", "now", "right", "please", "the", "interview", "my", "call", "kindly", "thanks", "thank", "you", "today", "so", "immediately", "up", "session", "conversation"]);

const onlyFiller = (tail) => String(tail || "").trim().split(" ").filter(Boolean).every((w) => REQUEST_FILLER.has(w) || w === "with");

/** True when the candidate asks to end the interview. */
export function detectEndRequest(text) {
  const t = words(text);
  const n = count(t);
  if (!n || n > MAX_END_REQUEST_WORDS) return false;
  if (END_THE_INTERVIEW.test(t) || DONE_WITH_INTERVIEW.test(t)) return true;
  for (const pattern of [DONT_CONTINUE, QUIT]) {
    const match = pattern.exec(t);
    if (match && onlyFiller(match[1])) return true;
  }
  if (n <= MAX_SHORT_REQUEST_WORDS) {
    const match = SHORT_REQUEST.exec(t);
    if (match) return onlyFiller(match[2]);
  }
  return false;
}

// A refusal, whatever else is said: "I don't want to answer that", "skip this", "next question"
const REFUSAL_PATTERNS = [
  /\b(?:don'?t|do not|didn'?t|did not)\s+(?:want|wish|care)\s+to\s+(?:answer|discuss|talk|respond|say|do)\b/,
  /\b(?:can'?t|cannot|won'?t|will not|unable to)\s+(?:answer|discuss|say|respond|help|do that|give)\b/,
  /\b(?:no|nope)\b[, ]*(?:i\s+)?(?:can'?t|cannot|won'?t)\b/,
  /^(?:pass|skip)\b/,
  /\b(?:skip|pass on)\s+(?:this|that|it|the question)\b/,
  /\bnext question\b/,
];
// Not knowing: only a decline when hardly anything else is said. "I don't know the exact figure, but we
// served about two million requests a day" is an answer; "No, I have used Docker for three years" too.
const UNSURE_PATTERNS = [
  /\b(?:i\s+)?(?:don'?t|do not)\s+(?:really\s+)?know\b/,
  /\bno idea\b/,
  /\bnot (?:really\s+)?(?:sure|comfortable)\b/,
  /\b(?:no|nope)\b[, ]*(?:i\s+)?(?:don'?t|do not)\b/,
  /^(?:no|nope|nothing)\b/,
];
const UNSURE_FILLER = new Set([
  "i", "i'm", "im", "am", "sorry", "really", "actually", "honestly", "to", "be", "the", "that", "this", "it", "about", "with", "on",
  "a", "an", "so", "well", "um", "uh", "hmm", "maybe", "exactly", "know", "don't", "dont", "do", "not", "no", "nope", "idea",
  "sure", "comfortable", "nothing", "have", "never", "used", "worked", "done", "tried", "any", "of", "in", "that's", "thats", "yet",
  "question", "one", "answer", "can't", "cant", "say", "unfortunately", "much", "there", "is", "what", "or", "and", "but", "ok", "okay",
]);
const MAX_UNSURE_CONTENT_WORDS = 1; // "I don't know, maybe Docker." still counts as not knowing

/**
 * True when a short answer is a refusal or "I don't know". Asking such a candidate to elaborate
 * only repeats the question; the interview moves on instead. A short answer that starts with "No" or
 * admits a gap but then says something real is an answer, not a decline.
 */
export function isDecline(text) {
  const t = words(text);
  const n = count(t);
  if (!n || n > MAX_DECLINE_WORDS) return false;
  if (REFUSAL_PATTERNS.some((pattern) => pattern.test(t))) return true;
  if (!UNSURE_PATTERNS.some((pattern) => pattern.test(t))) return false;
  const content = t.split(" ").filter((w) => !UNSURE_FILLER.has(w));
  return content.length <= MAX_UNSURE_CONTENT_WORDS;
}

// "Can you repeat the question?", "Sorry, I didn't catch that", "What do you mean?"
const MAX_REPEAT_WORDS = 16;
const REPEAT_PATTERNS = [
  /\b(?:can|could|would|will)\s+you\s+(?:please\s+)?(?:repeat|rephrase|reword)\b/,
  /\b(?:repeat|rephrase|reword)\s+(?:the|that|this|your)\s+question\b/,
  /^(?:please\s+)?(?:repeat|rephrase)(?:\s+(?:that|it|please|again))*$/,
  /\bone more time\b/,
  /\b(?:say|ask)\s+(?:that|it|the question|this)\s+again\b/,
  /\bcome again\b/,
  /^(?:pardon|sorry|what|huh)\s*(?:me)?$/,
  /\bi\s+(?:didn'?t|did not|couldn'?t|could not)\s+(?:hear|catch|get|understand)\s+(?:the|that|this|your|it|you|what)\b/,
  /\bwhat\s+(?:was|is)\s+the\s+question\b/,
  /\bwhat\s+do\s+you\s+mean\b/,
  /\bcan\s+you\s+explain\s+the\s+question\b/,
];

/** True when the candidate asks to hear the question again instead of answering it. */
export function isRepeatRequest(text) {
  const t = words(text);
  const n = count(t);
  if (!n || n > MAX_REPEAT_WORDS) return false;
  return REPEAT_PATTERNS.some((pattern) => pattern.test(t));
}

// The candidate tries to take the interview somewhere else: another topic, or questions for the interviewer
const MAX_STEERING_WORDS = 45;
const TOPIC_CHANGE = [
  /\b(?:can|could|shall|may)\s+(?:we|i)\s+(?:talk|speak|discuss|move on to|switch to|focus on|go back to|come back to)\b/,
  /\b(?:i'?d|i would)\s+(?:rather|prefer to)\s+(?:talk|discuss|focus|answer|tell you|speak)\b/,
  /\b(?:let'?s|lets)\s+(?:talk|discuss|focus)\s+(?:about|on)\s+something\s+else\b/,
  /\b(?:something|anything)\s+else\s+(?:instead|please)\b/,
  /\binstead\b.*\b(?:talk|discuss|tell you|ask me)\b/,
  /\b(?:talk|discuss|tell you)\b.*\binstead\b/,
  /\b(?:ask me|you should ask me|why don'?t you ask me)\s+(?:about|something)\b/,
];
const QUESTION_FOR_INTERVIEWER = [
  /\b(?:what(?:'s| is)|how much is|can you tell me)\s+(?:the|your)\s+(?:salary|pay|package|compensation|budget)\b/,
  /\bhow\s+much\s+(?:does|will)\s+(?:this|the)\s+(?:role|job|position)\s+pay\b/,
  /\b(?:is|will)\s+(?:this|the)\s+(?:role|job|position)\s+(?:be\s+)?(?:remote|hybrid|on ?site|onsite|full time|part time)\b/,
  /\bwhen\s+will\s+i\s+(?:hear|know|get)\b/,
  /\bare\s+you\s+(?:an?\s+)?(?:ai|bot|robot|human|real person)\b/,
  /\bwhat\s+(?:are|is)\s+the\s+(?:next steps?|working hours|benefits|team size)\b/,
];

/**
 * The candidate tries to steer the interview: "can we talk about my startup instead", "what's the salary?".
 * Returns "topic_change", "question_for_interviewer" or null. A long answer is never treated as steering.
 */
export function detectSteering(text) {
  const t = words(text);
  const n = count(t);
  if (!n || n > MAX_STEERING_WORDS) return null;
  if (QUESTION_FOR_INTERVIEWER.some((pattern) => pattern.test(t))) return "question_for_interviewer";
  if (TOPIC_CHANGE.some((pattern) => pattern.test(t))) return "topic_change";
  return null;
}
