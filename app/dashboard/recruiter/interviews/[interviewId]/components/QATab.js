"use client";

import { MessageSquare } from "lucide-react";
import ScoreBadge from "../../../components/ScoreBadge";
import { SURFACE } from "@/components/ui/dashboard";

const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold";
const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-base-content/70";
const INSET = "rounded-xl border border-base-300 bg-base-200/40 p-3 [[data-theme=reachly-dark]_&]:bg-base-300/20";

const CATEGORY_BADGE = { technical: "bg-primary/10 text-primary", role: "bg-secondary/10 text-secondary", behavioral: "bg-info/10 text-info" };
const DIFFICULTY_BADGE = { easy: "bg-success/10 text-success", medium: "bg-warning/10 text-warning", hard: "bg-error/10 text-error" };
const NEUTRAL = "bg-base-200 text-base-content/80 [[data-theme=reachly-dark]_&]:bg-base-300/40";

function barColor(score) {
  if (score >= 75) return "progress-success";
  if (score >= 50) return "progress-warning";
  return "progress-error";
}

function Keywords({ covered, missed }) {
  if (!covered?.length && !missed?.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {(covered || []).map((k) => <span key={`c-${k}`} className={`${PILL} bg-success/10 text-success`}>{k}</span>)}
      {(missed || []).map((k) => <span key={`m-${k}`} className={`${PILL} bg-error/10 text-error`}>{k}</span>)}
    </div>
  );
}

function Answer({ response, label }) {
  return (
    <div className={`${INSET} space-y-2`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={LABEL}>{label}</span>
        {response.score != null && <ScoreBadge label="Score" score={response.score} size="badge-sm" />}
      </div>
      <p className="text-sm leading-relaxed text-base-content/80 whitespace-pre-wrap">{response.answer || <span className="text-base-content/60">No answer</span>}</p>
      {response.score != null ? (
        <progress className={`progress h-1.5 w-full ${barColor(response.score)}`} value={response.score} max="100" aria-label="Answer score" />
      ) : (
        <p className="text-xs text-base-content/60">Not scored yet</p>
      )}
      {response.scoreReasoning && <p className="text-xs text-base-content/70">{response.scoreReasoning}</p>}
      <Keywords covered={response.keywordsCovered} missed={response.keywordsMissed} />
    </div>
  );
}

export default function QATab({ detail }) {
  const { questions, responses } = detail;
  const byQuestion = new Map();
  for (const r of responses) {
    const list = byQuestion.get(r.questionId) || [];
    list.push(r);
    byQuestion.set(r.questionId, list);
  }
  const known = new Set(questions.map((q) => q.id));
  const strays = responses.filter((r) => !known.has(r.questionId));

  if (!questions.length && !responses.length) {
    return (
      <div className={`${SURFACE} px-6 py-12 text-center`}>
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
          <MessageSquare size={20} />
        </span>
        <p className="font-bold">No questions asked yet</p>
        <p className="text-sm text-base-content/70 mt-1">Answers appear here as the candidate responds.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {questions.map((q, index) => {
        const list = (byQuestion.get(q.id) || []).slice().sort((a, b) => new Date(a.answeredAt) - new Date(b.answeredAt));
        const base = list.find((r) => !r.isFollowUp);
        const followUps = list.filter((r) => r.isFollowUp);
        return (
          <div key={q.id} className={`${SURFACE} p-5 space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-xs font-bold text-primary">Q{index + 1}</span>
                <p className="pt-1 text-sm font-semibold leading-relaxed">{q.question}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {q.category && <span className={`${PILL} capitalize ${CATEGORY_BADGE[q.category] || NEUTRAL}`}>{q.category}</span>}
                {q.difficulty && <span className={`${PILL} capitalize ${DIFFICULTY_BADGE[q.difficulty] || NEUTRAL}`}>{q.difficulty}</span>}
                {q.candidateId && <span className={`${PILL} ${NEUTRAL}`}>personalised</span>}
              </div>
            </div>
            {base ? <Answer response={base} label="Answer" /> : <p className="text-sm text-base-content/60">Not answered.</p>}
            {followUps.length > 0 && (
              <div className="border-l-2 border-primary/20 pl-4 space-y-3">
                {followUps.map((r, i) => (
                  <div key={r.id} className="space-y-1.5">
                    <p className="text-xs font-semibold text-base-content/70">Follow-up {i + 1}: {r.questionText}</p>
                    <Answer response={r} label="Answer" />
                  </div>
                ))}
              </div>
            )}
            {q.idealAnswer && (
              <details className="text-xs text-base-content/70">
                <summary className="cursor-pointer font-semibold text-primary">Ideal answer</summary>
                <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{q.idealAnswer}</p>
              </details>
            )}
          </div>
        );
      })}
      {strays.length > 0 && (
        <div className={`${SURFACE} p-5 space-y-3`}>
          <p className="text-sm font-bold">Other answers</p>
          {strays.map((r) => (
            <div key={r.id} className="space-y-1.5">
              <p className="text-xs font-semibold text-base-content/70">{r.questionText}</p>
              <Answer response={r} label="Answer" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
