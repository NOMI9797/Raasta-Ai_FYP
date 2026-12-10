"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertTriangle, BookOpen, CheckCircle2, CircleDashed, Clock, FileText, Globe, Layers, Loader2, PenLine, Pencil, Plus, Search, Sparkles, Trash2, X,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import AddKnowledge from "@/components/sales/knowledge/AddKnowledge";
import AskKnowledge from "@/components/sales/knowledge/AskKnowledge";
import { useDialog } from "@/components/ui/DialogProvider";
import { KB_CATEGORIES, categoryLabel } from "@/libs/sales/knowledge/categories";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, MetricTile, SELECT, TABLE_PANEL } from "@/components/ui/dashboard";
import { salesKeys, useSalesData } from "@/components/sales/salesQueries";

// Text fields in the dashboard style (same border and focus as the controls)
const FIELD =
  "w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";

const KIND = {
  note: { icon: PenLine, label: "Written" },
  file: { icon: FileText, label: "File" },
  web: { icon: Globe, label: "Web page" },
};
// What the agent can't do when a category is empty
const MISSING_HINT = {
  services: "The agent can't say what you offer.",
  pricing: "Price questions go to you.",
  process: "It can't explain how projects run.",
  faq: "Common questions go to you.",
  case_study: "It has no past work to mention.",
  about: "It can't say who you are.",
};

const ago = (d) => {
  const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return new Date(d).toLocaleDateString([], { day: "numeric", month: "short" });
};

function Modal({ title, onClose, children, wide = false }) {
  return (
    <dialog className="modal modal-open">
      <div className={`modal-box overflow-hidden rounded-2xl border border-base-300 p-0 shadow-xl ${wide ? "max-w-4xl" : "max-w-3xl"} [[data-theme=reachly-dark]_&]:bg-base-200`}>
        <header className="flex items-center justify-between border-b border-base-300 bg-base-200/60 px-6 py-4 [[data-theme=reachly-dark]_&]:bg-base-300/30">
          <h3 className="text-base font-bold tracking-tight">{title}</h3>
          <button className="flex h-8 w-8 items-center justify-center rounded-lg text-base-content/60 transition-colors hover:bg-base-300/60 hover:text-base-content" aria-label="Close" onClick={onClose}><X className="h-4 w-4" /></button>
        </header>
        <div className="p-6">{children}</div>
      </div>
      <div className="modal-backdrop" onClick={onClose} />
    </dialog>
  );
}

function EditDocument({ doc, onClose, onSaved }) {
  const [draft, setDraft] = useState({ title: doc.title, category: doc.category, content: doc.content });
  const [busy, setBusy] = useState(false);
  const dirty = draft.title !== doc.title || draft.category !== doc.category || draft.content !== doc.content;

  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/sales/knowledge/${doc.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save");
      toast.success(`Saved (${data.document.chunkCount} passages)`);
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Edit entry" onClose={onClose} wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_13rem]">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-base-content/60">Title</span>
            <input className={`${FIELD} h-9`} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-base-content/60">Category</span>
            <select className={`${SELECT} w-full`} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
              {KB_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
        </div>
        <textarea aria-label="Content" className={`${FIELD} min-h-[24rem] resize-y py-3 font-mono text-[13px] leading-relaxed`} value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4">
          <p className="text-xs text-base-content/60">{doc.source ? `From ${doc.source} · ` : ""}{draft.content.length.toLocaleString()} characters. Saving makes it searchable again.</p>
          <div className="flex gap-2">
            <button className={`${CONTROL} ${CONTROL_OFF}`} onClick={onClose}>Cancel</button>
            <button className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} disabled={busy || !dirty} onClick={save}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function DocumentRow({ doc, onOpen, onDelete }) {
  const kind = KIND[doc.kind] || KIND.note;
  return (
    <li className="group flex items-start gap-4 px-5 py-4 transition-colors hover:bg-base-200/40 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20">
      <IconChip icon={kind.icon} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(doc)}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] font-bold tracking-tight group-hover:text-primary">{doc.title}</span>
          <span className={`${PILL} bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300`}>{categoryLabel(doc.category)}</span>
          {doc.isSample && <span className={`${PILL} bg-info/10 text-info`}>Sample</span>}
          {doc.status === "failed" && <span className={`${PILL} bg-error/10 text-error`}><AlertTriangle className="h-3 w-3" /> Not searchable</span>}
        </div>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-base-content/65">{doc.content.replace(/^#+\s*/gm, "").replace(/\s+/g, " ")}</p>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-base-content/50">
          <span className="inline-flex items-center gap-1"><kind.icon className="h-3 w-3" aria-hidden="true" /> {kind.label}{doc.source ? ` · ${doc.source}` : ""}</span>
          <span className="inline-flex items-center gap-1"><Layers className="h-3 w-3" aria-hidden="true" /> {doc.chunkCount} passage{doc.chunkCount === 1 ? "" : "s"}</span>
          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden="true" /> Updated {ago(doc.updatedAt)}</span>
        </p>
      </button>
      <div className="flex shrink-0 gap-1 opacity-70 transition-opacity group-hover:opacity-100">
        <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 bg-base-100 text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200" title="Edit" aria-label={`Edit ${doc.title}`} onClick={() => onOpen(doc)}><Pencil className="h-3.5 w-3.5" /></button>
        <button className="flex h-8 w-8 items-center justify-center rounded-lg border border-base-300 bg-base-100 text-base-content/70 transition-colors hover:border-error/40 hover:text-error [[data-theme=reachly-dark]_&]:bg-base-200" title="Remove" aria-label={`Remove ${doc.title}`} onClick={() => onDelete(doc)}><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </li>
  );
}

export default function KnowledgeBasePage() {
  const { confirm } = useDialog();
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [sampleBusy, setSampleBusy] = useState(false);

  // The knowledge base, cached (docs/ai-hiring/21 §11): coming back shows it at once and refreshes it
  const [data, , reload, kbQuery] = useSalesData(salesKeys.knowledge, "/api/sales/knowledge");
  const loadError = kbQuery.error;
  useEffect(() => {
    if (loadError) toast.error(loadError.message || "Could not load the knowledge base");
  }, [loadError]);
  const load = useCallback(() => reload().catch(() => {}), [reload]);

  const remove = async (doc) => {
    const ok = await confirm({ title: `Remove "${doc.title}"?`, message: "The agent will no longer use this information.", confirmText: "Remove", tone: "warning" });
    if (!ok) return;
    const res = await fetch(`/api/sales/knowledge/${doc.id}`, { method: "DELETE" });
    if (res.ok) load();
    else toast.error("Could not remove it");
  };

  const sample = async (method) => {
    if (method === "DELETE") {
      const ok = await confirm({ title: "Remove the sample data?", message: "Sample entries you haven't edited are removed. Entries you edited are kept as your own.", confirmText: "Remove", tone: "warning" });
      if (!ok) return;
    }
    setSampleBusy(true);
    try {
      const res = await fetch("/api/sales/knowledge/sample", { method });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      toast.success(method === "POST" ? `Loaded ${json.added} sample entries` : `Removed ${json.removed} sample entries`);
      await load();
    } catch (err) {
      toast.error(err.message || "Failed");
    } finally {
      setSampleBusy(false);
    }
  };

  const docs = useMemo(() => data?.documents || [], [data]);
  const stats = data?.stats || {};
  const countBy = useMemo(() => Object.fromEntries(KB_CATEGORIES.map((c) => [c.key, docs.filter((d) => d.category === c.key).length])), [docs]);
  const covered = KB_CATEGORIES.filter((c) => c.key !== "other" && countBy[c.key] > 0).length;
  const coreTotal = KB_CATEGORIES.filter((c) => c.key !== "other").length;
  const lastUpdate = docs.reduce((latest, d) => (!latest || new Date(d.updatedAt) > new Date(latest) ? d.updatedAt : latest), null);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs
      .filter((d) => category === "all" || d.category === category)
      .filter((d) => !q || d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q));
  }, [docs, category, query]);

  const addButton = <button className={`${CONTROL} ${CONTROL_ON}`} onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add information</button>;

  return (
    <DashboardShell title="Knowledge base" activeSection="sales-knowledge">
      <div className="w-full space-y-6 p-4 md:p-6">
        {!data ? (
          <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>
        ) : docs.length === 0 ? (
          <div className={`flex flex-col items-center px-6 py-14 text-center ${TABLE_PANEL}`}>
            <IconChip icon={BookOpen} size="lg" />
            <p className="mt-4 text-lg font-bold tracking-tight">Teach the agent about your company</p>
            <p className="mx-auto mt-1 max-w-lg text-sm text-base-content/70">What the sales agent knows about your company. It answers clients only from this, and asks you when the answer isn&apos;t here. Add your services, pricing, process, FAQs and past work: write it, upload a PDF or Word file, or copy a page of your website.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {addButton}
              <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} disabled={sampleBusy} onClick={() => sample("POST")}>
                {sampleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Try with sample data
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <MetricTile icon={FileText} label="Entries" value={stats.documents} sub={stats.samples ? `${stats.samples} sample` : "your own"} />
              <MetricTile icon={Layers} label="Searchable passages" value={stats.chunks} sub="what the agent searches" />
              <MetricTile icon={CheckCircle2} label="Topics covered" value={`${covered} / ${coreTotal}`} sub={covered < coreTotal ? `${coreTotal - covered} missing` : "all covered"} />
              <MetricTile icon={Clock} label="Last updated" value={lastUpdate ? ago(lastUpdate) : "—"} sub="newest entry" />
            </div>

            {stats.samples > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-info/30 bg-info/[0.06] px-5 py-3 text-sm">
                <Sparkles className="h-4 w-4 shrink-0 text-info" aria-hidden="true" />
                <span className="flex-1 text-base-content/80">You&apos;re using <span className="font-semibold text-base-content">sample data</span> for a made-up software house. Replace it with your real company information before going live.</span>
                <button className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs disabled:opacity-50`} disabled={sampleBusy} onClick={() => sample("DELETE")}>Remove sample data</button>
              </div>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_22rem]">
              {/* Topics */}
              <nav aria-label="Topics" className={`${TABLE_PANEL} lg:sticky lg:top-4`}>
                <p className="border-b border-base-300 bg-base-200/60 px-4 py-3 text-sm font-bold tracking-tight [[data-theme=reachly-dark]_&]:bg-base-300/30">Topics</p>
                <div className="space-y-0.5 p-2">
                  {[{ key: "all", label: "All entries" }, ...KB_CATEGORIES].map((c) => {
                    const n = c.key === "all" ? docs.length : countBy[c.key];
                    const missing = c.key !== "all" && c.key !== "other" && !n;
                    const active = category === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setCategory(c.key)}
                        title={missing ? MISSING_HINT[c.key] : c.hint || ""}
                        aria-current={active ? "true" : undefined}
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${active ? "bg-primary/[0.08] font-semibold text-primary" : "text-base-content/80 hover:bg-base-200/70 [[data-theme=reachly-dark]_&]:hover:bg-base-300/30"}`}
                      >
                        {missing ? <CircleDashed className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" /> : <span className={`h-1.5 w-1.5 shrink-0 rounded-full mx-1 ${active ? "bg-primary" : "bg-base-content/25"}`} aria-hidden="true" />}
                        <span className="flex-1 truncate">{c.label}</span>
                        {missing ? (
                          <span className="rounded-full bg-warning/10 px-1.5 text-[11px] font-semibold text-warning">missing</span>
                        ) : (
                          <span className={`rounded-full px-1.5 text-[11px] font-semibold tabular-nums ${active ? "bg-primary/10 text-primary" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>{n}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </nav>

              {/* Entries */}
              <section className={`min-w-0 ${TABLE_PANEL}`} aria-label="Entries">
                <header className="flex flex-wrap items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
                  <h2 className="text-sm font-bold tracking-tight">{category === "all" ? "All entries" : categoryLabel(category)}</h2>
                  <span className="rounded-full bg-base-300/70 px-1.5 py-px text-[11px] font-semibold tabular-nums text-base-content/70">{shown.length}</span>
                  <label className="relative ml-auto min-w-[10rem] max-w-72 flex-1">
                    <span className="sr-only">Search entries</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-base-content/40" aria-hidden="true" />
                    <input type="search" className={`${FIELD} h-9 pl-9`} placeholder="Search entries" value={query} onChange={(e) => setQuery(e.target.value)} />
                  </label>
                  <button className={`${CONTROL} ${CONTROL_ON} px-3`} title="Add information" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add</button>
                </header>
                {shown.length === 0 ? (
                  <div className="flex flex-col items-center px-6 py-12 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning/10 text-warning"><CircleDashed className="h-5 w-5" aria-hidden="true" /></span>
                    <p className="mt-3 text-sm font-bold">{query ? "No entry matches" : `Nothing about ${categoryLabel(category).toLowerCase()} yet`}</p>
                    {!query && MISSING_HINT[category] && <p className="mt-0.5 text-xs text-base-content/60">{MISSING_HINT[category]}</p>}
                    {!query && <button className={`${CONTROL} ${CONTROL_OFF} mt-4 h-8 px-3 text-xs`} onClick={() => setAdding(true)}><Plus className="h-3.5 w-3.5" /> Add it</button>}
                  </div>
                ) : (
                  <ul className="divide-y divide-base-300">
                    {shown.map((d) => <DocumentRow key={d.id} doc={d} onOpen={setEditing} onDelete={remove} />)}
                  </ul>
                )}
              </section>

              {/* Ask */}
              <div className="lg:col-span-2 xl:sticky xl:top-4 xl:col-span-1">
                <AskKnowledge disabled={docs.length === 0} />
              </div>
            </div>
          </>
        )}
      </div>

      {adding && (
        <Modal title="Add information" onClose={() => setAdding(false)}>
          <AddKnowledge bare defaultCategory={category !== "all" ? category : undefined} onAdded={() => { setAdding(false); load(); }} />
        </Modal>
      )}
      {editing && <EditDocument doc={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </DashboardShell>
  );
}
