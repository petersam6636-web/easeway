export function normalizeSubjectColumn(subject: unknown): string {
  const normalized = String(subject ?? "")
    .trim()
    .toLowerCase();

  if (
    normalized === "fante/twi" ||
    normalized === "fante_twi" ||
    normalized === "fante twi" ||
    normalized === "fante-twi"
  ) {
    return "fante/twi";
  }

  return normalized
    .replace(/\s+/g, "_")
    .replace(/-+/g, "_")
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_");
}

export function subjectNamesMatch(left: unknown, right: unknown): boolean {
  return normalizeSubjectColumn(left) === normalizeSubjectColumn(right);
}
