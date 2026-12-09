"use client";

// The questions the Raasta AI Interviewer asks for one job: generate them with AI, edit, reorder,
// switch off. Shown in the job workspace's Interviews step.

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useDialog } from "@/components/ui/DialogProvider";
import { Loader2, Sparkles, Plus, GripVertical, Pencil, Trash2, ChevronDown, AlertTriangle, RefreshCw, MessageCircleQuestion, EyeOff } from "lucide-react";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { getHiringConfig } from "@/libs/hiring/config";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, SELECT } from "@/components/ui/dashboard";

// Soft pills: a tint and its colour (the dashboard look)
const PILL = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold";
const CATEGORY_BADGE = { technical: "bg-primary/10 text-primary", role: "bg-secondary/10 text-secondary", behavioral: "bg-info/10 text-info" };
const DIFFICULTY_BADGE = { easy: "bg-success/10 text-success", medium: "bg-warning/15 text-warning", hard: "bg-error/10 text-error" };
const NEUTRAL_PILL = "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40";
const PANEL = "rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200";
const ICON_BTN = "inline-flex h-8 w-8 items-center justify-center rounded-lg text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content";
const FIELD =
  "w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/50 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200";
const FIELD_LABEL = "mb-1.5 block text-xs font-semibold text-base-content/80";
const EMPTY_FORM = { question: "", category: "technical", difficulty: "medium", idealAnswer: "", expectedKeywords: "", scoreWeight: 1 };

function QuestionCard({ question, index, onEdit, onToggle, onDelete, sortable = true }) {
  const [open, setOpen] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: question.id,
    disabled: !sortable,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const missingAnswer = question.isActive && !question.idealAnswer?.trim();

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-colors hover:border-primary/30 [[data-theme=reachly-dark]_&]:bg-base-200 ${
        isDragging ? "relative z-10 shadow-lg" : ""
      } ${question.isActive ? "" : "opacity-60"}`}
    >
      <div className="flex items-start gap-2 p-4">
        {sortable ? (
          <button
            className="-ml-1 mt-0.5 inline-flex h-7 w-6 cursor-grab items-center justify-center rounded-md text-base-content/50 hover:bg-base-200 hover:text-base-content active:cursor-grabbing"
            aria-label="Drag to reorder"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
        ) : (
          <span className="w-6" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            {index != null && (
              <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                {index + 1}
              </span>
            )}
            <p className="flex-1 text-sm font-semibold leading-relaxed">{question.question}</p>
          </div>
          <div className="ml-7 mt-2.5 flex flex-wrap items-center gap-1.5">
            <span className={`${PILL} capitalize ${CATEGORY_BADGE[question.category] || NEUTRAL_PILL}`}>{question.category}</span>
            <span className={`${PILL} capitalize ${DIFFICULTY_BADGE[question.difficulty] || NEUTRAL_PILL}`}>{question.difficulty}</span>
            <span className={`${PILL} ${NEUTRAL_PILL}`}>weight {question.scoreWeight}</span>
            <span className={`${PILL} ${NEUTRAL_PILL}`}>{question.source === "manual" ? "manual" : "AI"}</span>
            {missingAnswer && (
              <span className={`${PILL} bg-warning/15 text-warning`}>
                <AlertTriangle className="h-3 w-3" />
                no ideal answer
              </span>
            )}
            <button
              className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              Ideal answer <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <input
            type="checkbox"
            className="toggle toggle-sm toggle-primary mr-1"
            checked={question.isActive}
            onChange={() => onToggle(question)}
            title={question.isActive ? "Active — used in interviews" : "Inactive — not used"}
          />
          <button className={ICON_BTN} onClick={() => onEdit(question)} title="Edit" aria-label="Edit question">
            <Pencil className="h-4 w-4" />
          </button>
          <button className={`${ICON_BTN} hover:bg-error/10 hover:text-error`} onClick={() => onDelete(question)} title="Delete" aria-label="Delete question">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {open && (
        <div className="mx-4 mb-4 ml-11 space-y-2.5 rounded-xl border border-base-300 bg-base-200/40 p-4 [[data-theme=reachly-dark]_&]:bg-base-300/20">
          <p className="whitespace-pre-wrap text-sm text-base-content/80">
            {question.idealAnswer || <span className="text-base-content/60">No ideal answer yet.</span>}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(question.expectedKeywords || []).map((k) => (
              <span key={k} className={`${PILL} bg-base-100 text-base-content/80 ring-1 ring-base-300 [[data-theme=reachly-dark]_&]:bg-base-200`}>
                {k}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionModal({ initial, onClose, onSave, saving }) {
  const [form, setForm] = useState(initial);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  return (
    <div className="modal modal-open">
      <div className="modal-box max-w-2xl rounded-2xl p-6 [[data-theme=reachly-dark]_&]:bg-base-200">
        <h3 className="mb-5 text-lg font-bold tracking-tight">{initial.id ? "Edit question" : "Add question"}</h3>
        <div className="space-y-4">
          <label className="block">
            <span className={FIELD_LABEL}>Question</span>
            <textarea className={`${FIELD} py-2`} rows={2} value={form.question} onChange={set("question")} />
          </label>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className={FIELD_LABEL}>Category</span>
              <select className={`${SELECT} w-full`} value={form.category} onChange={set("category")}>
                <option value="technical">Technical</option>
                <option value="role">Role</option>
                <option value="behavioral">Behavioral</option>
              </select>
            </label>
            <label className="block">
              <span className={FIELD_LABEL}>Difficulty</span>
              <select className={`${SELECT} w-full`} value={form.difficulty} onChange={set("difficulty")}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </label>
            <label className="block">
              <span className={FIELD_LABEL}>Score weight (1–5)</span>
              <input type="number" min={1} max={5} className={`${FIELD} h-9`} value={form.scoreWeight} onChange={set("scoreWeight")} />
            </label>
          </div>
          <label className="block">
            <span className={FIELD_LABEL}>Ideal answer (used to score answers)</span>
            <textarea className={`${FIELD} py-2`} rows={4} value={form.idealAnswer} onChange={set("idealAnswer")} />
          </label>
          <label className="block">
            <span className={FIELD_LABEL}>Expected keywords (comma separated)</span>
            <input className={`${FIELD} h-9`} value={form.expectedKeywords} onChange={set("expectedKeywords")} />
          </label>
        </div>
        <div className="modal-action">
          <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} onClick={() => onSave(form)} disabled={saving || !form.question.trim()}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save
          </button>
        </div>
      </div>
      <div className="modal-backdrop" onClick={onClose} />
    </div>
  );
}

export default function InterviewQuestionsEditor({ jobId }) {
  const { confirm } = useDialog();
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(null); // "append" | "replace" | null
  const [count, setCount] = useState(8);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/interview-questions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQuestions(data.questions || []);
      return data;
    } catch (err) {
      toast.error(err.message || "Failed to load questions");
      return null;
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load().then((data) => {
      if (data?.job) setCount(getHiringConfig(data.job).questionCount);
    });
  }, [load]);

  const active = questions.filter((q) => q.isActive);
  const inactive = questions.filter((q) => !q.isActive);
  const missingAnswers = active.filter((q) => !q.idealAnswer?.trim()).length;

  const generate = async (mode) => {
    if (mode === "replace") {
      const ok = await confirm({
        title: "Replace all AI questions?",
        message: "The AI questions are regenerated from scratch. Questions you wrote yourself are kept.",
        confirmText: "Replace",
        tone: "warning",
      });
      if (!ok) return;
    }
    setGenerating(mode);
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/interview-questions/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, count: Number(count) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Generated ${data.created} question(s)`);
      await load();
    } catch (err) {
      toast.error(err.message || "Generation failed");
    } finally {
      setGenerating(null);
    }
  };

  const patch = async (question, changes) => {
    const res = await fetch(`/api/hiring/interview-questions/${question.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.details?.join(", ") || data.error);
    return data.question;
  };

  const toggle = async (question) => {
    try {
      const updated = await patch(question, { isActive: !question.isActive });
      setQuestions((qs) => qs.map((q) => (q.id === updated.id ? updated : q)));
    } catch (err) {
      toast.error(err.message || "Failed to update");
    }
  };

  const remove = async (question) => {
    const ok = await confirm({
      title: "Delete this question?",
      message: "Candidates won't be asked it in future interviews.",
      confirmText: "Delete",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/hiring/interview-questions/${question.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(data.deleted === "soft" ? "Used in an interview, so it was deactivated instead" : "Question deleted");
      await load();
    } catch (err) {
      toast.error(err.message || "Failed to delete");
    }
  };

  const save = async (form) => {
    setSaving(true);
    const payload = {
      question: form.question,
      category: form.category,
      difficulty: form.difficulty,
      idealAnswer: form.idealAnswer,
      expectedKeywords: form.expectedKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
      scoreWeight: Number(form.scoreWeight),
    };
    try {
      if (form.id) {
        const updated = await patch(form, payload);
        setQuestions((qs) => qs.map((q) => (q.id === updated.id ? updated : q)));
        toast.success("Question updated");
      } else {
        const res = await fetch(`/api/hiring/jobs/${jobId}/interview-questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.details?.join(", ") || data.error);
        setQuestions((qs) => [...qs, data.question]);
        toast.success("Question added");
      }
      setModal(null);
    } catch (err) {
      toast.error(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const onDragEnd = async ({ active: dragged, over }) => {
    if (!over || dragged.id === over.id) return;
    const previous = questions;
    const oldIndex = active.findIndex((q) => q.id === dragged.id);
    const newIndex = active.findIndex((q) => q.id === over.id);
    const reordered = arrayMove(active, oldIndex, newIndex);
    setQuestions([...reordered, ...inactive]);
    try {
      const res = await fetch(`/api/hiring/jobs/${jobId}/interview-questions/reorder`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...reordered, ...inactive].map((q) => q.id) }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
    } catch (err) {
      setQuestions(previous);
      toast.error(err.message || "Failed to reorder");
    }
  };

  const openEdit = (q) => setModal({ ...q, expectedKeywords: (q.expectedKeywords || []).join(", ") });

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <IconChip icon={MessageCircleQuestion} />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold tracking-tight">Interview questions</h2>
            <p className="mt-0.5 text-sm text-base-content/70">
              {active.length} active question{active.length !== 1 ? "s" : ""}. The Raasta AI Interviewer asks them in this order.
            </p>
          </div>
        </div>

        <div className={`flex flex-wrap items-end gap-3 p-4 ${PANEL}`}>
          <label className="block w-24">
            <span className={FIELD_LABEL}>How many</span>
            <input type="number" min={1} max={15} className={`${FIELD} h-9 tabular-nums`} value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          <button className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} onClick={() => generate("append")} disabled={generating !== null}>
            {generating === "append" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Generate with AI
          </button>
          <button
            className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`}
            onClick={() => generate("replace")}
            disabled={generating !== null || active.length === 0}
            title="Replace AI questions; manual questions are kept"
          >
            {generating === "replace" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Regenerate
          </button>
          <button className={`${CONTROL} ${CONTROL_OFF} ml-auto`} onClick={() => setModal({ ...EMPTY_FORM })}>
            <Plus className="h-4 w-4" /> Add question
          </button>
        </div>

        {missingAnswers > 0 && (
          <div role="alert" className="flex items-center gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-2.5 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>
              {missingAnswers} active question{missingAnswers > 1 ? "s have" : " has"} no ideal answer. Answers to {missingAnswers > 1 ? "them" : "it"}{" "}
              can&apos;t be scored properly.
            </span>
          </div>
        )}

        {active.length === 0 ? (
          <div className={`flex flex-col items-center px-6 py-12 text-center ${PANEL}`}>
            <IconChip icon={MessageCircleQuestion} size="lg" />
            <p className="mt-4 text-base font-bold tracking-tight">No active questions yet</p>
            <p className="mt-1 text-sm text-base-content/70">Generate a bank with AI or add your own questions.</p>
          </div>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={active.map((q) => q.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {active.map((q, i) => (
                  <QuestionCard key={q.id} question={q} index={i} onEdit={openEdit} onToggle={toggle} onDelete={remove} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}

        {inactive.length > 0 && (
          <div>
            <button
              className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
              aria-expanded={showInactive}
              onClick={() => setShowInactive((s) => !s)}
            >
              <EyeOff className="h-3.5 w-3.5" /> {showInactive ? "Hide" : "Show"} inactive ({inactive.length})
            </button>
            {showInactive && (
              <DndContext sensors={sensors}>
                <SortableContext items={inactive.map((q) => q.id)}>
                  <div className="space-y-2 mt-2">
                    {inactive.map((q) => (
                      <QuestionCard key={q.id} question={q} sortable={false} onEdit={openEdit} onToggle={toggle} onDelete={remove} />
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            )}
          </div>
        )}
      </div>

      {modal && <QuestionModal initial={modal} onClose={() => setModal(null)} onSave={save} saving={saving} />}
    </>
  );
}
