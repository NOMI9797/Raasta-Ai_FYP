"use client";

import { Loader2, Plus, Users, X } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON, TABLE_PANEL } from "@/components/ui/dashboard";
import { PLATFORM_LIST } from "@/libs/platforms/meta";

// Shared look of the three account panels (LinkedIn, Rozee.pk, Indeed), in the dashboard style
export const FIELD =
  "h-10 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 disabled:opacity-60 [[data-theme=reachly-dark]_&]:bg-base-200";
export const LABEL = "mb-1.5 block text-xs font-semibold text-base-content/60";
export const BTN = `${CONTROL} h-8 px-3 text-xs disabled:opacity-50`;
export const ICON_BTN =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-base-300 bg-base-100 text-base-content/70 transition-colors hover:border-primary/30 hover:text-primary disabled:opacity-50 [[data-theme=reachly-dark]_&]:bg-base-200";
export const ICON_BTN_DANGER = `${ICON_BTN} hover:!border-error/40 hover:!text-error`;
export const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";
export const MUTED_PILL = `${PILL} bg-base-200 text-base-content/65 [[data-theme=reachly-dark]_&]:bg-base-300`;
export { CONTROL_OFF, CONTROL_ON };

const META = Object.fromEntries(PLATFORM_LIST.map((p) => [p.id, p]));

// The platform's coloured square with its initials
export function PlatformMark({ id, size = "h-8 w-8 text-xs" }) {
  const p = META[id];
  return <span className={`inline-flex shrink-0 items-center justify-center rounded-lg font-bold text-white ${size} ${p?.accent || "bg-base-300"}`}>{p?.initials}</span>;
}

// The account's round initials (or picture), in the platform's colour
export function AccountAvatar({ id, text }) {
  const p = META[id];
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${p?.accent || "bg-base-300"}`} aria-hidden="true">
      {text}
    </span>
  );
}

// "Used today" as a number and a thin bar (amber near the limit, red at it)
export function UsageBar({ label, used = 0, limit = 0 }) {
  const share = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const tone = share >= 100 ? "bg-error" : share >= 80 ? "bg-warning" : "bg-primary";
  return (
    <div className="min-w-[8rem]">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        {label && <span className="text-base-content/55">{label}</span>}
        <span className="tabular-nums">
          <span className="font-semibold">{used}</span>
          <span className="text-base-content/50"> / {limit}</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

// On/off switch with its state in words
export function ActiveSwitch({ checked, onChange, disabled, label }) {
  return (
    <label className={`inline-flex items-center gap-2 ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}>
      <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={checked} disabled={disabled} onChange={onChange} aria-label={label} />
      <span className={`text-xs font-semibold ${checked ? "text-success" : "text-base-content/50"}`}>{checked ? "Active" : "Paused"}</span>
    </label>
  );
}

/** The panel around one platform's accounts: a header strip with the platform and the Add button, then the body. */
export function AccountsFrame({ platform, title, count, onAdd, addLabel = "Add account", children, below }) {
  return (
    <section className={TABLE_PANEL} aria-label={title}>
      <header className="flex flex-wrap items-center gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        <PlatformMark id={platform} size="h-7 w-7 text-[11px]" />
        <h2 className="text-sm font-bold tracking-tight">{title}</h2>
        {typeof count === "number" && <span className={MUTED_PILL}>{count}</span>}
        <button type="button" className={`${BTN} ${CONTROL_ON} ml-auto`} onClick={onAdd}>
          <Plus className="h-3.5 w-3.5" /> {addLabel}
        </button>
      </header>
      {children}
      {below}
    </section>
  );
}

export function AccountsLoading({ text }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-sm text-base-content/60">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      {text}
    </div>
  );
}

export function AccountsEmpty({ title, text, onAdd, addLabel }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-base-200 text-base-content/40 [[data-theme=reachly-dark]_&]:bg-base-300">
        <Users className="h-6 w-6" />
      </span>
      <p className="font-bold tracking-tight">{title}</p>
      {text && <p className="mt-1 max-w-md text-sm text-base-content/60">{text}</p>}
      <button type="button" className={`${BTN} ${CONTROL_ON} mt-4`} onClick={onAdd}>
        <Plus className="h-3.5 w-3.5" /> {addLabel}
      </button>
    </div>
  );
}

/** A dialog in the dashboard style: header with an optional platform mark, body, footer. */
export function Dialog({ platform, title, subtitle, onClose, closeDisabled, children, footer, wide = false, z = "z-50" }) {
  return (
    <div className={`fixed inset-0 ${z} flex items-center justify-center bg-black/50 p-4`} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl [[data-theme=reachly-dark]_&]:bg-base-200 ${wide ? "max-w-3xl" : "max-w-md"}`}>
        <div className="flex items-center gap-3 border-b border-base-300 px-5 py-4">
          {platform && <PlatformMark id={platform} />}
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-bold tracking-tight">{title}</h3>
            {subtitle && <p className="truncate text-xs text-base-content/60">{subtitle}</p>}
          </div>
          <button type="button" className={ICON_BTN} onClick={onClose} disabled={closeDisabled} aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-base-300 bg-base-200/30 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/10">{footer}</div>}
      </div>
    </div>
  );
}

// A one-line note inside a dialog (security notes and the like)
export function Note({ icon: Icon, tone = "success", children }) {
  const tones = { success: "border-success/20 bg-success/[0.07] text-success", info: "border-info/20 bg-info/[0.07] text-info" };
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 ${tones[tone]}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="text-xs leading-relaxed text-base-content/75">{children}</div>
    </div>
  );
}

// The little toast the LinkedIn and Rozee panels show (kept as their own, top right)
export function PanelToast({ toast, onClose }) {
  if (!toast.show) return null;
  const error = toast.type === "error";
  return (
    <div className="fixed right-4 top-4 z-[60]">
      <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${error ? "border-error/30 bg-error text-error-content" : "border-success/30 bg-success text-success-content"}`} role="status">
        <span>{toast.message}</span>
        <button type="button" className="rounded-md p-1 hover:bg-black/10" onClick={onClose} aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

// Step through the screenshots a sign-in attempt took
export function ScreenshotViewer({ title, shots, index, setIndex, onClose, showUrl = false, fallback }) {
  const shot = shots[index];
  return (
    <Dialog
      title={`${title} (${index + 1} / ${shots.length})`}
      subtitle={shot?.label}
      onClose={onClose}
      wide
      z="z-[55]"
      footer={
        <>
          <button type="button" className={`${BTN} ${CONTROL_OFF} mr-auto`} disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
            Prev
          </button>
          <button type="button" className={`${BTN} ${CONTROL_OFF}`} disabled={index === shots.length - 1} onClick={() => setIndex((i) => i + 1)}>
            Next
          </button>
        </>
      }
    >
      {showUrl && shot?.url && <p className="truncate font-mono text-xs text-base-content/60">{shot.url}</p>}
      <div className="flex min-h-[300px] items-center justify-center overflow-hidden rounded-xl border border-base-300 bg-base-200 [[data-theme=reachly-dark]_&]:bg-base-300/30">
        {shot?.dataUri ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot.dataUri} alt={shot.label} className="w-full object-contain" />
        ) : (
          <p className="text-sm text-base-content/50">{fallback ? fallback(shot) : "No screenshot"}</p>
        )}
      </div>
    </Dialog>
  );
}
