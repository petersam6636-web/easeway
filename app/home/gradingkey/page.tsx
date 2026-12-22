"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  GraduationCap,
  Plus,
  School,
  Trash2,
} from "lucide-react";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";
import {
  STANDARD_BASIC_GRADING,
  STANDARD_SECONDARY_GRADING,
  type GradingRow,
} from "@/lib/grading";

export default function GradingKeyPage() {
  const router = useRouter();
  const { projectId, projectMethod } = useApp();
  const [choice, setChoice] = useState<"standard" | "configured" | null>(null);
  const [level, setLevel] = useState("Basic School");
  const [rows, setRows] = useState<GradingRow[]>(
    STANDARD_BASIC_GRADING.map((row) => ({ ...row }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!projectId) {
      setError("Project information is missing. Please create the project again.");
      return;
    }

    void (async () => {
      try {
        const { data, error: loadError } = await supabase
          .from("projects")
          .select("level, method, grading_mode, grading_scale")
          .eq("id", projectId)
          .maybeSingle();

        if (loadError) throw loadError;
        if (!data) return;

        const projectLevel =
          String(data.level ?? "").trim().toLowerCase() === "secondary school"
            ? "Secondary school"
            : "Basic School";
        setLevel(projectLevel);

        const mode =
          data.grading_mode === "configured" ? "configured" : "standard";
        setChoice(mode);

        if (mode === "configured" && Array.isArray(data.grading_scale)) {
          setRows(
            data.grading_scale.map((row: GradingRow) => ({
              min: Number(row.min),
              max: Number(row.max),
              grade: String(row.grade),
              description: String(row.description),
            }))
          );
        } else {
          setRows(
            (projectLevel === "Secondary school"
              ? STANDARD_SECONDARY_GRADING
              : STANDARD_BASIC_GRADING
            ).map((row) => ({ ...row }))
          );
        }
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load project grading settings."
        );
      }
    })();
  }, [projectId]);

  const updateRow = (
    index: number,
    field: keyof GradingRow,
    value: string | number
  ) => {
    setRows((current) =>
      current.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row
      )
    );
  };

  const validateScale = () => {
    if (rows.length === 0) return "Add at least one grading row.";

    const sorted = [...rows].sort((a, b) => b.min - a.min);
    for (let index = 0; index < sorted.length; index += 1) {
      const row = sorted[index];
      if (
        !Number.isFinite(row.min) ||
        !Number.isFinite(row.max) ||
        row.min < 0 ||
        row.max > 100 ||
        row.min > row.max
      ) {
        return "Each range must be valid and between 0 and 100.";
      }
      if (!String(row.grade).trim()) return "Every grade needs a grade value.";
      if (!String(row.description).trim()) {
        return "Every grade needs a description.";
      }
      if (index > 0) {
        const previous = sorted[index - 1];
        if (row.max >= previous.min) {
          return "Grading ranges must not overlap.";
        }
      }
    }

    const covered = sorted.every((row, index) => {
      if (index === sorted.length - 1) return row.min === 0;
      return row.min === sorted[index + 1].max + 1;
    });
    if (!covered) {
      return "All mark ranges from 0 to 100 must be covered.";
    }
    if (sorted[0].max !== 100) return "The highest range must end at 100.";
    return "";
  };

  const continueToStudentEntry = () => {
    router.push(
      String(projectMethod).toLowerCase() === "custom"
        ? "/home/project/process"
        : "/home/project/process"
    );
  };

  const saveChoice = async () => {
    if (!projectId) return;
    if (!choice) {
      setError("Choose Standard or Configure for School.");
      return;
    }

    if (choice === "configured") {
      const validationError = validateScale();
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setSaving(true);
    setError("");

    try {
      const scale =
        choice === "configured"
          ? rows
          : level === "Secondary school"
            ? STANDARD_SECONDARY_GRADING
            : STANDARD_BASIC_GRADING;

      const { error: updateError } = await supabase
        .from("projects")
        .update({
          grading_mode: choice,
          grading_scale: choice === "configured" ? scale : null,
        })
        .eq("id", projectId);

      if (updateError) throw updateError;
      continueToStudentEntry();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Could not save the grading key."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-6 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back
        </button>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/50">
          <header className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-indigo-50 px-5 py-6 sm:px-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-200">
                <GraduationCap size={24} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Grading Key
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  Choose how grades are shown
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                  Set a clear grading system once. It will stay consistent on
                  student reports and shared report cards.
                </p>
              </div>
            </div>
          </header>

          <div className="p-5 sm:p-8">
            <div className="grid gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setChoice("standard");
                  setRows(
                    (level === "Secondary school"
                      ? STANDARD_SECONDARY_GRADING
                      : STANDARD_BASIC_GRADING
                    ).map((row) => ({ ...row }))
                  );
                }}
                className={`rounded-2xl border p-5 text-left transition ${
                  choice === "standard"
                    ? "border-blue-500 bg-blue-50 ring-4 ring-blue-500/10"
                    : "border-slate-200 hover:border-blue-300"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <School size={20} />
                  </div>
                  {choice === "standard" && (
                    <CheckCircle2 size={21} className="text-blue-700" />
                  )}
                </div>
                <h2 className="mt-4 font-bold text-slate-900">Use Standard</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {level === "Secondary school"
                    ? "Use the existing JHS A–F grading key."
                    : "Use the existing Basic School grading key."}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setChoice("configured")}
                className={`rounded-2xl border p-5 text-left transition ${
                  choice === "configured"
                    ? "border-violet-500 bg-violet-50 ring-4 ring-violet-500/10"
                    : "border-slate-200 hover:border-violet-300"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                    <GraduationCap size={20} />
                  </div>
                  {choice === "configured" && (
                    <CheckCircle2 size={21} className="text-violet-700" />
                  )}
                </div>
                <h2 className="mt-4 font-bold text-slate-900">
                  Configure for School
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Create a custom grade range and description for this project.
                </p>
              </button>
            </div>

            {choice && (
              <div className="mt-6">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      Grading key
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {choice === "standard"
                        ? "This standard key will be used on the report card."
                        : "Configure ranges from 100 down to 0."}
                    </p>
                  </div>
                  {choice === "configured" && (
                    <button
                      type="button"
                      onClick={() =>
                        setRows((current) => [
                          ...current,
                          {
                            min: 0,
                            max: 0,
                            grade: "",
                            description: "",
                          },
                        ])
                      }
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus size={15} />
                      Add grade
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {rows.map((row, index) => (
                    <div
                      key={`${row.grade}-${index}`}
                      className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[90px_90px_100px_1fr_40px]"
                    >
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={choice === "standard"}
                        value={row.min}
                        onChange={(event) =>
                          updateRow(index, "min", Number(event.target.value))
                        }
                        aria-label="Minimum mark"
                        className="h-10 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={choice === "standard"}
                        value={row.max}
                        onChange={(event) =>
                          updateRow(index, "max", Number(event.target.value))
                        }
                        aria-label="Maximum mark"
                        className="h-10 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={choice === "standard"}
                        value={row.grade}
                        onChange={(event) =>
                          updateRow(index, "grade", event.target.value)
                        }
                        aria-label="Grade"
                        className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-bold uppercase disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={choice === "standard"}
                        value={row.description}
                        onChange={(event) =>
                          updateRow(index, "description", event.target.value)
                        }
                        aria-label="Grade description"
                        className="h-10 rounded-lg border border-slate-200 px-3 text-sm disabled:bg-slate-50"
                      />
                      {choice === "configured" ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRows((current) =>
                              current.filter((_, rowIndex) => rowIndex !== index)
                            )
                          }
                          aria-label="Remove grade"
                          className="flex h-10 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      ) : (
                        <span />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={!choice || saving}
              onClick={() => void saveChoice()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                "Saving..."
              ) : (
                <>
                  Save grading key
                  <ArrowRight size={17} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
