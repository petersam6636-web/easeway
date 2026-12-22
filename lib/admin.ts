export type AdminUser = {
  id: string;
  email?: string;
  app_metadata?: {
    provider?: string;
  };
};

export const adminIdentity = {
  id: process.env.NEXT_PUBLIC_ADMIN_USER_ID ?? "",
  email: (process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? "").toLowerCase(),
  provider: (process.env.NEXT_PUBLIC_ADMIN_PROVIDER ?? "google").toLowerCase(),
};

export function isAdminUser(user: AdminUser | null | undefined) {
  if (!user) return false;

  const email = String(user.email ?? "").trim().toLowerCase();
  const provider = String(
    user.app_metadata?.provider ?? ""
  ).trim().toLowerCase();

  return (
    String(user.id).trim() === adminIdentity.id &&
    email === adminIdentity.email &&
    (!provider || provider === adminIdentity.provider)
  );
}
