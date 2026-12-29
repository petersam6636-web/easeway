"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  SUPABASE_STORAGE_FULL_MESSAGE,
  isSupabaseStorageLimitError,
} from "@/lib/supabaseErrors";

type ErrorFallbackProps = {
  error: unknown;
  retry: () => void;
};

export default function ErrorFallback({
  error,
  retry,
}: ErrorFallbackProps) {
  const storageLimitReached = isSupabaseStorageLimitError(error);

  useEffect(() => {
    console.error("Unhandled application error:", error);
  }, [error]);

  return (
    <main
      role="alert"
      style={{
        alignItems: "center",
        background: "#f8fafc",
        color: "#1e293b",
        display: "flex",
        justifyContent: "center",
        minHeight: "100vh",
        padding: "24px",
        textAlign: "center",
      }}
    >
      <div style={{ maxWidth: "440px" }}>
        <h1 style={{ fontSize: "24px", fontWeight: 700 }}>
          Something went wrong
        </h1>
        <p style={{ color: "#475569", lineHeight: 1.6, margin: "12px 0 24px" }}>
          {storageLimitReached
            ? SUPABASE_STORAGE_FULL_MESSAGE
            : "We couldn't load this page right now. Please check your internet connection and click Try again."}
        </p>
        <button
          onClick={retry}
          style={{
            background: "#1e3a8a",
            border: 0,
            borderRadius: "8px",
            color: "#fff",
            cursor: "pointer",
            font: "inherit",
            fontWeight: 600,
            marginRight: "12px",
            padding: "10px 16px",
          }}
          type="button"
        >
          Try again
        </button>
        <Link href="/" style={{ color: "#1e3a8a", fontWeight: 600 }}>
          Return to Easeway
        </Link>
      </div>
    </main>
  );
}
