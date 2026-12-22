export const SUPABASE_STORAGE_FULL_MESSAGE =
  "Easeway storage is full. Delete unused report cards or old projects, then try again.";

export function isSupabaseStorageLimitError(error: unknown): boolean {
  if (!error) return false;

  const values: string[] = [];

  if (typeof error === "string") {
    values.push(error);
  } else if (typeof error === "object") {
    const details = error as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
      status?: unknown;
    };

    for (const value of [
      details.message,
      details.details,
      details.hint,
      details.code,
      details.status,
    ]) {
      if (typeof value === "string" || typeof value === "number") {
        values.push(String(value));
      }
    }
  } else if (error instanceof Error) {
    values.push(error.message);
  }

  const text = values.join(" ").toLowerCase();
  return [
    "no space left",
    "disk full",
    "database storage",
    "storage quota",
    "quota exceeded",
    "maximum database size",
    "database is full",
    "could not extend file",
    "entity too large",
    "413",
    "53100",
  ].some((pattern) => text.includes(pattern));
}

export function getSupabaseErrorMessage(error: unknown, fallback: string) {
  if (isSupabaseStorageLimitError(error)) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("easeway-storage-full"));
    }
    return SUPABASE_STORAGE_FULL_MESSAGE;
  }

  if (typeof error === "object" && error !== null && "message" in error) {
    const databaseError = error as {
      message?: string;
      details?: string;
      hint?: string;
      code?: string;
    };

    return [
      databaseError.message,
      databaseError.details,
      databaseError.hint ? `Hint: ${databaseError.hint}` : "",
      databaseError.code ? `Code: ${databaseError.code}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : fallback;
}
