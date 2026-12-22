import AdminDashboard from "./AdminDashboard";

export default async function AdminPage({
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
