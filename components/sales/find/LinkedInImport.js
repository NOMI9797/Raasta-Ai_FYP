"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileUp, Link2, Loader2, Plus, UserPlus, X } from "lucide-react";
import { readLinkedInLeadsCsv } from "@/libs/sales/csv";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";

// Add LinkedIn people to the campaign: paste profile URLs, or upload a CSV
// (a LinkedIn / Sales Navigator export or your own sheet with a URL column).
export default function LinkedInImport({ campaignId, onImported }) {
  const [text, setText] = useState("");
  const [csvRows, setCsvRows] = useState(null); // { fileName, rows, skipped }
  const [saving, setSaving] = useState(false);
  const fileInput = useRef(null);

  const pastedUrls = text
    .split(/\s+/)
    .map((u) => u.trim())
    .filter((u) => /linkedin\.com\//i.test(u));

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const { rows, skipped } = readLinkedInLeadsCsv(String(reader.result || ""));
      if (!rows.length) {
        toast.error("No LinkedIn profile URLs found in that file");
        setCsvRows(null);
        return;
      }
      setCsvRows({ fileName: file.name, rows, skipped });
    };
    reader.readAsText(file);
  };

  const submit = async () => {
    if (!pastedUrls.length && !csvRows?.rows.length) return;
    try {
      setSaving(true);
      const res = await fetch(`/api/campaigns/${campaignId}/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: pastedUrls, csvData: csvRows?.rows || [] }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || data.error || "Could not add leads");
      toast.success(data.message);
      setText("");
      setCsvRows(null);
      onImported?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const total = pastedUrls.length + (csvRows?.rows.length || 0);

  const LABEL = "mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-base-content/60";

  return (
    <section className={TABLE_PANEL} aria-label="Add people">
      <header className="flex items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <IconChip icon={UserPlus} size="sm" />
        <h2 className="flex-1 text-sm font-bold tracking-tight">Add people</h2>
      </header>

      <div className="grid gap-5 p-5 md:grid-cols-2">
        <label className="flex flex-col">
          <span className={LABEL}><Link2 className="h-3.5 w-3.5" aria-hidden="true" /> Profile URLs, one per line</span>
          <textarea
            className="h-36 w-full resize-none rounded-lg border border-base-300 bg-base-100 p-3 font-mono text-[13px] leading-relaxed outline-none transition-colors placeholder:text-base-content/35 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
            placeholder={"https://www.linkedin.com/in/someone\nhttps://www.linkedin.com/in/someone-else"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>

        <div className="flex flex-col">
          <span className={LABEL}><FileUp className="h-3.5 w-3.5" aria-hidden="true" /> CSV file</span>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            title="Columns: LinkedIn URL (required), name, title, company"
            className="flex h-36 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-base-300 bg-base-200/30 p-4 text-sm text-base-content/70 transition-colors hover:border-primary/40 hover:bg-primary/[0.03] hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-300/10"
          >
            <FileUp className="h-5 w-5" />
            {csvRows ? (
              <>
                <span className="font-semibold text-base-content">{csvRows.fileName}</span>
                <span className="text-xs">
                  {csvRows.rows.length} profile{csvRows.rows.length === 1 ? "" : "s"}
                  {csvRows.skipped ? `, ${csvRows.skipped} row${csvRows.skipped === 1 ? "" : "s"} without a LinkedIn URL skipped` : ""}
                </span>
              </>
            ) : (
              <>
                <span className="font-semibold">Choose a .csv file</span>
                <span className="text-[11px] text-base-content/50">LinkedIn URL, name, title, company</span>
              </>
            )}
          </button>
          <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
        </div>
      </div>

      {csvRows && (
        <div className="mx-5 mb-5 max-h-56 overflow-auto rounded-lg border border-base-300">
          <table className="table table-xs">
            <thead className="sticky top-0">
              <tr className={TABLE_HEAD_ROW}>
                <th>Name</th>
                <th>Title</th>
                <th>Company</th>
                <th>Profile</th>
              </tr>
            </thead>
            <tbody>
              {csvRows.rows.slice(0, 50).map((r) => (
                <tr key={r.url} className={TABLE_ROW}>
                  <td>{r.name || "—"}</td>
                  <td>{r.title || "—"}</td>
                  <td>{r.company || "—"}</td>
                  <td className="max-w-[16rem] truncate text-base-content/60">{r.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {csvRows.rows.length > 50 && <p className="p-2 text-xs text-base-content/60">…and {csvRows.rows.length - 50} more</p>}
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-2 border-t border-base-300 bg-base-200/30 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/10">
        <span className="mr-auto text-xs tabular-nums text-base-content/55">
          {total ? `${total} profile${total === 1 ? "" : "s"} ready` : text ? "No LinkedIn URLs found yet" : ""}
        </span>
        {csvRows && (
          <button type="button" className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs`} onClick={() => setCsvRows(null)}>
            <X className="h-3.5 w-3.5" /> Clear file
          </button>
        )}
        <button type="button" className={`${CONTROL} ${CONTROL_ON} h-8 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-50`} disabled={!total || saving} onClick={submit}>
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add {total || ""} to campaign
        </button>
      </footer>
    </section>
  );
}
