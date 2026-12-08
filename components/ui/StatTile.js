import Link from "next/link";

// One number with its label: the same tile on Home, Jobs, Candidates and Campaigns.
// `href` makes the whole tile a link; `loading` shows a skeleton in place of the number.
export default function StatTile({ icon: Icon, label, value, sub, tone = "", href, loading = false }) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-xs font-medium text-base-content/60">
        {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />} {label}
      </p>
      {loading ? (
        <div className="skeleton mt-1.5 h-7 w-12" />
      ) : (
        <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
      )}
      {loading ? <div className="skeleton mt-1.5 h-3 w-20" /> : sub ? <p className="truncate text-[11px] text-base-content/60">{sub}</p> : null}
    </>
  );
  const classes = "block rounded-xl border border-base-300 bg-base-100 px-4 py-3 shadow-sm";
  return href ? (
    <Link href={href} className={`${classes} transition hover:border-primary/40 hover:shadow-md`}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
