"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { FileUp, Info, Loader2, Plus } from "lucide-react";
import { readLinkedInLeadsCsv } from "@/libs/sales/csv";
import { CONTROL, CONTROL_OFF, CONTROL_ON, TABLE_HEAD_ROW, TABLE_ROW } from "@/components/ui/dashboard";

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

  return (
    <div className="space-y-4 rounded-2xl border border-base-300 bg-base-100 p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <p className="flex gap-2 text-sm text-base-content/70">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        LinkedIn leads are people. Add their profile URLs; in the Research step we read their profile and recent posts.
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="form-control">
          <span className="mb-1.5 text-sm font-semibold">Paste profile URLs (one per line)</span>
          <textarea
            className="h-32 w-full rounded-lg border border-base-300 bg-base-100 p-3 font-mono text-sm outline-none transition-colors focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
            placeholder={"https://www.linkedin.com/in/someone\nhttps://www.linkedin.com/in/someone-else"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          {text && <span className="text-xs text-base-content/60 mt-1">{pastedUrls.length} LinkedIn URL{pastedUrls.length === 1 ? "" : "s"} found</span>}
        </label>

        <div className="flex flex-col">
          <span className="mb-1.5 text-sm font-semibold">Or upload a CSV</span>
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className="flex min-h-32 flex-1 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-base-300 p-4 text-sm text-base-content/70 transition-colors hover:border-primary/40 hover:bg-primary/[0.03] hover:text-primary"
          >
            <FileUp className="h-6 w-6" />
            {csvRows ? (
              <>
                <span className="font-medium text-base-content">{csvRows.fileName}</span>
                <span className="text-xs">
                  {csvRows.rows.length} profile{csvRows.rows.length === 1 ? "" : "s"}
                  {csvRows.skipped ? `, ${csvRows.skipped} row${csvRows.skipped === 1 ? "" : "s"} without a LinkedIn URL skipped` : ""}
                </span>
              </>
            ) : (
              <>
                <span>Choose a .csv file</span>
                <span className="text-xs">Columns: LinkedIn URL (required), name, title, company</span>
              </>
            )}
          </button>
          <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
        </div>
      </div>

      {csvRows && (
        <div className="max-h-56 overflow-x-auto rounded-xl border border-base-300 bg-base-100 [[data-theme=reachly-dark]_&]:bg-base-200">
          <table className="table table-xs">
            <thead>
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
                  <td className="truncate max-w-[16rem] text-base-content/60">{r.url}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {csvRows.rows.length > 50 && <p className="text-xs text-base-content/60 p-2">…and {csvRows.rows.length - 50} more</p>}
        </div>
      )}

      <div className="flex justify-end gap-2">
        {csvRows && (
          <button type="button" className={`${CONTROL} ${CONTROL_OFF}`} onClick={() => setCsvRows(null)}>
            Clear file
          </button>
        )}
        <button type="button" className={`${CONTROL} ${CONTROL_ON} disabled:cursor-not-allowed disabled:opacity-50`} disabled={!total || saving} onClick={submit}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Add {total || ""} to campaign
        </button>
      </div>
    </div>
  );
}
