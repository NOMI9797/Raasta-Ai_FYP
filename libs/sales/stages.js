// The sales pipeline as ordered steps. A campaign is created first (the campaigns list); every other
// step is a tab of that campaign's workspace (/dashboard/sales/campaigns/[id]?tab=…), so the manual work
// and the agent's work on a campaign are always in the same place. The setup guide reads this list too.

export const SALES_STAGES = [
  {
    key: "campaigns",
    step: 1,
    label: "Campaigns",
    href: "/dashboard/sales/campaigns",
    summary: "Create a campaign: who you want to reach and which platforms to find them on.",
  },
  {
    key: "find",
    step: 2,
    label: "Find leads",
    href: "/dashboard/sales/find-leads",
    summary: "Add people from LinkedIn, or find companies that are hiring on Rozee.pk and Indeed.",
  },
  {
    key: "research",
    step: 3,
    label: "Research",
    href: "/dashboard/sales/research",
    summary: "Learn about each lead: LinkedIn profiles and posts, or company details and who to contact.",
  },
  {
    key: "messages",
    step: 4,
    label: "Messages",
    href: "/dashboard/sales/messages",
    summary: "AI writes a personal message for each lead. Review, edit and approve them.",
  },
  {
    key: "outreach",
    step: 5,
    label: "Outreach",
    href: "/dashboard/sales/outreach",
    summary: "Send LinkedIn invites and messages, or email companies, and track who responds.",
  },
  {
    key: "conversations",
    step: 6,
    label: "Conversations",
    href: "/dashboard/sales/conversations",
    summary: "Replies from leads: the agent answers questions from your knowledge base and follows up.",
  },
  {
    key: "meetings",
    step: 7,
    label: "Meetings",
    href: "/dashboard/sales/meetings",
    summary: "Meetings leads agreed to: offered times, confirmed calls and their outcomes.",
  },
  {
    key: "results",
    step: 8,
    label: "Results",
    href: "/dashboard/sales/results",
    summary: "See how each campaign and platform performed.",
  },
];

export const SALES_SETUP_PATH = "/dashboard/sales/setup";

/** LinkedIn leads are people; Rozee.pk and Indeed leads are companies that are hiring. */
export const PLATFORM_KIND = { linkedin: "person", rozee: "company", indeed: "company" };

export function getStage(key) {
  return SALES_STAGES.find((s) => s.key === key) || null;
}

export function nextStage(key) {
  const i = SALES_STAGES.findIndex((s) => s.key === key);
  return i >= 0 ? SALES_STAGES[i + 1] || null : null;
}

export const CAMPAIGNS_PATH = "/dashboard/sales/campaigns";
// Pages that cover every campaign at once
export const SALES_INBOX_PATH = "/dashboard/sales/conversations";
export const SALES_MEETINGS_PATH = "/dashboard/sales/meetings";
export const SALES_APPROVALS_PATH = "/dashboard/sales/approvals";

/** The campaign's steps, as workspace tabs numbered from 1 (creating the campaign comes before them). */
export const CAMPAIGN_STEPS = SALES_STAGES.filter((s) => s.key !== "campaigns").map((s, i) => ({ ...s, step: i + 1 }));

/** Workspace tabs: an overview first, the steps in order, then the timeline of everything that happened. */
export const CAMPAIGN_TABS = [
  { key: "overview", label: "Overview", summary: "Where the campaign stands, what to do next, and its agent." },
  ...CAMPAIGN_STEPS,
  { key: "activity", label: "Activity", summary: "Everything that happened in this campaign: what you did, what the agent did and how leads answered." },
];

export function getCampaignTab(key) {
  return CAMPAIGN_TABS.find((t) => t.key === key) || null;
}

/** Link to a tab of one campaign's workspace. Extra values (lead, view…) are added to the query. */
export function campaignHref(campaignId, tab = "overview", { platform, ...extra } = {}) {
  if (!campaignId) return CAMPAIGNS_PATH;
  const params = new URLSearchParams();
  if (tab && tab !== "overview") params.set("tab", tab);
  if (platform) params.set("platform", platform);
  Object.entries(extra).forEach(([k, v]) => v != null && v !== "" && params.set(k, v));
  const query = params.toString();
  return `${CAMPAIGNS_PATH}/${campaignId}${query ? `?${query}` : ""}`;
}

/**
 * Link to a step. With a campaign it opens that tab of the campaign's workspace; without one it opens
 * the step's old address, which picks the last campaign used (or the campaigns list).
 */
export function stageHref(key, { campaignId, platform } = {}) {
  const stage = getStage(key);
  if (!stage || key === "campaigns") return CAMPAIGNS_PATH;
  if (campaignId) return campaignHref(campaignId, key, { platform });
  return stage.href;
}
