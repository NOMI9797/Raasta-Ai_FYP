"use client";

import { useCallback, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  AlertTriangle, Briefcase, Building2, ExternalLink, Globe, Linkedin, Loader2, Mail, Merge, Phone, Search, UserRound,
} from "lucide-react";
import { companyNameOf, findDuplicateCompanies, jobsOf } from "@/libs/sales/companies";
import { CONTROL, CONTROL_OFF, CONTROL_ON, IconChip, SURFACE } from "@/components/ui/dashboard";
import { SALES_SETUP_STALE_MS, salesKeys, useSalesData } from "@/components/sales/salesQueries";

const STATUS = {
  done: { label: "Researched", cls: "bg-success/10 text-success" },
  partial: { label: "Website only", cls: "bg-warning/10 text-warning" },
  not_found: { label: "Nothing found", cls: "bg-error/10 text-error" },
};

const ROLE_LABEL = { leadership: "Leadership", hiring: "Hiring", other: "Staff" };

function CompanyCard({ lead, busy, onResearch }) {
  const research = lead.sourceData?.research;
  const jobs = jobsOf(lead);
  const known = lead.sourceData?.company || {};
  const status = research ? STATUS[research.status] : null;

  return (
    <article className="space-y-3 p-4 rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200">
      <header className="flex flex-wrap items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
          {known.logo ? (
            // Logos come from many hosts (Indeed's CDN and others), so next/image's host allow-list doesn't fit
            // eslint-disable-next-line @next/next/no-img-element
            <img src={known.logo} alt="" className="h-10 w-10 rounded-lg object-cover" />
          ) : (
            <Building2 className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <div className="flex-1 min-w-[12rem]">
          <h3 className="text-[15px] font-bold tracking-tight">{companyNameOf(lead) || "Unknown company"}</h3>
          <p className="text-xs text-base-content/60">
            {[known.industry, known.employees && `${known.employees} staff`, research?.title && !known.industry ? research.title : null].filter(Boolean).join(" · ") || "No company details yet"}
          </p>
        </div>
        {status && <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${status.cls}`}>{status.label}</span>}
        <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} disabled={busy} onClick={() => onResearch(lead)}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {research ? "Research again" : "Research"}
        </button>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <span className="mr-1 flex items-center gap-1 text-xs font-medium text-base-content/70">
          <Briefcase className="h-3.5 w-3.5" /> Hiring for {jobs.length}:
        </span>
        {jobs.slice(0, 6).map((job) => (
          <a key={job.url} href={job.url} target="_blank" rel="noopener noreferrer" className="rounded-full border border-base-300 px-2 py-0.5 text-[11px] font-medium text-base-content/80 transition-colors hover:border-primary/40 hover:text-primary">
            {job.title || "Job post"}
          </a>
        ))}
        {jobs.length > 6 && <span className="px-1 py-0.5 text-[11px] font-medium text-base-content/60">+{jobs.length - 6} more</span>}
      </div>

      {research && (
        <div className="grid gap-3 border-t border-base-300 pt-3 text-sm md:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-base-content/70">Company</p>
            {research.website ? (
              <a href={research.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 font-medium text-primary hover:underline">
                <Globe className="h-3.5 w-3.5" /> {research.website.replace(/^https?:\/\//, "")}
                <span className="text-xs text-base-content/60 no-underline">({research.websiteSource})</span>
              </a>
            ) : (
              <p className="flex items-center gap-1.5 text-base-content/60"><Globe className="h-3.5 w-3.5" /> No website found</p>
            )}
            {research.website && research.websiteConfirmed === false && (
              <p className="flex items-start gap-1.5 rounded-lg border border-warning/40 bg-warning/10 px-2 py-1 text-xs">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                Check this is the company&apos;s website: nothing on it points to Pakistan. The agent asks you before emailing it.
              </p>
            )}
            {research.emailSource === "web search" && research.emails.length > 0 && (
              <p className="text-xs text-base-content/60">Emails found on the web (not on their website)</p>
            )}
            {research.emails.map((email) => (
              <a key={email} href={`mailto:${email}`} className="flex items-center gap-1.5 hover:text-primary">
                <Mail className="h-3.5 w-3.5" /> {email}
              </a>
            ))}
            {research.phones.map((phone) => (
              <p key={phone} className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {phone}</p>
            ))}
            {research.socials?.linkedin && (
              <a href={research.socials.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-primary">
                <Linkedin className="h-3.5 w-3.5" /> Company page
              </a>
            )}
            {research.description && <p className="text-xs text-base-content/60 line-clamp-3">{research.description}</p>}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold text-base-content/70">Who to contact</p>
            {research.decisionMakers.length === 0 && research.contacts.length === 0 && (
              <p className="text-xs text-base-content/60">Nobody found yet.</p>
            )}
            {research.decisionMakers.map((person) => (
              <a key={person.linkedinUrl} href={person.linkedinUrl} target="_blank" rel="noopener noreferrer" className="flex items-start gap-1.5 hover:text-primary">
                <UserRound className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  <span className="font-medium">{person.name}</span>{" "}
                  <span className="rounded-full border border-base-300 px-1.5 py-px align-middle text-[10px] font-medium text-base-content/70">{ROLE_LABEL[person.role]}</span>
                  <span className="block text-xs text-base-content/60">{person.title}</span>
                </span>
              </a>
            ))}
            {research.contacts.map((c) => (
              <a key={c.email} href={`mailto:${c.email}`} className="flex items-start gap-1.5 hover:text-primary">
                <Mail className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>
                  <span className="font-medium">{c.name || c.email}</span>
                  <span className="block text-xs text-base-content/60">{[c.title, c.name ? c.email : null].filter(Boolean).join(" · ")}</span>
                </span>
              </a>
            ))}
          </div>

          {research.notes?.length > 0 && (
            <ul className="list-disc pl-4 text-xs text-base-content/60 md:col-span-2">
              {research.notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

/** Research step for company leads (Rozee.pk, Indeed). */
export default function CompanyResearch({ campaignId, platform }) {
  const [busyIds, setBusyIds] = useState(new Set());
  const [batch, setBatch] = useState(null); // { done, total } while "Research all" runs
  const [merging, setMerging] = useState(false);

  // The campaign's leads, cached and shared with Find and Outreach (docs/ai-hiring/21 §11)
  const [leadData, setLeadData, load, leadsQuery] = useSalesData(salesKeys.campaignLeads(campaignId), `/api/campaigns/${campaignId}/leads`, { enabled: Boolean(campaignId) });
  const leadsFailed = leadsQuery.isError;
  const leads = useMemo(() => (leadData ? (leadData.leads || []).filter((l) => l.source === platform) : leadsFailed ? [] : null), [leadData, leadsFailed, platform]);
  // A change to one lead goes into the shared cache, so Find and Outreach show it too
  const setLeads = useCallback(
    (update) => setLeadData((prev) => (prev ? { ...prev, leads: update(prev.leads || []) } : prev)),
    [setLeadData],
  );
  // Which research provider is set up (rarely changes)
  const [status] = useSalesData(salesKeys.researchStatus, "/api/sales/research/status", { staleTime: SALES_SETUP_STALE_MS });

  const duplicates = useMemo(() => (leads ? findDuplicateCompanies(leads) : []), [leads]);
  const duplicateCount = duplicates.reduce((n, d) => n + d.merge.length, 0);
  const researched = leads ? leads.filter((l) => l.sourceData?.research).length : 0;

  const setBusy = (id, on) =>
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const researchOne = async (lead, { quiet = false } = {}) => {
    setBusy(lead.id, true);
    try {
      const res = await fetch(`/api/sales/companies/${lead.id}/research`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Research failed");
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? { ...l, sourceData: data.lead.sourceData } : l)));
      if (!quiet) toast.success(`${companyNameOf(lead)} researched`);
    } catch (err) {
      if (!quiet) toast.error(err.message);
    } finally {
      setBusy(lead.id, false);
    }
  };

  const runResearch = async (todo, doneText) => {
    if (!todo.length) return;
    // Free search blocks quickly, so go one at a time without a search key
    const parallel = status?.searchProvider === "serper" ? 3 : 1;
    setBatch({ done: 0, total: todo.length });
    const queue = [...todo];
    const worker = async () => {
      while (queue.length) {
        const lead = queue.shift();
        await researchOne(lead, { quiet: true });
        setBatch((b) => b && { ...b, done: b.done + 1 });
      }
    };
    await Promise.all(Array.from({ length: parallel }, worker));
    setBatch(null);
    toast.success(doneText);
  };
  const researchAll = () => runResearch(leads.filter((l) => !l.sourceData?.research && companyNameOf(l)), "Research finished");
  // Researched before the wider email search existed (more pages, "@domain" on the web): look again
  const missingEmail = (leads || []).filter((l) => l.sourceData?.research && !l.sourceData.research.emails?.length && !l.sourceData.research.contacts?.length && companyNameOf(l));
  const onLinkedInOnly = missingEmail.filter((l) => l.sourceData.research.decisionMakers?.length).length;
  const lookAgain = () => runResearch(missingEmail, "Looked again for missing emails");

  const combine = async () => {
    setMerging(true);
    try {
      const res = await fetch("/api/sales/companies/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Combined ${data.merged} job post${data.merged === 1 ? "" : "s"} into their companies`);
      await load();
    } catch (err) {
      toast.error(err.message || "Could not combine");
    } finally {
      setMerging(false);
    }
  };

  if (!leads) {
    return (
      <div className="flex justify-center py-12">
        <span className="loading loading-spinner loading-md text-primary" />
      </div>
    );
  }

  if (!leads.length) {
    return (
      <div className={`flex flex-col items-center p-8 text-center ${SURFACE}`}>
        <IconChip icon={Building2} size="lg" />
        <p className="mt-3 text-sm text-base-content/70">No companies from this platform yet. Find some in step 2.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {status?.searchProvider === "duckduckgo" && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div>
            <p className="font-semibold">Using free search, which blocks after a few searches</p>
            <p className="text-xs text-base-content/70">
              Websites and contact details still work. For reliable website and decision-maker search add a free SERPER_API_KEY (serper.dev, 2,500 searches) to .env.local
              {status.hunter ? "." : ", and optionally HUNTER_API_KEY (hunter.io) for named email contacts."}
            </p>
          </div>
        </div>
      )}

      {duplicateCount > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2.5 rounded-xl border border-base-300 bg-base-100 px-4 py-2.5 text-sm [[data-theme=reachly-dark]_&]:bg-base-200">
          <Merge className="h-4 w-4 shrink-0 text-primary" />
          <span className="flex-1">
            {duplicateCount} job post{duplicateCount === 1 ? " belongs" : "s belong"} to companies already in this list. Combine them so each company is one lead.
          </span>
          <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} onClick={combine} disabled={merging}>
            {merging && <Loader2 className="h-4 w-4 animate-spin" />} Combine
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <p><span className="font-semibold">{researched}</span> of <span className="font-semibold">{leads.length}</span> companies researched</p>
          {missingEmail.length > 0 && (
            <p className="text-xs text-base-content/70">
              {missingEmail.length} without an email: {onLinkedInOnly} can be reached on LinkedIn (decision-maker found), {missingEmail.length - onLinkedInOnly} need a contact
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {missingEmail.length > 0 && (
            <button className={`${CONTROL} ${CONTROL_OFF} disabled:opacity-50`} onClick={lookAgain} disabled={Boolean(batch)} title="Reads more of their website and searches the web for addresses on their domain">
              <Mail className="h-4 w-4" /> Look again for {missingEmail.length} missing email{missingEmail.length === 1 ? "" : "s"}
            </button>
          )}
          <button className={`${CONTROL} ${CONTROL_ON} disabled:cursor-not-allowed disabled:opacity-50`} onClick={researchAll} disabled={Boolean(batch) || researched === leads.length}>
            {batch ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {batch ? `Researching ${batch.done} of ${batch.total}…` : "Research the rest"}
          </button>
        </div>
      </div>
      {batch && (
        <div className="h-1.5 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300" role="progressbar" aria-valuenow={batch.done} aria-valuemax={batch.total}>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${batch.total ? (batch.done / batch.total) * 100 : 0}%` }} />
        </div>
      )}

      <div className="space-y-3">
        {leads.map((lead) => (
          <CompanyCard key={lead.id} lead={lead} busy={busyIds.has(lead.id)} onResearch={researchOne} />
        ))}
      </div>

      <p className="flex items-center gap-1 text-xs text-base-content/60">
        <ExternalLink className="h-3 w-3" /> Job titles open the original job post.
      </p>
    </div>
  );
}
