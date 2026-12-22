export function normalizeSubjectColumn(subject: unknown): string {
  const normalized = String(subject ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/-+/g, "_")
    .replace(/[^a-z0-9_/]/g, "_")
    .replace(/\//g, "_")
    .replace(/_+/g, "_");

  return normalized === "fante_twi" ? "fante_twi" : normalized;
}

export function subjectNamesMatch(left: unknown, right: unknown): boolean {
  return normalizeSubjectColumn(left) === normalizeSubjectColumn(right);
}
