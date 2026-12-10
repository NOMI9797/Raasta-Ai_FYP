"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle2, Loader2, MessageCircleQuestion, Send } from "lucide-react";
import { categoryLabel } from "@/libs/sales/knowledge/categories";
import { CONTROL, CONTROL_ON, IconChip, TABLE_PANEL } from "@/components/ui/dashboard";

const EXAMPLES = ["How much does a mobile app cost?", "Can you sign an NDA?", "How fast can a developer start?", "Do you build with Flutter?"];

/** Try the knowledge base: the answer the agent would give, and the passages it came from. */
export default function AskKnowledge({ disabled }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const ask = async (q = question) => {
    if (!q.trim()) return;
    setQuestion(q);
    setBusy(true);
    try {
      const res = await fetch("/api/sales/knowledge/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not answer");
      setResult(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={TABLE_PANEL} aria-label="Ask the knowledge base">
      <header className="flex items-start gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3.5 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <IconChip icon={MessageCircleQuestion} size="sm" />
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight">Ask the knowledge base</h2>
          <p className="mt-0.5 text-xs text-base-content/60">Ask what a client might ask, and see what the agent would answer.</p>
        </div>
      </header>

      <div className="space-y-4 p-5">
        <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex gap-2">
          <input
            aria-label="Question"
            className="h-9 min-w-0 flex-1 rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 disabled:opacity-60 [[data-theme=reachly-dark]_&]:bg-base-200"
            placeholder="e.g. What do you charge for a website?"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={disabled}
          />
          <button type="submit" aria-label="Ask" className={`${CONTROL} ${CONTROL_ON} w-9 justify-center px-0 disabled:opacity-50`} disabled={busy || disabled || !question.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </form>
        {!result && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/45">Try one</p>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLES.map((q) => (
                <button key={q} type="button" className="rounded-full border border-base-300 bg-base-100 px-2.5 py-1 text-xs font-medium text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary disabled:opacity-50 [[data-theme=reachly-dark]_&]:bg-base-200" disabled={busy || disabled} onClick={() => ask(q)}>{q}</button>
              ))}
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-4">
            <div className={`rounded-xl border p-4 text-sm ${result.covered ? "border-success/25 bg-success/[0.06]" : "border-warning/25 bg-warning/[0.06]"}`}>
              <p className={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold ${result.covered ? "text-success" : "text-warning"}`}>
                {result.covered ? <><CheckCircle2 className="h-3.5 w-3.5" /> Answered from the knowledge base</> : <><AlertTriangle className="h-3.5 w-3.5" /> Not covered: the agent would ask you before replying</>}
              </p>
              <p className="whitespace-pre-line leading-relaxed text-base-content/85">{result.answer}</p>
            </div>
            {result.passages?.length > 0 && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-base-content/45">Passages found</p>
                {result.passages.map((p, i) => {
                  const used = result.sources.includes(i + 1);
                  return (
                    <details key={p.id} className={`group rounded-lg border text-xs ${used ? "border-primary/30 bg-primary/[0.04]" : "border-base-300"}`}>
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2">
                        <span className="font-mono text-base-content/50">[{i + 1}]</span>
                        <span className="flex-1 truncate font-medium">{p.title}</span>
                        <span className="rounded-full bg-base-200 px-1.5 py-px text-[10px] font-semibold text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300">{categoryLabel(p.category)}</span>
                        <span className="tabular-nums text-base-content/50" title="How close in meaning (0-1)">{p.similarity.toFixed(2)}</span>
                        {used && <span className="rounded-full bg-primary px-1.5 py-px text-[10px] font-semibold text-primary-content">used</span>}
                      </summary>
                      <p className="whitespace-pre-line border-t border-base-300 px-3 py-2 leading-relaxed text-base-content/80">{p.content}</p>
                    </details>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
