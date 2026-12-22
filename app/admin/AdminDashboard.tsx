"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Database,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import { adminIdentity, isAdminUser } from "@/lib/admin";

type DashboardStats = {
  people: number;
  projects: number;
  authAccounts: number;
  databaseSizeMb: number;
  databaseLimitMb: number;
  databaseRemainingMb: number;
};

type TopTeacher = {
  user_id: string;
  email: string;
  name: string;
  project_count: number;
};

export default function AdminDashboard({ requestedId }: { requestedId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [topTeachers, setTopTeachers] = useState<TopTeacher[]>([]);
  const [email, setEmail] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshError, setRefreshError] = useState("");

  const refreshStats = async () => {
    if (refreshing) return;

    setRefreshing(true);
    setRefreshError("");
    try {
      const { data: rpcData, error: rpcError } =
        await supabase.rpc("get_admin_dashboard_stats");

      if (rpcError) throw rpcError;

      const rpcStats = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (!rpcStats) {
        throw new Error("Supabase did not return administrator database statistics.");
      }

      const databaseSizeBytes = Number(rpcStats.database_size_bytes ?? 0);
      const databaseLimit = Number(
        process.env.NEXT_PUBLIC_SUPABASE_DATABASE_LIMIT_MB ?? "500"
      );
      const databaseSizeMb = Number(
        (databaseSizeBytes / (1024 * 1024)).toFixed(2)
      );
      const databaseLimitMb = Number.isFinite(databaseLimit)
        ? databaseLimit
        : 500;

      setStats((previous) =>
        previous
          ? {
              ...previous,
              people: Number(rpcStats.people ?? previous.people),
              projects: Number(rpcStats.projects ?? previous.projects),
              authAccounts: Number(
                rpcStats.auth_accounts ?? previous.authAccounts
              ),
              databaseSizeMb,
              databaseLimitMb,
              databaseRemainingMb: Number(
                Math.max(0, databaseLimitMb - databaseSizeMb).toFixed(2)
              ),
            }
          : {
              people: Number(rpcStats.people ?? 0),
              projects: Number(rpcStats.projects ?? 0),
              authAccounts: Number(rpcStats.auth_accounts ?? 0),
              databaseSizeMb,
              databaseLimitMb,
              databaseRemainingMb: Number(
                Math.max(0, databaseLimitMb - databaseSizeMb).toFixed(2)
              ),
            }
      );
      if (Array.isArray(rpcStats.top_teachers)) {
        setTopTeachers(
          (rpcStats.top_teachers as TopTeacher[])
            .map((teacher) => ({
              ...teacher,
              project_count: Number(teacher.project_count ?? 0),
            }))
            .sort((a, b) => b.project_count - a.project_count)
            .slice(0, 10)
        );
      }
      setLastUpdated(new Date());
    } catch (refreshError) {
      setRefreshError(
        refreshError instanceof Error
          ? refreshError.message
          : "Unable to refresh database statistics."
      );
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (
        !requestedId ||
        requestedId !== adminIdentity.id
      ) {
        if (mounted) {
          setError("Invalid administrator link.");
          setLoading(false);
        }
        return;
      }

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          throw new Error("Please sign in to open the administrator dashboard.");
        }
        if (!isAdminUser(authData.user)) {
          throw new Error("This account is not authorized to view the administrator dashboard.");
        }

        if (mounted) setEmail(authData.user.email ?? adminIdentity.email);

        const { data: rpcData, error: rpcError } =
          await supabase.rpc("get_admin_dashboard_stats");

        if (rpcError) throw rpcError;

        const rpcStats = Array.isArray(rpcData) ? rpcData[0] : rpcData;
        if (!rpcStats) {
          throw new Error("Supabase did not return administrator database statistics.");
        }

        const projectCount = Number(rpcStats.projects ?? 0);
        const peopleCount = Number(rpcStats.people ?? 0);
        const authAccounts = Number(rpcStats.auth_accounts ?? 0);
        const databaseSizeBytes = Number(rpcStats.database_size_bytes ?? 0);
        const databaseLimit = Number(
          process.env.NEXT_PUBLIC_SUPABASE_DATABASE_LIMIT_MB ?? "500"
        );
        const databaseSizeMb = Number(
          (databaseSizeBytes / (1024 * 1024)).toFixed(2)
        );
        const databaseLimitMb = Number.isFinite(databaseLimit)
          ? databaseLimit
          : 500;
        const teachers = Array.isArray(rpcStats.top_teachers)
          ? rpcStats.top_teachers as TopTeacher[]
          : [];

        if (mounted) {
          setTopTeachers(
            teachers
              .map((teacher) => ({
                ...teacher,
                project_count: Number(teacher.project_count ?? 0),
              }))
              .sort((a, b) => b.project_count - a.project_count)
              .slice(0, 10)
          );
          setStats({
            people: peopleCount,
            projects: projectCount,
            authAccounts,
            databaseSizeMb,
            databaseLimitMb,
            databaseRemainingMb: Number(
              Math.max(0, databaseLimitMb - databaseSizeMb).toFixed(2)
            ),
          });
          setLastUpdated(new Date());
        }
      } catch (loadError) {
        if (mounted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load administrator information."
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [requestedId]);

  const signOut = async () => {
    await supabase.auth.signOut();
    router.replace("/");
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <Loader2 className="mx-auto animate-spin text-blue-700" size={34} />
          <p className="mt-3 text-sm font-medium text-slate-600">Verifying administrator access...</p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-6 text-center shadow-xl">
          <AlertCircle className="mx-auto text-red-600" size={32} />
          <h1 className="mt-3 text-xl font-bold text-slate-900">Administrator access denied</h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="mt-5 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white"
          >
            Return
          </button>
        </div>
      </main>
    );
  }

  const cards = [
    { label: "People / Students", value: stats?.people ?? 0, icon: Users, color: "bg-blue-50 text-blue-700" },
    { label: "Active Auth Accounts", value: stats?.authAccounts ?? 0, icon: ShieldCheck, color: "bg-violet-50 text-violet-700" },
    { label: "Projects", value: stats?.projects ?? 0, icon: UserRound, color: "bg-emerald-50 text-emerald-700" },
    { label: "Database Size", value: `${stats?.databaseSizeMb ?? 0} MB`, icon: Database, color: "bg-amber-50 text-amber-700" },
  ];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Easeway Control</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Administrator Dashboard</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshStats()}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                size={17}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-100"
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        </header>

        {refreshError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700"
          >
            {refreshError}
          </div>
        )}

        <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ label, value, icon: Icon, color }) => (
            <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}>
                <Icon size={21} />
              </div>
              <p className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>
              <p className="mt-1 text-2xl font-black text-slate-950">{value}</p>
            </article>
          ))}
        </section>

        <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
            <h2 className="text-lg font-bold text-slate-900">Top 10 Teachers by Projects</h2>
            <p className="mt-1 text-sm text-slate-500">
              Teachers ranked by the number of projects they have created.
            </p>
          </div>

          {topTeachers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-5 py-3 sm:px-6">Rank</th>
                    <th className="px-5 py-3">Teacher</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3 text-right sm:px-6">Projects</th>
                  </tr>
                </thead>
                <tbody>
                  {topTeachers.map((teacher, index) => (
                    <tr key={teacher.user_id || teacher.email || index} className="border-t border-slate-100">
                      <td className="px-5 py-3 text-sm font-bold text-slate-500 sm:px-6">#{index + 1}</td>
                      <td className="px-5 py-3 text-sm font-semibold text-slate-900">
                        {teacher.name || "Teacher"}
                      </td>
                      <td className="max-w-[260px] px-5 py-3 text-sm text-slate-500">
                        <span className="block truncate">{teacher.email || "Not available"}</span>
                      </td>
                      <td className="px-5 py-3 text-right text-sm font-black text-blue-700 sm:px-6">
                        {teacher.project_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              No teacher project activity is available.
            </div>
          )}
        </section>

        <section className="mt-5 grid gap-5 lg:grid-cols-[1fr_1.3fr]">
          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Administrator</h2>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center gap-3">
                <ShieldCheck size={17} className="text-blue-700" />
                <div><p className="text-xs text-slate-400">User ID</p><p className="break-all font-semibold text-slate-800">{adminIdentity.id}</p></div>
              </div>
              <div className="flex items-center gap-3">
                <Mail size={17} className="text-blue-700" />
                <div><p className="text-xs text-slate-400">Email</p><p className="font-semibold text-slate-800">{email}</p></div>
              </div>
              <div className="flex items-center gap-3">
                <UserRound size={17} className="text-blue-700" />
                <div><p className="text-xs text-slate-400">Provider</p><p className="font-semibold capitalize text-slate-800">{adminIdentity.provider}</p></div>
              </div>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Database Status</h2>
            <p className="mt-1 text-sm text-slate-500">
              Live database size reported directly by Supabase.
            </p>
            {lastUpdated && (
              <p className="mt-1 text-xs text-slate-400">
                Last updated: {lastUpdated.toLocaleTimeString()}
              </p>
            )}
            <div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{
                  width: `${Math.min(
                    100,
                    (((stats?.databaseSizeMb ?? 0) /
                      (stats?.databaseLimitMb ?? 500)) *
                      100)
                  )}%`,
                }}
              />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
              <div>
                <p className="text-xs text-slate-400">Used</p>
                <p className="font-bold text-slate-900">{stats?.databaseSizeMb ?? 0} MB</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Left</p>
                <p className="font-bold text-emerald-700">{stats?.databaseRemainingMb ?? 0} MB</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Limit</p>
                <p className="font-bold text-slate-900">{stats?.databaseLimitMb ?? 500} MB</p>
              </div>
            </div>
          </article>
        </section>
      </div>
    </main>
  );
}
