"use client";

import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import {
  User,
  Layers,
  Lock,
  Palette,
  Bell,
  CheckCheck,
  Plug,
  LogOut,
  Briefcase,
  TrendingUp,
  Sun,
  Moon,
  Check,
  Eye,
  EyeOff,
  ArrowRight,
  Info,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";
import { Panel } from "@/app/dashboard/analytics/components/parts";
import { DARK_THEME, LIGHT_THEME, getTheme, onThemeChange, setTheme } from "@/components/layout/theme";
import { getPresentation, onPresentationChange, setPresentation } from "@/components/layout/presentation";
import { markNotificationsRead, metaFor, notificationKeys, timeAgo, useNow } from "@/components/layout/notification-utils";

const MODES = [
  {
    id: "recruiter",
    label: "Recruiter",
    icon: Briefcase,
    description: "Jobs, AI screening, candidates and the hiring pipeline.",
  },
  {
    id: "sales",
    label: "Sales",
    icon: TrendingUp,
    description: "Campaigns, leads, LinkedIn outreach and the lead scraper.",
  },
];

const THEMES = [
  { id: LIGHT_THEME, label: "Light", icon: Sun },
  { id: DARK_THEME, label: "Dark", icon: Moon },
];

// Shared styles, the same as the other dashboard pages
const FIELD =
  "h-9 w-full rounded-lg border border-base-300 bg-base-100 px-3 text-sm outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 disabled:cursor-not-allowed disabled:bg-base-200/60 disabled:text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-200 [[data-theme=reachly-dark]_&]:disabled:bg-base-300/40";
const LABEL = "mb-1.5 block text-xs font-semibold text-base-content/60";
const HINT = "mt-1 block text-[11px] text-base-content/50";
const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";
const BTN = `${CONTROL} h-8 px-3 text-xs disabled:opacity-50`;
const FOOTER = "flex flex-wrap items-center justify-end gap-2 border-t border-base-300 bg-base-200/30 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/10";
const Spinner = () => <span className="loading loading-spinner loading-xs" />;

// A settings block: a panel with a tinted header strip (no description under the title)
function Section({ id, icon, title, action, children, footer }) {
  return (
    <Panel id={id} icon={icon} title={title} action={action} bodyClassName="">
      {children}
      {footer && <div className={FOOTER}>{footer}</div>}
    </Panel>
  );
}

async function sendJson(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function ProfileSection({ session, update }) {
  const savedName = session.user?.name || "";
  const [name, setName] = useState(savedName);
  const [saving, setSaving] = useState(false);
  const isAdmin = session.user?.role === "admin";
  const dirty = name.trim() !== savedName;

  useEffect(() => setName(savedName), [savedName]);

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setSaving(true);
    try {
      await sendJson("/api/user/profile", "PATCH", { name });
      await update();
      toast.success("Profile updated");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <Section
        icon={User}
        title="Profile"
        footer={
          <>
            {dirty && (
              <button type="button" className={`${BTN} ${CONTROL_OFF}`} onClick={() => setName(savedName)}>
                Cancel
              </button>
            )}
            <button type="submit" className={`${BTN} ${CONTROL_ON}`} disabled={!dirty || saving}>
              {saving && <Spinner />}
              Save profile
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-5 p-5 md:flex-row md:items-start">
          <div className="flex shrink-0 items-center gap-3 md:flex-col md:items-center md:gap-2 md:pt-1">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary" aria-hidden="true">
              {(savedName || session.user?.email || "?").charAt(0).toUpperCase()}
            </div>
            <span className={`${PILL} ${isAdmin ? "bg-warning/10 text-warning" : "bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>
              {isAdmin ? "Admin" : "Member"}
            </span>
          </div>
          <div className="grid flex-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL} htmlFor="settings-name">Full name</label>
              <input id="settings-name" className={FIELD} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
            </div>
            <div>
              <label className={LABEL} htmlFor="settings-email">Email</label>
              <input id="settings-email" className={FIELD} value={session.user?.email || ""} disabled aria-describedby="settings-email-hint" />
              <span id="settings-email-hint" className={HINT}>Contact support to change your sign-in email.</span>
            </div>
          </div>
        </div>
      </Section>
    </form>
  );
}

function WorkspacesSection({ session, update }) {
  const savedModes = Array.isArray(session.user?.modes) ? session.user.modes : [];
  const savedKey = [...savedModes].sort().join(",");
  const [modes, setModes] = useState(savedModes);
  const [saving, setSaving] = useState(false);
  const isAdmin = session.user?.role === "admin";
  const dirty = [...modes].sort().join(",") !== savedKey;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setModes(savedModes), [savedKey]);

  const toggle = (id) =>
    setModes((prev) => (prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]));

  const save = async () => {
    if (modes.length === 0) {
      toast.error("Keep at least one workspace enabled");
      return;
    }
    setSaving(true);
    try {
      await sendJson("/api/user/modes", "POST", { modes });
      await update();
      toast.success("Workspaces updated");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section
      icon={Layers}
      title="Workspaces"
      footer={
        <>
          {dirty && (
            <button type="button" className={`${BTN} ${CONTROL_OFF}`} onClick={() => setModes(savedModes)}>
              Cancel
            </button>
          )}
          <button type="button" className={`${BTN} ${CONTROL_ON}`} onClick={save} disabled={!dirty || saving}>
            {saving && <Spinner />}
            Save workspaces
          </button>
        </>
      }
    >
      <div className="divide-y divide-base-300">
        {MODES.map(({ id, label, icon: Icon, description }) => {
          const active = modes.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => toggle(id)}
              title={description}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-base-200/50 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20"
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${active ? "bg-primary text-primary-content" : "bg-base-200 text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300"}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="flex-1 text-sm font-semibold">{label}</span>
              <input type="checkbox" className="toggle toggle-primary toggle-sm pointer-events-none" checked={active} readOnly tabIndex={-1} aria-hidden="true" />
            </button>
          );
        })}
      </div>
      {isAdmin && (
        <p className="flex items-start gap-2 border-t border-base-300 px-5 py-2.5 text-[11px] text-base-content/55">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" /> As an admin you can open every workspace; these switches only control your sidebar.
        </p>
      )}
    </Section>
  );
}

function PasswordField({ id, label, value, onChange, autoComplete, show, hint }) {
  return (
    <div>
      <label className={LABEL} htmlFor={id}>{label}</label>
      <input
        id={id}
        type={show ? "text" : "password"}
        className={FIELD}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && <span id={`${id}-hint`} className={HINT}>{hint}</span>}
    </div>
  );
}

function SecuritySection({ session, update }) {
  const hasPassword = session.user?.hasPassword !== false;
  const empty = { current: "", next: "", confirm: "" };
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));

  const save = async (e) => {
    e.preventDefault();
    if (form.next.length < 8) {
      toast.error("New password must be at least 8 characters long");
      return;
    }
    if (form.next !== form.confirm) {
      toast.error("New passwords don't match");
      return;
    }
    setSaving(true);
    try {
      await sendJson("/api/user/password", "POST", {
        currentPassword: form.current,
        newPassword: form.next,
      });
      setForm(empty);
      await update();
      toast.success(hasPassword ? "Password changed" : "Password set");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <Section
        icon={Lock}
        title={hasPassword ? "Password" : "Set a password"}
        footer={
          <>
            <button type="button" className={`${BTN} ${CONTROL_OFF} mr-auto`} onClick={() => setShow((s) => !s)}>
              {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {show ? "Hide passwords" : "Show passwords"}
            </button>
            <button type="submit" className={`${BTN} ${CONTROL_ON}`} disabled={saving || !form.next || !form.confirm || (hasPassword && !form.current)}>
              {saving && <Spinner />}
              {hasPassword ? "Change password" : "Set password"}
            </button>
          </>
        }
      >
        {!hasPassword && (
          <p className="flex items-center gap-2 border-b border-info/20 bg-info/[0.06] px-5 py-2.5 text-xs text-base-content/75">
            <Info className="h-3.5 w-3.5 shrink-0 text-info" aria-hidden="true" /> You signed up with Google. Add a password to also sign in with your email.
          </p>
        )}
        <div className={`grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 ${hasPassword ? "lg:grid-cols-3" : ""}`}>
          {hasPassword && (
            <PasswordField id="settings-current-password" label="Current password" value={form.current} onChange={set("current")} autoComplete="current-password" show={show} />
          )}
          <PasswordField id="settings-new-password" label="New password" value={form.next} onChange={set("next")} autoComplete="new-password" show={show} hint="At least 8 characters" />
          <PasswordField id="settings-confirm-password" label="Confirm new password" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" show={show} />
        </div>
      </Section>
    </form>
  );
}

function AppearanceSection() {
  const [theme, setThemeState] = useState(LIGHT_THEME);
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    setThemeState(getTheme());
    return onThemeChange(setThemeState);
  }, []);

  useEffect(() => {
    setPresenting(getPresentation());
    return onPresentationChange(setPresenting);
  }, []);

  return (
    <Section icon={Palette} title="Appearance">
      <div className="space-y-4 p-5">
        <div>
          <p className={LABEL}>Theme</p>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-base-300 bg-base-200/60 p-1 [[data-theme=reachly-dark]_&]:bg-base-300/30" role="radiogroup" aria-label="Theme">
            {THEMES.map(({ id, label, icon: Icon }) => {
              const active = theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTheme(id)}
                  className={`flex h-8 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${active ? "bg-base-100 text-primary shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"}`}
                >
                  <Icon className="h-4 w-4" /> {label}
                  {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-3" title="Bigger text and stronger contrast for a projector or a shared screen.">
          <span className="flex-1 text-sm font-semibold">Presentation mode</span>
          <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={presenting} onChange={(e) => setPresentation(e.target.checked)} />
        </label>
      </div>
    </Section>
  );
}

const NOTIFICATION_PAGE_SIZE = 15;

const NOTIFICATION_EVENTS = [
  "Someone applies to one of your jobs",
  "AI screening finishes for a job",
  "An interview is evaluated",
  "An agent run finishes, fails or needs your approval",
];

function NotificationsSection() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const now = useNow();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const query = useInfiniteQuery({
    queryKey: notificationKeys.history(unreadOnly),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ limit: String(NOTIFICATION_PAGE_SIZE), offset: String(pageParam) });
      if (unreadOnly) params.set("unread", "1");
      const res = await fetch(`/api/notifications?${params}`);
      if (!res.ok) throw new Error("Couldn't load notifications");
      return res.json();
    },
    // Next page starts after everything loaded so far
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.reduce((n, page) => n + page.notifications.length, 0) : undefined,
    refetchInterval: 30 * 1000,
  });

  const mark = useMutation({
    mutationFn: markNotificationsRead,
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
    onError: (err) => toast.error(err.message),
  });

  // New notifications can shift the pages while you scroll: keep each one once
  const seen = new Set();
  const items = (query.data?.pages || [])
    .flatMap((page) => page.notifications)
    .filter((n) => !seen.has(n.id) && seen.add(n.id));
  const unread = query.data?.pages?.[0]?.unread ?? 0;

  const open = (item) => {
    if (!item.readAt) mark.mutate([item.id]);
    if (item.link) router.push(item.link);
  };

  const SEG = (on) => `flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${on ? "bg-base-100 text-primary shadow-sm [[data-theme=reachly-dark]_&]:bg-base-200" : "text-base-content/60 hover:text-base-content"}`;

  return (
    <Section
      id="notifications"
      icon={Bell}
      title="Notifications"
      action={
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-base-300 bg-base-200/60 p-0.5 [[data-theme=reachly-dark]_&]:bg-base-300/30" role="tablist" aria-label="Filter notifications">
            <button role="tab" aria-selected={!unreadOnly} className={SEG(!unreadOnly)} onClick={() => setUnreadOnly(false)}>
              All
            </button>
            <button role="tab" aria-selected={unreadOnly} className={SEG(unreadOnly)} onClick={() => setUnreadOnly(true)}>
              Unread
              {unread > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-content">{unread}</span>}
            </button>
          </div>
          <button
            className={`${BTN} ${CONTROL_OFF}`}
            onClick={() => mark.mutate(undefined, { onSuccess: ({ updated }) => toast.success(updated ? `Marked ${updated} as read` : "You're all caught up") })}
            disabled={unread === 0 || mark.isPending}
          >
            {mark.isPending ? <Spinner /> : <CheckCheck className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Mark all as read</span>
          </button>
        </div>
      }
    >
      {query.isLoading ? (
        <div className="flex justify-center p-10">
          <span className="loading loading-spinner loading-md text-primary" />
        </div>
      ) : query.isError ? (
        <div className="p-8 text-center">
          <p className="text-sm text-error">Couldn&apos;t load notifications.</p>
          <button className={`${BTN} ${CONTROL_OFF} mt-3`} onClick={() => query.refetch()}>Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center">
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-base-200 text-base-content/40 [[data-theme=reachly-dark]_&]:bg-base-300">
            <Bell className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold">{unreadOnly ? "Nothing unread" : "No notifications yet"}</p>
          <p className="mt-1 text-xs text-base-content/60">
            {unreadOnly ? "You've seen everything." : "Applications, screening results, interviews and agent updates will show up here."}
          </p>
        </div>
      ) : (
        <ul className="max-h-[30rem] divide-y divide-base-300 overflow-y-auto">
          {items.map((item) => {
            const { icon: Icon, tone, label } = metaFor(item.type);
            return (
              <li key={item.id}>
                <button
                  className={`flex w-full gap-3 px-5 py-3 text-left transition-colors hover:bg-base-200/60 [[data-theme=reachly-dark]_&]:hover:bg-base-300/20 ${item.readAt ? "" : "bg-primary/[0.04]"}`}
                  onClick={() => open(item)}
                >
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-3">
                      <span className={`text-sm ${item.readAt ? "text-base-content/85" : "font-semibold"}`}>{item.title}</span>
                      <span className="mt-0.5 flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] text-base-content/50">
                        {!item.readAt && <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-label="Unread" />}
                        {timeAgo(item.createdAt, now)}
                      </span>
                    </span>
                    {item.body && <span className="mt-0.5 block text-xs text-base-content/60">{item.body}</span>}
                    <span className={`${PILL} mt-1.5 bg-base-200 text-base-content/65 [[data-theme=reachly-dark]_&]:bg-base-300`}>{label}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {query.hasNextPage && (
        <button
          className="flex h-10 w-full items-center justify-center gap-2 border-t border-base-300 text-xs font-semibold text-base-content/70 transition-colors hover:bg-base-200/60 hover:text-primary"
          onClick={() => query.fetchNextPage()}
          disabled={query.isFetchingNextPage}
        >
          {query.isFetchingNextPage && <Spinner />}
          Load older notifications
        </button>
      )}
      <div className="border-t border-base-300 bg-base-200/30 px-5 py-3 [[data-theme=reachly-dark]_&]:bg-base-300/10">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-base-content/50">You are notified when</p>
        <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-base-content/70 sm:grid-cols-2">
          {NOTIFICATION_EVENTS.map((event) => (
            <li key={event} className="flex items-center gap-1.5">
              <Check className="h-3 w-3 shrink-0 text-success" /> {event}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  const { data: session, status, update } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") return;
    if (!session) router.push("/signin");
  }, [session, status, router]);

  // Open at a section when the link has one (e.g. /dashboard/settings#notifications from the bell).
  // The page only renders its sections once the session is known, so wait for it.
  const ready = status !== "loading" && Boolean(session);
  useEffect(() => {
    if (!ready || !window.location.hash) return;
    document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [ready]);

  return (
    <DashboardShell title="Settings" activeSection="settings">
      {status === "loading" || !session ? (
        <div className="flex items-center justify-center py-24">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      ) : (
        <div className="w-full p-4 md:p-6">
          {/* Your account on the left, preferences on the right on wide screens */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-3">
            <div className="space-y-5 xl:col-span-2">
              <ProfileSection session={session} update={update} />
              <SecuritySection session={session} update={update} />
              <NotificationsSection />
            </div>

            <div className="space-y-5">
              <AppearanceSection />
              <WorkspacesSection session={session} update={update} />

              <Section icon={Plug} title="Account">
                <ul className="divide-y divide-base-300">
                  <li className="flex items-center gap-3 px-5 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Connected platforms</span>
                      <span className="block truncate text-xs text-base-content/55">LinkedIn and Rozee.pk</span>
                    </span>
                    <Link href="/dashboard/platforms" className={`${BTN} ${CONTROL_OFF}`}>
                      Manage <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                  <li className="flex items-center gap-3 px-5 py-3.5">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Session</span>
                      <span className="block truncate text-xs text-base-content/55" title={session.user?.email}>Signed in as {session.user?.email}</span>
                    </span>
                    <button className={`${BTN} border-base-300 bg-base-100 text-error hover:border-error/40 hover:bg-error/[0.06] [[data-theme=reachly-dark]_&]:bg-base-200`} onClick={() => signOut({ callbackUrl: "/" })}>
                      <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                  </li>
                </ul>
              </Section>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
