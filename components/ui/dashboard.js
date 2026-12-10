import Link from "next/link";

// The dashboard design pieces shared by Home, Jobs and the other list pages, so every page looks the same:
// white cards on the light neutral page, hairline borders, one indigo accent.

// Every card and number tile: a white surface, a hairline border and a faint shadow.
// On hover it lifts a little (no movement for people who turn motion off).
// Dark theme: cards sit one step lighter than the page.
export const SURFACE =
  "rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition duration-200 ease-out hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_6px_16px_-6px_rgba(16,24,40,0.10)] motion-reduce:transform-none motion-reduce:transition-none [[data-theme=reachly-dark]_&]:border-base-300 [[data-theme=reachly-dark]_&]:bg-base-200";

// Tabs, filters and the buttons beside them share one size and look: white with a hairline border;
// the selected tab (or the main action) is filled with the brand colour.
export const CONTROL =
  "inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
export const CONTROL_ON = "border-primary bg-primary text-primary-content";
export const CONTROL_OFF =
  "border-base-300 bg-base-100 text-base-content/80 hover:border-primary/30 hover:text-primary [[data-theme=reachly-dark]_&]:bg-base-200";

// Filter menus (native select) and date fields: the same height and look as the controls above
export const SELECT =
  "select select-sm h-9 min-h-9 rounded-lg border-base-300 bg-base-100 text-sm font-semibold text-base-content/80 focus:border-primary/50 focus:outline-none [[data-theme=reachly-dark]_&]:bg-base-200";

// The white panel that holds a table (no hover lift: rows inside react instead)
export const TABLE_PANEL =
  "overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-[0_1px_2px_rgba(16,24,40,0.04)] [[data-theme=reachly-dark]_&]:bg-base-200";
export const TABLE_HEAD_ROW = "border-base-300 bg-base-200/60 text-sm font-bold text-base-content [[data-theme=reachly-dark]_&]:bg-base-300/30";
export const TABLE_ROW = "border-base-300 transition-colors hover:bg-base-200/60 [[data-theme=reachly-dark]_&]:hover:bg-base-300/30";

// A small indigo tile behind an icon, used in card headers, tiles and lists.
export function IconChip({ icon: Icon, size = "md" }) {
  const box = size === "lg" ? "h-10 w-10 rounded-xl" : size === "sm" ? "h-7 w-7 rounded-md" : "h-8 w-8 rounded-lg";
  const glyph = size === "lg" ? "h-5 w-5" : size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span className={`flex shrink-0 items-center justify-center ${box} bg-primary/[0.08] text-primary`}>
      <Icon className={glyph} aria-hidden="true" />
    </span>
  );
}

// One number as its own white tile: a bold label, an icon chip, a big figure.
// With `href` the whole tile links to the page behind it; `sub` is an optional small line under the figure.
export function MetricTile({ label, value, icon, href, loading, sub }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 truncate text-[15px] font-bold tracking-tight text-base-content" title={label}>
          {label}
        </p>
        <IconChip icon={icon} size="sm" />
      </div>
      {loading ? (
        <div className="skeleton mt-3 h-7 w-12" />
      ) : (
        <p className="mt-3 text-2xl font-semibold leading-none tabular-nums text-base-content/80">{value}</p>
      )}
      {sub && !loading && <p className="mt-2 truncate text-xs text-base-content/60">{sub}</p>}
    </>
  );
  return href ? (
    <Link href={href} className={`group block p-5 ${SURFACE}`}>
      {body}
    </Link>
  ) : (
    <div className={`p-5 ${SURFACE}`}>{body}</div>
  );
}
