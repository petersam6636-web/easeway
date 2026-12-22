export type GradingRow = {
  min: number;
  max: number;
  grade: string;
  description: string;
};

export type GradingMode = "standard" | "configured";

export const STANDARD_SECONDARY_GRADING: GradingRow[] = [
  { min: 80, max: 100, grade: "A", description: "EXCELLENT" },
  { min: 70, max: 79, grade: "B", description: "VERY GOOD" },
  { min: 60, max: 69, grade: "C", description: "GOOD" },
  { min: 45, max: 59, grade: "D", description: "CREDIT" },
  { min: 35, max: 44, grade: "E", description: "PASS" },
  { min: 0, max: 34, grade: "F", description: "FAIL" },
];

export const STANDARD_BASIC_GRADING: GradingRow[] = [
  { min: 80, max: 100, grade: "A", description: "Advanced" },
  { min: 75, max: 79, grade: "P", description: "Proficient" },
  { min: 70, max: 74, grade: "AP", description: "Approaching Proficiency" },
  { min: 65, max: 69, grade: "D", description: "Developing" },
  { min: 0, max: 64, grade: "B", description: "Beginning" },
];

export function parseGradingScale(value: unknown): GradingRow[] | null {
  if (!Array.isArray(value)) return null;

  const rows = value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      const min = Number(row.min);
      const max = Number(row.max);
      const grade = String(row.grade ?? "").trim();
      const description = String(row.description ?? "").trim();

      if (
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        min < 0 ||
        max > 100 ||
        min > max ||
        !grade ||
        !description
      ) {
        return null;
      }

      return { min, max, grade, description };
    })
    .filter((row): row is GradingRow => row !== null)
    .sort((a, b) => b.min - a.min);

  return rows.length > 0 ? rows : null;
}

export function getProjectGradingScale(project: {
  grading_mode?: unknown;
  grading_scale?: unknown;
  level?: unknown;
}): GradingRow[] {
  const configured = parseGradingScale(project.grading_scale);
  if (project.grading_mode === "configured" && configured) {
    return configured;
  }

  return String(project.level ?? "").trim().toLowerCase() ===
    "secondary school"
    ? STANDARD_SECONDARY_GRADING
    : STANDARD_BASIC_GRADING;
}

export function getGradeForMark(
  mark: number | null,
  scale: GradingRow[]
): GradingRow | null {
  if (mark === null || !Number.isFinite(mark)) return null;
  return scale.find((row) => mark >= row.min && mark <= row.max) ?? null;
}
