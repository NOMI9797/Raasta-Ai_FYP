// A campaign's status, worked out from its leads (nobody sets it by hand). Pure, so the campaigns list,
// the campaign page and the tests share one rule. Relative imports only.
//   draft     — no leads yet
//   active    — there are leads and at least one conversation hasn't ended
//   completed — every lead's conversation has ended: meeting booked, not interested, unsubscribed
//               or no response after the follow-ups
//   paused    — kept as it is
// It used to be "completed" as soon as every lead was researched, so a campaign showed Completed
// before a single email was sent.
import { CLOSED_STATUSES } from "./conversation/status";

export const CAMPAIGN_STATUS = { DRAFT: "draft", ACTIVE: "active", PAUSED: "paused", COMPLETED: "completed" };

/** Has this lead's conversation ended? */
export function isLeadFinished(lead) {
  return CLOSED_STATUSES.includes(lead?.conversationStatus);
}

/**
 * @param current       the status stored now
 * @param leadCount     how many leads the campaign has
 * @param finishedCount how many of them have a conversation that has ended (isLeadFinished)
 */
export function campaignStatus({ current, leadCount, finishedCount }) {
  if (current === CAMPAIGN_STATUS.PAUSED) return CAMPAIGN_STATUS.PAUSED;
  const total = Number(leadCount) || 0;
  if (total === 0) return CAMPAIGN_STATUS.DRAFT;
  return (Number(finishedCount) || 0) >= total ? CAMPAIGN_STATUS.COMPLETED : CAMPAIGN_STATUS.ACTIVE;
}
