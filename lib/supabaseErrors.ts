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
    "53100",
  ].some((pattern) => text.includes(pattern));
}

function extractErrorText(error: unknown): string {
  if (!error) return "";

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

  return values.join(" ").trim();
}

const TECHNICAL_ERROR_PATTERNS = [
  "supabase",
  "postgres",
  "database error",
  "pgrst",
  "sql",
  "schema cache",
  "relation ",
  "column ",
  "table ",
  "function ",
  "rpc",
  "syntax error",
  "typeerror",
  "referenceerror",
  "syntaxerror",
  "cannot read propert",
  "is not a function",
  "unexpected token",
  "invalid input",
  "invalid project method:",
  "undefined",
  "details:",
  "hint:",
  "code:",
  "uuid",
  "econn",
  "enotfound",
  "json",
  "http ",
  "status ",
  "42p01",
  "42703",
  "22p02",
  "23502",
];

function isTechnicalMessage(message: string): boolean {
  const lower = message.toLowerCase();
  if (!lower || lower.length > 220 || lower.includes("\n")) return true;
  return TECHNICAL_ERROR_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function getSupabaseErrorMessage(error: unknown, fallback: string) {
  const safeFallback =
    fallback ||
    "Something went wrong. Please refresh the page and try again.";

  if (isSupabaseStorageLimitError(error)) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("easeway-storage-full"));
    }
    return SUPABASE_STORAGE_FULL_MESSAGE;
  }

  const rawText = extractErrorText(error);
  const lower = rawText.toLowerCase();

  if (!rawText) {
    return safeFallback;
  }

  if (
    [
      "failed to fetch",
      "networkerror",
      "network request failed",
      "err_internet_disconnected",
      "load failed",
      "timeout",
      "timed out",
      "fetch failed",
      "network connection",
    ].some((pattern) => lower.includes(pattern))
  ) {
    return "We couldn't connect to the server. Please check your internet connection and try again.";
  }

  if (lower.includes("invalid login credentials")) {
    return "The email or password you entered is incorrect. Please check your details and try again.";
  }

  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address using the link sent to your inbox, then sign in again.";
  }

  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered")
  ) {
    return "An account with this email already exists. Please sign in or reset your password.";
  }

  if (
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("over_email_send_rate_limit") ||
    lower.includes("429")
  ) {
    return "Too many attempts right now. Please wait a minute and try again.";
  }

  if (
    lower.includes("weak password") ||
    lower.includes("password should be at least")
  ) {
    return "Please choose a password with at least 6 characters and try again.";
  }

  if (lower.includes("not configured")) {
    return "The service is temporarily unavailable. Please try again later or contact support.";
  }

  if (
    [
      "jwt expired",
      "invalid jwt",
      "session expired",
      "session is invalid",
      "not authenticated",
      "refresh token",
      "auth session missing",
      "permission denied",
      "row-level security",
      "42501",
      "401",
    ].some((pattern) => lower.includes(pattern))
  ) {
    return "Your session has expired or you don't have access to this action. Please sign in again and retry.";
  }

  if (
    ["23505", "duplicate key", "unique constraint"].some((pattern) =>
      lower.includes(pattern)
    )
  ) {
    return "This record already exists. Please check for duplicates and try again.";
  }

  if (["23503", "foreign key"].some((pattern) => lower.includes(pattern))) {
    return "Some linked project or student information is missing. Please go back, refresh the page, and try again.";
  }

  if (["pgrst116", "no rows"].some((pattern) => lower.includes(pattern))) {
    return "We couldn't find that information. Please refresh the page and check that the project still exists.";
  }

  // Extract only the primary message string when it is a plain, friendly app message.
  const primaryMessage =
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
      ? (error as { message: string }).message.trim()
      : error instanceof Error
        ? error.message.trim()
        : typeof error === "string"
          ? error.trim()
          : "";

  if (primaryMessage && !isTechnicalMessage(primaryMessage)) {
    return primaryMessage;
  }

  return safeFallback;
}
