// Judges an answer for the follow-up policy (libs/interview/follow-up-policy.js; docs/ai-hiring/09, "Follow-up policy").
// One JSON call judges the answer against the PLANNED question and the job's requirements: relevance
// (on topic / partial / off topic), steering, and the specific gaps still worth probing. When the call
// fails, the gaps come from heuristics (too short, expected keywords missing, no concrete example) and
// relevance is left unknown: only the model may call an answer off topic.
// The seven older conditions (reasons, shouldFollowUp) are still computed for the demo script and logs;
// the policy no longer follows the three that chased tangents (new topic, deep experience, natural cues).
// Relative imports only — runs in the interview engine.
import { chatJSON, getFastModel } from "../ai/llm";
import { ANALYZER_SYSTEM, buildAnalyzerUser } from "../ai/prompts/interview";

export const REASON_MESSAGES = {
  answer_incomplete: (a) => `Answer is too short (${a.wordCount} words) or lacks detail. Completeness score: ${Math.round(a.completenessScore)}%`,
  new_topic_opened: () => "Answer opens an interesting new topic worth exploring",
  skill_avoided: () => "Expected keywords/skills not adequately covered in answer",
  contradiction: () => "Answer contains contradictions or questionable statements",
  deep_experience: () => "Answer shows deep experience worth exploring further",
  natural_cues: () => "Candidate signaled willingness to provide more details",
  multi_step_required: () => "Question type requires multiple probing steps (e.g., behavioral/STAR method)",
};

export function countWords(text) {
  return String(text || "").split(/\s+/).filter((w) => w.length > 0).length;
}

// Condition 1a: structure-aware completeness
export function checkAnswerCompleteness(answer, wordCount, question) {
  if (wordCount < 15) return false;
  const hasWhy = /\b(why|because|reason|since|as)\b/i.test(answer);
  const hasHow = /\b(how|method|process|steps|approach|way)\b/i.test(answer);
  const questionText = question?.question || "";
  if (/\bhow\b/i.test(questionText) && !hasHow && wordCount < 25) return false;
  if (/\bwhy\b/i.test(questionText) && !hasWhy && wordCount < 20) return false;
  return wordCount >= 20;
}

// Condition 1b: 0-100, length plus structure bonuses
export function calculateCompletenessScore(answer) {
  const wordCount = countWords(answer);
  let score = Math.min(100, (wordCount / 30) * 100);
  if (/\b(because|since|as|due to|reason|explain)\b/i.test(answer)) score += 10;
  if (/\b(example|instance|case|like|such as)\b/i.test(answer)) score += 10;
  if (/\b(details|specific|precisely|exactly)\b/i.test(answer)) score += 10;
  return Math.min(100, score);
}

// Condition 2 fallback
export function fallbackNewTopic(answer, question) {
  const questionText = (question?.question || "").toLowerCase();
  const lower = answer.toLowerCase();
  const techTerms = ["framework", "library", "tool", "technology", "system", "architecture", "pattern", "methodology"];
  return techTerms.some((term) => lower.includes(term) && !questionText.includes(term));
}

// Condition 3: at least half of the expected keywords mentioned
export function checkSkillCoverage(answer, question) {
  const keywords = question?.expectedKeywords || [];
  if (keywords.length === 0) return true;
  const lower = answer.toLowerCase();
  const mentioned = keywords.filter((k) => lower.includes(String(k).toLowerCase()));
  return mentioned.length >= Math.ceil(keywords.length * 0.5);
}

// Condition 5 fallback
export function fallbackDeepExperience(answer) {
  const indicators = [
    "architect", "optimization", "scalability", "distributed", "microservices",
    "algorithm", "complexity", "design pattern", "best practice", "performance",
    "integration", "implementation", "architecture", "infrastructure", "deployment",
  ];
  const lower = answer.toLowerCase();
  return indicators.filter((term) => lower.includes(term)).length >= 2;
}

// Condition 6
const NATURAL_CUES = [
  /and that'?s how/i, /let me know if you want/i, /i can explain more/i, /if you need more details/i,
  /i can tell you more/i, /want me to go into/i, /should i continue/i, /more about that/i,
];
export function checkNaturalCues(answer) {
  return NATURAL_CUES.some((pattern) => pattern.test(answer));
}

// Condition 7
const MULTI_STEP = [/tell me about a time/i, /describe a situation/i, /give an example/i, /walk me through/i, /explain how you/i];
export function checkMultiStepRequired(question) {
  if ((question?.category || "").toLowerCase() === "behavioral") return true;
  return MULTI_STEP.some((pattern) => pattern.test(question?.question || ""));
}

const RELEVANCE = new Set(["on_topic", "partial", "off_topic"]);
const GAP_TYPES = new Set(["missing_depth", "missing_example", "unverified_claim", "inaccuracy"]);
const MAX_GAPS = 2;
// A concrete situation from their own work: "at my last job", "we had", "I built", "for example"
const EXAMPLE_CUES = /\b(?:when i|at my|in my (?:last|previous|current|first)|we had|i had to|i was (?:working|responsible|asked)|i (?:built|led|wrote|designed|migrated|fixed|set up|implemented|created|handled)|for example|for instance|one time|last year|recently)\b/i;

function normaliseGaps(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const gaps = [];
  for (const item of raw) {
    if (!item || !GAP_TYPES.has(item.type)) continue;
    const skill = typeof item.skill === "string" && item.skill.trim() ? item.skill.trim().slice(0, 40) : null;
    const key = `${item.type}:${(skill || "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    gaps.push({ type: item.type, about: typeof item.about === "string" ? item.about.trim().slice(0, 140) || null : null, skill });
    if (gaps.length >= MAX_GAPS) break;
  }
  return gaps;
}

/** Gaps from heuristics alone (the model is unavailable), most important first. */
export function heuristicGaps(answer, question, analysis) {
  const gaps = [];
  if (!analysis.isComplete || analysis.completenessScore < 60) gaps.push({ type: "missing_depth", about: null, skill: null });
  if (!analysis.mentionsSkills) {
    const lower = String(answer || "").toLowerCase();
    const missing = (question?.expectedKeywords || []).find((k) => k && !lower.includes(String(k).toLowerCase()));
    if (missing) gaps.push({ type: "missing_depth", about: null, skill: String(missing).slice(0, 40) });
  }
  if (analysis.requiresMultiStep && !EXAMPLE_CUES.test(answer || "")) gaps.push({ type: "missing_example", about: null, skill: null });
  return gaps.slice(0, MAX_GAPS);
}

async function llmChecks({ answer, question, context }, llm) {
  try {
    const result = await llm({
      system: ANALYZER_SYSTEM,
      user: buildAnalyzerUser({
        question,
        answer,
        candidateSkills: context.candidateSkills,
        roleSkills: context.roleSkills,
        roleTitle: context.roleTitle,
        currentPrompt: context.currentPrompt,
        probed: context.probed,
      }),
      model: getFastModel(),
      temperature: 0.2,
      maxTokens: 800,
      reasoningEffort: "low", // this runs between the answer and the next question: keep it quick
    });
    return {
      opensNewTopic: result?.opensNewTopic === true,
      hasContradictions: result?.hasContradictions === true,
      showsDeepExperience: result?.showsDeepExperience === true,
      relevance: RELEVANCE.has(result?.relevance) ? result.relevance : null,
      steering: result?.steering === true,
      llmGaps: normaliseGaps(result?.gaps),
      llmUsed: true,
    };
  } catch {
    return {
      opensNewTopic: fallbackNewTopic(answer, question),
      hasContradictions: false, // conservative, as in the original
      showsDeepExperience: fallbackDeepExperience(answer),
      relevance: null,
      steering: false,
      llmGaps: null,
      llmUsed: false,
    };
  }
}

/**
 * Analyse an answer against the planned question.
 * context: { candidateSkills?, roleSkills?, roleTitle?, currentPrompt? (the follow-up being answered), probed? (gaps already probed) }
 * Returns { relevance, steering, gaps, ...the older per-condition flags, reasons, reasonForFollowUp, shouldFollowUp }.
 */
export async function analyzeAnswer(answer, question, context = {}, { llm = chatJSON } = {}) {
  const wordCount = countWords(answer);
  const { llmGaps, ...checks } = await llmChecks({ answer, question, context }, llm);
  const analysis = {
    wordCount,
    isComplete: checkAnswerCompleteness(answer, wordCount, question),
    completenessScore: calculateCompletenessScore(answer),
    mentionsSkills: checkSkillCoverage(answer, question),
    hasNaturalCues: checkNaturalCues(answer),
    requiresMultiStep: checkMultiStepRequired(question),
    ...checks,
  };

  const flagged = [
    ["answer_incomplete", !analysis.isComplete || analysis.completenessScore < 60],
    ["new_topic_opened", analysis.opensNewTopic],
    ["skill_avoided", !analysis.mentionsSkills],
    ["contradiction", analysis.hasContradictions],
    ["deep_experience", analysis.showsDeepExperience],
    ["natural_cues", analysis.hasNaturalCues],
    ["multi_step_required", analysis.requiresMultiStep],
  ];
  analysis.reasons = flagged
    .filter(([, fired]) => fired)
    .map(([condition]) => ({ condition, message: REASON_MESSAGES[condition](analysis) }));
  analysis.reasonForFollowUp = analysis.reasons[0] || null;
  analysis.shouldFollowUp = analysis.reasons.length > 0;
  // What the policy probes: the model's gaps, or the heuristics' when it gave none we can read
  analysis.gaps = llmGaps ?? heuristicGaps(answer, question, analysis);
  analysis.gapSource = llmGaps ? "llm" : "heuristic";
  return analysis;
}
