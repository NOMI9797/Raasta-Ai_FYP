"use client";

import { useMemo, useState } from "react";
import { Briefcase, ExternalLink, MapPin, Search, Users } from "lucide-react";
import CompanyLogo from "@/components/sales/CompanyLogo";
import { PLATFORM_KIND } from "@/libs/sales/stages";
import { PLATFORM_META } from "@/libs/platforms/meta";
import { leadStage } from "@/libs/sales/lead-stage";
import { IconChip, TABLE_HEAD_ROW, TABLE_PANEL, TABLE_ROW } from "@/components/ui/dashboard";
import { salesKeys, useReloadOn, useSalesData } from "@/components/sales/salesQueries";

/** Leads of one platform in a campaign. People (LinkedIn) and companies (Rozee.pk, Indeed) get their own columns. */
export default function CampaignLeadsTable({ campaignId, platform, refreshKey = 0, heading }) {
  const [query, setQuery] = useState("");
  const isCompany = PLATFORM_KIND[platform] === "company";

  // The campaign's leads, cached and shared with Research and Outreach (docs/ai-hiring/21 §11)
  const [data, , reload, leadsQuery] = useSalesData(salesKeys.campaignLeads(campaignId), `/api/campaigns/${campaignId}/leads`, { enabled: Boolean(campaignId) });
  useReloadOn(refreshKey, reload);
  const loading = leadsQuery.isLoading;
  const leads = useMemo(() => (data?.leads || []).filter((l) => (l.source || "linkedin") === platform).reverse(), [data, platform]);

  const label = PLATFORM_META[platform]?.label || platform;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((l) => [l.company, l.name, l.title, l.sourceData?.location].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [leads, query]);

  return (
    <section className={TABLE_PANEL}>
      <header className="flex flex-wrap items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <IconChip icon={Users} size="sm" />
        <h2 className="text-sm font-bold tracking-tight" title={`${isCompany ? "Companies" : "People"} from ${label} in this campaign`}>{heading || (isCompany ? `Companies · ${label}` : "People")}</h2>
        {!loading && <span className="rounded-full bg-base-200 px-2 py-0.5 text-xs font-semibold tabular-nums text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300/40">{leads.length}</span>}
        <span className="flex-1" />
        {leads.length > 5 && (
          <label className="flex h-8 w-full items-center gap-2 rounded-lg border border-base-300 bg-base-100 px-3 text-xs transition-colors focus-within:border-primary/50 sm:w-60 [[data-theme=reachly-dark]_&]:bg-base-200">
            <Search className="h-4 w-4 text-base-content/60" aria-hidden="true" />
            <input className="grow bg-transparent outline-none placeholder:text-base-content/50" aria-label={isCompany ? "Search companies" : "Search people"} placeholder={isCompany ? "Search companies or roles" : "Search people"} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        )}
      </header>

      {loading ? (
        <div className="flex justify-center py-10"><span className="loading loading-spinner loading-md text-primary" /></div>
      ) : leads.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-base-200 text-base-content/40 [[data-theme=reachly-dark]_&]:bg-base-300">
            <Users className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-semibold">No {isCompany ? "companies" : "people"} yet</p>
        </div>
      ) : (
        <div className="max-h-[30rem] overflow-auto">
          <table className="table table-sm">
            <thead className="sticky top-0 z-10">
              <tr className={TABLE_HEAD_ROW}>
                <th>{isCompany ? "Company" : "Person"}</th>
                <th>{isCompany ? "Hiring for" : "Title"}</th>
                <th>{isCompany ? "Location" : "Company"}</th>
                <th>Stage</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-sm text-base-content/70">No match.</td></tr>}
              {shown.map((lead) => {
                const company = lead.sourceData?.company || {};
                const jobs = lead.sourceData?.jobs || [];
                const name = isCompany ? lead.company || company.name : lead.name;
                const stage = leadStage(lead, isCompany);
                return (
                  <tr key={lead.id} className={TABLE_ROW}>
                    <td>
                      <div className="flex items-center gap-3">
                        <CompanyLogo name={name} logo={isCompany ? company.logo : lead.profilePicture} size="h-8 w-8" />
                        <div className="min-w-0">
                          <p className={`truncate font-medium ${name ? "" : "italic text-base-content/60"}`}>{name || (isCompany ? "No company name" : "Not read yet")}</p>
                          <p className="truncate text-xs text-base-content/60">
                            {isCompany ? [company.industry, company.employees && `${company.employees} staff`].filter(Boolean).join(" · ") : lead.url?.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[18rem]">
                      <p className="flex items-center gap-1.5 truncate text-sm">{isCompany && <Briefcase className="h-3.5 w-3.5 shrink-0 text-base-content/50" />}<span className="truncate">{lead.title || "—"}</span></p>
                      {isCompany && jobs.length > 1 && <p className="pl-5 text-xs text-base-content/60">+{jobs.length - 1} more open role{jobs.length === 2 ? "" : "s"}</p>}
                    </td>
                    <td className="text-sm text-base-content/70">
                      {isCompany
                        ? lead.sourceData?.location ? <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3 text-base-content/60" /> {lead.sourceData.location}</span> : "—"
                        : lead.company || "—"}
                    </td>
                    <td><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${stage.tone}`}>{stage.label}</span></td>
                    <td>
                      <a href={lead.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 w-7 items-center justify-center rounded-md text-base-content/60 transition-colors hover:bg-base-200 hover:text-primary" aria-label={isCompany ? "Open job post" : "Open profile"} title={isCompany ? "Open job post" : "Open profile"}>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
