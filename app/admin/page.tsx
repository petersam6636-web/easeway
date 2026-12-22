import AdminDashboard from "./AdminDashboard";
import { Loader2 } from "lucide-react";
import { Suspense } from "react";

async function AdminContent({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  const params = await searchParams;
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  return (
    <AdminDashboard
      requestedId={typeof id === "string" ? id : ""}
    />
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="text-center">
            <Loader2 className="mx-auto animate-spin text-blue-700" size={34} />
            <p className="mt-3 text-sm font-medium text-slate-600">
              Loading administrator dashboard...
            </p>
          </div>
        </main>
      }
    >
      <AdminContent searchParams={searchParams} />
    </Suspense>
  );
}
