"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import DashboardShell from "@/components/layout/DashboardShell";
import { Briefcase, Megaphone, Search, Shield, Users } from "lucide-react";
import { MetricTile, SELECT, TABLE_HEAD_ROW, TABLE_ROW } from "@/components/ui/dashboard";
import { Panel } from "@/app/dashboard/analytics/components/parts";
import HiringQueueCard from "./components/HiringQueueCard";

const PILL = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold";
const ROLE_TONE = {
  admin: "bg-warning/10 text-warning",
  sales_operator: "bg-info/10 text-info",
  recruiter: "bg-primary/10 text-primary",
};

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (status === "loading") return;
    if (!session) {
      router.push("/");
      return;
    }
    if (session.user?.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [session, status, router]);

  useEffect(() => {
    if (!session || session.user?.role !== "admin") return;

    const fetchUsers = async () => {
      try {
        setLoadingUsers(true);
        setError("");
        const res = await fetch("/api/admin/users");
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load users");
        }
        setUsers(data.users || []);
      } catch (err) {
        setError(err.message || "Failed to load users");
      } finally {
        setLoadingUsers(false);
      }
    };

    fetchUsers();
  }, [session]);

  const roleCounts = useMemo(() => {
    const counts = { admin: 0, sales_operator: 0, recruiter: 0 };
    for (const user of users) {
      if (user.role && counts[user.role] !== undefined) {
        counts[user.role] += 1;
      }
    }
    return counts;
  }, [users]);

  // Search by name or email (on screen only)
  const shownUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => `${u.name || ""} ${u.email || ""}`.toLowerCase().includes(q));
  }, [users, search]);

  const handleRoleChange = async (userId, newRole) => {
    if (!newRole) return;
    setError("");

    try {
      setUpdatingId(userId);
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId, role: newRole }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update role");
      }

      setUsers((prev) =>
        prev.map((u) => (u.id === data.user.id ? { ...u, role: data.user.role } : u))
      );

      toast.success("Role updated successfully");
    } catch (err) {
      setError(err.message || "Failed to update role");
      toast.error("Failed to update role");
    } finally {
      setUpdatingId(null);
    }
  };

  if (status === "loading") {
    return (
      <DashboardShell title="Admin" activeSection="admin">
        <div className="flex justify-center py-20">
          <div className="loading loading-spinner loading-lg text-primary"></div>
        </div>
      </DashboardShell>
    );
  }

  if (!session || session.user?.role !== "admin") return null;

  return (
    <DashboardShell title="Admin" activeSection="admin">
      <div className="w-full space-y-5 p-4 md:p-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricTile icon={Users} label="Users" value={users.length} loading={loadingUsers} />
          <MetricTile icon={Shield} label="Admins" value={roleCounts.admin} loading={loadingUsers} />
          <MetricTile icon={Megaphone} label="Sales operators" value={roleCounts.sales_operator} loading={loadingUsers} />
          <MetricTile icon={Briefcase} label="Recruiters" value={roleCounts.recruiter} loading={loadingUsers} />
        </div>

        {error && (
          <div role="alert" className="rounded-2xl border border-error/30 bg-error/[0.06] px-5 py-3 text-sm text-error">{error}</div>
        )}

        <Panel
          title="Users & roles"
          icon={Users}
          bodyClassName=""
          action={
            <label className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-base-content/40" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email"
                aria-label="Search users"
                className="h-8 w-60 rounded-lg border border-base-300 bg-base-100 pl-8 pr-3 text-xs outline-none transition-colors placeholder:text-base-content/40 focus:border-primary/50 [[data-theme=reachly-dark]_&]:bg-base-200"
              />
            </label>
          }
        >
          {loadingUsers ? (
            <div className="flex justify-center p-10">
              <span className="loading loading-spinner loading-md text-primary" />
            </div>
          ) : users.length === 0 ? (
            <p className="p-10 text-center text-sm text-base-content/60">No users found yet.</p>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="table table-sm [&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_th:first-child]:pl-5 [&_th:last-child]:pr-5">
                <thead className="sticky top-0 z-10">
                  <tr className={TABLE_HEAD_ROW}>
                    <th className="w-[42%]">User</th>
                    <th>Role</th>
                    <th>Subscription</th>
                    <th className="text-right">Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {shownUsers.length === 0 && (
                    <tr><td colSpan={4} className="py-6 text-center text-sm text-base-content/60">No match.</td></tr>
                  )}
                  {shownUsers.map((u) => {
                    const isSelf = session?.user?.id === u.id;
                    const role = u.role || "sales_operator";
                    return (
                      <tr key={u.id} className={`${TABLE_ROW} ${isSelf ? "bg-primary/[0.03]" : ""}`}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${ROLE_TONE[role] || "bg-base-200"}`} aria-hidden="true">
                              {(u.name || u.email || "?").charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <p className="flex items-center gap-2 truncate text-sm font-semibold">
                                <span className="truncate">{u.name || "—"}</span>
                                {isSelf && <span className={`${PILL} bg-primary/10 text-primary`}>You</span>}
                              </p>
                              <p className="truncate text-xs text-base-content/60">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <select
                              className={`${SELECT} h-8 min-h-8 w-40 text-xs`}
                              value={role}
                              disabled={updatingId === u.id}
                              onChange={(e) => handleRoleChange(u.id, e.target.value)}
                              aria-label={`Role of ${u.name || u.email}`}
                            >
                              <option value="admin">Admin</option>
                              <option value="sales_operator">Sales operator</option>
                              <option value="recruiter">Recruiter</option>
                            </select>
                            {updatingId === u.id && <span className="loading loading-spinner loading-xs text-primary" />}
                          </div>
                        </td>
                        <td>
                          <span className={`${PILL} capitalize bg-base-200 text-base-content/70 [[data-theme=reachly-dark]_&]:bg-base-300`}>{u.subscriptionStatus || "free"}</span>
                        </td>
                        <td className="whitespace-nowrap text-right text-xs tabular-nums text-base-content/60">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <HiringQueueCard />
      </div>
    </DashboardShell>
  );
}
