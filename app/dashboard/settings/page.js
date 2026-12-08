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
  Settings,
} from "lucide-react";
import DashboardShell from "@/components/layout/DashboardShell";
import PageHeader from "@/components/ui/PageHeader";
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

function Section({ id, icon: Icon, title, description, children }) {
  return (
    <section id={id} className="card bg-base-100 border border-base-300 scroll-mt-6">
      <div className="card-body p-5 gap-4">
        <div>
          <h2 className="card-title text-base flex items-center gap-2">
            <Icon className="h-4 w-4 text-primary" /> {title}
          </h2>
          {description && <p className="text-sm text-base-content/60 mt-1">{description}</p>}
        </div>
        {children}
      </div>
    </section>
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
    <Section icon={User} title="Profile" description="How you appear across Raasta-AI.">
      <form onSubmit={save} className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center text-lg font-bold shrink-0">
            {(savedName || session.user?.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="font-semibold truncate">{savedName || "—"}</p>
            <p className="text-sm text-base-content/60 truncate">{session.user?.email}</p>
            <span className={`badge badge-sm mt-1 ${isAdmin ? "badge-warning" : "badge-ghost"}`}>
              {isAdmin ? "Admin" : "Member"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-x-4 gap-y-2 items-start">
          <div className="form-control">
            <label className="label pt-0" htmlFor="settings-name">
              <span className="label-text font-medium">Full name</span>
            </label>
            <input
              id="settings-name"
              className="input input-bordered input-sm w-full"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoComplete="name"
            />
          </div>
          <div className="form-control">
            <label className="label pt-0" htmlFor="settings-email">
              <span className="label-text font-medium">Email</span>
            </label>
            <input
              id="settings-email"
              className="input input-bordered input-sm w-full"
              value={session.user?.email || ""}
              disabled
              aria-describedby="settings-email-hint"
            />
            <label className="label">
              <span id="settings-email-hint" className="label-text-alt text-base-content/60">
                Contact support to change your sign-in email.
              </span>
            </label>
          </div>
          {/* Aligned with the inputs (below their labels) on desktop */}
          <div className="flex justify-end gap-2 md:pt-9">
            {dirty && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setName(savedName)}>
                Cancel
              </button>
            )}
            <button type="submit" className="btn btn-primary btn-sm" disabled={!dirty || saving}>
              {saving && <span className="loading loading-spinner loading-xs" />}
              Save profile
            </button>
          </div>
        </div>
      </form>
    </Section>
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
      description="Choose which parts of Raasta-AI appear in your sidebar."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {MODES.map(({ id, label, icon: Icon, description }) => {
          const active = modes.includes(id);
          return (
            <button
              key={id}
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => toggle(id)}
              className={`p-4 rounded-xl border-2 text-left transition-all flex gap-3 ${
                active ? "border-primary bg-primary/5" : "border-base-300 hover:border-base-content/30"
              }`}
            >
              <span className={`p-2 rounded-lg h-fit ${active ? "bg-primary text-primary-content" : "bg-base-200"}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{label}</span>
                  <input
                    type="checkbox"
                    className="toggle toggle-primary toggle-sm pointer-events-none"
                    checked={active}
                    readOnly
                    tabIndex={-1}
                    aria-hidden="true"
                  />
                </span>
                <span className="block text-xs text-base-content/60 mt-1">{description}</span>
              </span>
            </button>
          );
        })}
      </div>
      {isAdmin && (
        <p className="text-xs text-base-content/60">
          As an admin you can open every workspace; these switches only control your sidebar.
        </p>
      )}
      <div className="flex justify-end gap-2">
        {dirty && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModes(savedModes)}>
            Cancel
          </button>
        )}
        <button className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || saving}>
          {saving && <span className="loading loading-spinner loading-xs" />}
          Save workspaces
        </button>
      </div>
    </Section>
  );
}

function PasswordField({ id, label, value, onChange, autoComplete, show, hint }) {
  return (
    <div className="form-control">
      <label className="label pt-0" htmlFor={id}>
        <span className="label-text font-medium">{label}</span>
      </label>
      <input
        id={id}
        type={show ? "text" : "password"}
        className="input input-bordered input-sm w-full"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
      {hint && (
        <label className="label">
          <span id={`${id}-hint`} className="label-text-alt text-base-content/60">{hint}</span>
        </label>
      )}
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
    <Section
      icon={Lock}
      title={hasPassword ? "Change password" : "Set a password"}
      description={
        hasPassword
          ? "Use at least 8 characters. You'll stay signed in on this device."
          : "You signed up with Google. Add a password to also sign in with your email."
      }
    >
      <form onSubmit={save} className="space-y-2">
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${hasPassword ? "lg:grid-cols-3" : ""} gap-x-4 items-start`}>
          {hasPassword && (
            <PasswordField
              id="settings-current-password"
              label="Current password"
              value={form.current}
              onChange={set("current")}
              autoComplete="current-password"
              show={show}
            />
          )}
          <PasswordField
            id="settings-new-password"
            label="New password"
            value={form.next}
            onChange={set("next")}
            autoComplete="new-password"
            show={show}
            hint="At least 8 characters"
          />
          <PasswordField
            id="settings-confirm-password"
            label="Confirm new password"
            value={form.confirm}
            onChange={set("confirm")}
            autoComplete="new-password"
            show={show}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button type="button" className="btn btn-ghost btn-sm gap-1" onClick={() => setShow((s) => !s)}>
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {show ? "Hide passwords" : "Show passwords"}
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={saving || !form.next || !form.confirm || (hasPassword && !form.current)}
          >
            {saving && <span className="loading loading-spinner loading-xs" />}
            {hasPassword ? "Change password" : "Set password"}
          </button>
        </div>
      </form>
    </Section>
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
    <Section icon={Palette} title="Appearance" description="Saved on this device.">
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Theme">
        {THEMES.map(({ id, label, icon: Icon }) => {
          const active = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(id)}
              className={`p-3 rounded-xl border-2 flex items-center gap-2 transition-all ${
                active ? "border-primary bg-primary/5" : "border-base-300 hover:border-base-content/30"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="font-medium flex-1 text-left">{label}</span>
              {active && <Check className="h-4 w-4 text-primary" />}
            </button>
          );
        })}
      </div>
      <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-base-300 p-3">
        <input
          type="checkbox"
          className="toggle toggle-primary toggle-sm mt-0.5"
          checked={presenting}
          onChange={(e) => setPresentation(e.target.checked)}
        />
        <span className="min-w-0">
          <span className="block font-medium">Presentation mode</span>
          <span className="block text-xs text-base-content/60">Bigger text and stronger contrast for a projector or a shared screen.</span>
        </span>
      </label>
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

  return (
    <Section
      id="notifications"
      icon={Bell}
      title="Notifications"
      description="What happened in your account. The same list is in the bell at the top of every page."
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="tabs tabs-boxed tabs-sm" role="tablist" aria-label="Filter notifications">
          <button role="tab" aria-selected={!unreadOnly} className={`tab ${unreadOnly ? "" : "tab-active"}`} onClick={() => setUnreadOnly(false)}>
            All
          </button>
          <button role="tab" aria-selected={unreadOnly} className={`tab gap-1.5 ${unreadOnly ? "tab-active" : ""}`} onClick={() => setUnreadOnly(true)}>
            Unread
            {unread > 0 && <span className="badge badge-primary badge-xs">{unread}</span>}
          </button>
        </div>
        <button
          className="btn btn-outline btn-sm gap-1"
          onClick={() => mark.mutate(undefined, { onSuccess: ({ updated }) => toast.success(updated ? `Marked ${updated} as read` : "You're all caught up") })}
          disabled={unread === 0 || mark.isPending}
        >
          {mark.isPending ? <span className="loading loading-spinner loading-xs" /> : <CheckCheck className="h-4 w-4" />}
          Mark all as read
        </button>
      </div>

      <div className="border border-base-300 rounded-xl overflow-hidden">
        {query.isLoading ? (
          <div className="p-8 flex justify-center">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : query.isError ? (
          <div className="p-6 text-center">
            <p className="text-sm text-error">Couldn&apos;t load notifications.</p>
            <button className="btn btn-ghost btn-sm mt-2" onClick={() => query.refetch()}>Try again</button>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <Bell className="h-8 w-8 text-base-content/20 mx-auto mb-2" />
            <p className="text-sm font-medium">{unreadOnly ? "Nothing unread" : "No notifications yet"}</p>
            <p className="text-xs text-base-content/60 mt-1">
              {unreadOnly ? "You've seen everything." : "Applications, screening results, interviews and agent updates will show up here."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-base-300 max-h-[28rem] overflow-y-auto">
            {items.map((item) => {
              const { icon: Icon, tone, label } = metaFor(item.type);
              return (
                <li key={item.id}>
                  <button
                    className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-base-200 transition-colors ${item.readAt ? "" : "bg-primary/5"}`}
                    onClick={() => open(item)}
                  >
                    <span className={`p-2 rounded-lg h-fit ${tone}`}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-start justify-between gap-2">
                        <span className={`text-sm ${item.readAt ? "" : "font-semibold"}`}>{item.title}</span>
                        <span className="text-[11px] text-base-content/50 whitespace-nowrap mt-0.5">{timeAgo(item.createdAt, now)}</span>
                      </span>
                      {item.body && <span className="block text-xs text-base-content/60 mt-0.5">{item.body}</span>}
                      <span className="flex items-center gap-2 mt-1.5">
                        <span className="badge badge-ghost badge-sm">{label}</span>
                        {!item.readAt && (
                          <span className="flex items-center gap-1 text-[11px] text-primary">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Unread
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {query.hasNextPage && (
          <button className="btn btn-ghost btn-sm w-full rounded-none border-t border-base-300" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage && <span className="loading loading-spinner loading-xs" />}
            Load older notifications
          </button>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-base-content/70 mb-1.5">You are notified when</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-base-content/70">
          {NOTIFICATION_EVENTS.map((event) => (
            <li key={event} className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-success shrink-0" /> {event}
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
        <div className="p-4 md:p-6 space-y-6 max-w-7xl">
          <PageHeader icon={Settings} title="Settings" description="Your profile, workspaces, notifications, security and appearance." />

          {/* Account settings on the left, preferences on the right on wide screens */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
            <div className="xl:col-span-2 space-y-6">
              <ProfileSection session={session} update={update} />
              <NotificationsSection />
              <WorkspacesSection session={session} update={update} />
              <SecuritySection session={session} update={update} />
            </div>

            <div className="space-y-6">
              <AppearanceSection />

              <Section
                icon={Plug}
                title="Connected platforms"
                description="Connect or disconnect your LinkedIn and Rozee.pk accounts."
              >
                <div>
                  <Link href="/dashboard/platforms" className="btn btn-outline btn-sm">
                    Manage platforms
                  </Link>
                </div>
              </Section>

              <Section icon={LogOut} title="Session" description={`Signed in as ${session.user?.email}.`}>
                <div>
                  <button className="btn btn-outline btn-error btn-sm gap-2" onClick={() => signOut({ callbackUrl: "/" })}>
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              </Section>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
