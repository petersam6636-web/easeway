"use client";

import ErrorFallback from "@/component/ErrorFallback";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <ErrorFallback error={error} retry={retry} />
      </body>
    </html>
  );
}
