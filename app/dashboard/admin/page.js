"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import DashboardShell from "@/components/layout/DashboardShell";
import { Briefcase, Megaphone, Shield } from "lucide-react";
import StatTile from "@/components/ui/StatTile";
import PageHeader from "@/components/ui/PageHeader";
import HiringQueueCard from "./components/HiringQueueCard";

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);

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
        <div className="p-4 md:p-6 max-w-7xl space-y-6">
          <PageHeader
            icon={Shield}
            title="Admin"
            description="Manage users and their roles. Change your own role to try another person's view."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <StatTile icon={Shield} label="Admins" value={roleCounts.admin} sub="Full system access" />
            <StatTile icon={Megaphone} label="Sales operators" value={roleCounts.sales_operator} sub="Campaigns and outreach" />
            <StatTile icon={Briefcase} label="Recruiters" value={roleCounts.recruiter} sub="Hiring pipelines" />
          </div>

          {error && (
            <div className="alert alert-error shadow-sm">
              <span>{error}</span>
            </div>
          )}

          <section className="bg-base-100 rounded-xl shadow-sm border border-base-300">
            <div className="px-4 py-3 border-b border-base-300 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-base-content">Users & roles</h2>
                <p className="text-xs text-base-content/60">
                  Update a user&apos;s role. Changes apply immediately to new requests.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              {loadingUsers ? (
                <div className="p-6 flex items-center justify-center">
                  <span className="loading loading-spinner loading-md text-primary" />
                </div>
              ) : users.length === 0 ? (
                <div className="p-6 text-sm text-base-content/60 text-center">
                  No users found yet.
                </div>
              ) : (
                <table className="table table-sm">
                  <thead>
                    <tr>
                      <th className="w-[40%]">User</th>
                      <th>Role</th>
                      <th>Subscription</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isSelf = session?.user?.id === u.id;
                      return (
                        <tr key={u.id} className={isSelf ? "bg-base-100" : ""}>
                          <td>
                            <div className="flex flex-col">
                              <span className="font-medium text-sm">
                                {u.name || "—"}
                                {isSelf && (
                                  <span className="ml-2 badge badge-xs badge-outline">
                                    You
                                  </span>
                                )}
                              </span>
                              <span className="text-xs text-base-content/60">
                                {u.email}
                              </span>
                            </div>
                          </td>
                          <td>
                            <select
                              className="select select-bordered select-xs"
                              value={u.role || "sales_operator"}
                              disabled={updatingId === u.id}
                              onChange={(e) =>
                                handleRoleChange(u.id, e.target.value)
                              }
                            >
                              <option value="admin">Admin</option>
                              <option value="sales_operator">Sales operator</option>
                              <option value="recruiter">Recruiter</option>
                            </select>
                          </td>
                          <td className="text-xs text-base-content/60">
                            {u.subscriptionStatus || "free"}
                          </td>
                          <td className="text-xs text-base-content/60">
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleDateString()
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <HiringQueueCard />
        </div>
    </DashboardShell>
  );
}
