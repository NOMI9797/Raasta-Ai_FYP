"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileUp, Globe, Loader2, PenLine, Plus } from "lucide-react";
import { KB_CATEGORIES } from "@/libs/sales/knowledge/categories";
import { CONTROL, CONTROL_ON, SELECT } from "@/components/ui/dashboard";

const FIELD =
  "w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200";
const LABEL = "mb-1.5 block text-xs font-semibold text-base-content/60";

const TABS = [
  { key: "note", label: "Write", icon: PenLine },
  { key: "file", label: "Upload a file", icon: FileUp },
  { key: "web", label: "From a web page", icon: Globe },
];

/** Add to the knowledge base: a written entry, a file, or a web page. */
export default function AddKnowledge({ onAdded, bare = false, defaultCategory }) {
  const [tab, setTab] = useState("note");
  const [category, setCategory] = useState(defaultCategory || "services");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const hint = KB_CATEGORIES.find((c) => c.key === category)?.hint;

  const reset = () => {
    setTitle("");
    setContent("");
    setUrl("");
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      let res;
      if (tab === "note") {
        res = await fetch("/api/sales/knowledge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title, category, content }),
        });
      } else if (tab === "file") {
        const form = new FormData();
        form.append("file", file);
        form.append("category", category);
        if (title.trim()) form.append("title", title);
        res = await fetch("/api/sales/knowledge/upload", { method: "POST", body: form });
      } else {
        res = await fetch("/api/sales/knowledge/web", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, category, title }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not add it");
      toast.success(`Added "${data.document.title}" (${data.document.chunkCount} passage${data.document.chunkCount === 1 ? "" : "s"})`);
      reset();
      onAdded?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const ready = tab === "note" ? title.trim() && content.trim().length >= 20 : tab === "file" ? Boolean(file) : url.trim();

  return (
    <form onSubmit={submit} className={bare ? "space-y-5" : "space-y-4 rounded-2xl border border-base-300 bg-base-100 p-5 [[data-theme=reachly-dark]_&]:bg-base-200"}>
      <div className="space-y-2">
        {bare ? <p className="text-sm font-semibold text-base-content/70">How do you want to add it?</p> : <h2 className="flex items-center gap-2 font-bold tracking-tight"><Plus className="h-4 w-4" /> Add information</h2>}
        <div role="tablist" aria-label="How to add it" className="grid grid-cols-3 gap-1 rounded-xl border border-base-300 bg-base-200/60 p-1 [[data-theme=reachly-dark]_&]:bg-base-300/30">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${tab === t.key ? "bg-base-100 text-primary shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"}`}
              onClick={() => setTab(t.key)}
            >
              <t.icon className="h-4 w-4" /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>Category</span>
          <select className={`${SELECT} w-full`} value={category} onChange={(e) => setCategory(e.target.value)}>
            {KB_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          {hint && <span className="mt-1.5 block text-xs text-base-content/55">{hint}</span>}
        </label>
        <label className="block">
          <span className={LABEL}>Title{tab !== "note" && " (optional)"}</span>
          <input className={`${FIELD} h-9`} placeholder={tab === "note" ? "e.g. Mobile app pricing" : "Taken from the file or page if empty"} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
      </div>

      {tab === "note" && (
        <textarea
          aria-label="Content"
          className={`${FIELD} resize-y py-3 leading-relaxed ${bare ? "min-h-[16rem]" : "min-h-[9rem]"}`}
          placeholder={"Write it the way you'd explain it to a client. Headings on their own line help, e.g.\n\n## Mobile apps\nWe build iOS and Android apps with Flutter. A typical app takes 8-14 weeks..."}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      )}
      {tab === "file" && (
        <input ref={fileRef} type="file" aria-label="File" accept=".pdf,.docx,.txt,.md" className="block w-full cursor-pointer rounded-xl border border-dashed border-base-300 bg-base-200/40 p-4 text-sm text-base-content/70 file:mr-4 file:cursor-pointer file:rounded-lg file:border-0 file:bg-primary/[0.08] file:px-3.5 file:py-2 file:text-sm file:font-semibold file:text-primary hover:border-primary/40 [[data-theme=reachly-dark]_&]:bg-base-300/20" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      )}
      {tab === "web" && (
        <input aria-label="Web page address" className={`${FIELD} h-9`} placeholder="https://yourcompany.com/services" value={url} onChange={(e) => setUrl(e.target.value)} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-base-300 pt-4">
        <p className="text-xs text-base-content/60">
          {tab === "file" ? "PDF, DOCX, TXT or Markdown, up to 10 MB." : tab === "web" ? "One public page; its text is copied in, so add it again if the page changes." : "The agent only tells clients what is written here."}
        </p>
        <button type="submit" className={`${CONTROL} ${CONTROL_ON} disabled:opacity-50`} disabled={busy || !ready}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} {busy ? "Reading and indexing…" : "Add"}
        </button>
      </div>
    </form>
  );
}
