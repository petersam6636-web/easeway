"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  Plus,
  School,
  Trash2,
  X,
  Info,
  Sparkles,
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
  const [showGradeModal, setShowGradeModal] = useState(false);
  const [showSaveConfirmation, setShowSaveConfirmation] = useState(false);
  const [gradeModalError, setGradeModalError] = useState("");
  const [gradeDraft, setGradeDraft] = useState<GradingRow>({
    min: 0,
    max: 0,
    grade: "",
    description: "",
  });
  const gradeListRef = useRef<HTMLDivElement | null>(null);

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
    if (sorted[0].max !== 100) {
      return "The highest grading range must cover 100.";
    }
    if (sorted[sorted.length - 1].min !== 0) {
      return "The lowest grading range must start at 0.";
    }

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
        if (row.max + 1 !== previous.min) {
          return "Grading ranges must be continuous. Enter the missing mark range.";
        }
      }
    }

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
          ? [...rows].sort((a, b) => b.min - a.min)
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

  const openGradeModal = () => {
    setGradeDraft({ min: 0, max: 0, grade: "", description: "" });
    setGradeModalError("");
    setShowGradeModal(true);
  };

  const addGrade = () => {
    if (
      !Number.isFinite(gradeDraft.min) ||
      !Number.isFinite(gradeDraft.max) ||
      gradeDraft.min < 0 ||
      gradeDraft.max > 100 ||
      gradeDraft.min > gradeDraft.max
    ) {
      setGradeModalError("Enter a valid minimum and maximum mark.");
      return;
    }
    if (!gradeDraft.grade.trim() || !gradeDraft.description.trim()) {
      setGradeModalError("Enter both a grade and grade description.");
      return;
    }

    const candidate: GradingRow = {
      min: gradeDraft.min,
      max: gradeDraft.max,
      grade: gradeDraft.grade.trim().toUpperCase(),
      description: gradeDraft.description.trim(),
    };
    const candidates = [...rows, candidate].sort((a, b) => b.min - a.min);

    for (let index = 1; index < candidates.length; index += 1) {
      const higher = candidates[index - 1];
      const lower = candidates[index];
      if (lower.max >= higher.min) {
        setGradeModalError("Grading ranges must not overlap.");
        return;
      }
    }

    setRows(candidates);
    setGradeModalError("");
    setShowGradeModal(false);
    requestAnimationFrame(() => {
      gradeListRef.current?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    });
  };

  return (
    <main className="relative min-h-[calc(100vh-80px)] overflow-hidden px-3 py-4 sm:px-5 lg:px-8">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -left-24 top-16 h-64 w-64 rounded-full bg-blue-200/30 blur-3xl" />
        <div className="absolute -right-20 bottom-10 h-72 w-72 rounded-full bg-violet-200/30 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-500 transition hover:bg-white hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back
        </button>

        <div className="overflow-hidden rounded-3xl border border-white bg-white/95 shadow-[0_24px_70px_-30px_rgba(15,23,42,0.28)] backdrop-blur">
          <header className="border-b border-slate-100 bg-gradient-to-r from-blue-50 via-white to-violet-50 px-5 py-5 sm:px-8 sm:py-7">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-200">
                <GraduationCap size={23} />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Project setup
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  Set your grading key
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
                  Choose a consistent grading system for every report card in this project.
                </p>
              </div>
            </div>
          </header>

          <div className="p-4 sm:p-7">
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
                className={`group rounded-2xl border p-5 text-left transition-all duration-200 ${
                  choice === "standard"
                    ? "border-blue-500 bg-blue-50/80 shadow-md shadow-blue-100/60 ring-4 ring-blue-500/10"
                    : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                    <School size={20} />
                  </div>
                  {choice === "standard" && (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-white">
                      <CheckCircle2 size={16} />
                    </span>
                  )}
                </div>
                <h2 className="mt-4 text-base font-bold text-slate-900">Use Standard</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  {level === "Secondary school"
                    ? "Apply the Easeway JHS A–F grading key."
                    : "Apply the Easeway Basic School grading key."}
                </p>
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-blue-700">
                  <Info size={14} />
                  Preview only
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setChoice("configured");
                  setRows([]);
                  setError("");
                }}
                className={`group rounded-2xl border p-5 text-left transition-all duration-200 ${
                  choice === "configured"
                    ? "border-violet-500 bg-violet-50/80 shadow-md shadow-violet-100/60 ring-4 ring-violet-500/10"
                    : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                    <GraduationCap size={20} />
                  </div>
                  {choice === "configured" && (
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-white">
                      <CheckCircle2 size={16} />
                    </span>
                  )}
                </div>
                <h2 className="mt-4 text-base font-bold text-slate-900">
                  Configure for School
                </h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">
                  Create custom ranges, grades and descriptions for this project.
                </p>
                <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-violet-700">
                  <Sparkles size={14} />
                  Custom setup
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
                      onClick={openGradeModal}
                      className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm shadow-violet-200 transition hover:bg-violet-700"
                    >
                      <Plus size={15} />
                      Add grade
                    </button>
                  )}
                </div>

                <div ref={gradeListRef} className="space-y-2">
                  {rows.map((row, index) => (
                    <div
                      key={`${row.grade}-${index}`}
                      className={`grid grid-cols-2 gap-3 rounded-2xl border p-3 sm:grid-cols-[110px_110px_120px_minmax(180px,1fr)_44px] ${
                        choice === "standard"
                          ? "border-blue-100 bg-slate-50/70"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Minimum mark
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="e.g. 80"
                          disabled={choice === "standard"}
                          value={row.min}
                          onFocus={(event) => event.currentTarget.select()}
                          onChange={(event) =>
                            updateRow(index, "min", Number(event.target.value))
                          }
                          aria-label="Minimum mark"
                          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:text-slate-700"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Maximum mark
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="e.g. 100"
                          disabled={choice === "standard"}
                          value={row.max}
                          onFocus={(event) => event.currentTarget.select()}
                          onChange={(event) =>
                            updateRow(index, "max", Number(event.target.value))
                          }
                          aria-label="Maximum mark"
                          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:text-slate-700"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Grade
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. A"
                          disabled={choice === "standard"}
                          value={row.grade}
                          onChange={(event) =>
                            updateRow(index, "grade", event.target.value)
                          }
                          aria-label="Grade"
                          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold uppercase text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed"
                        />
                      </label>
                      <label className="col-span-2 block sm:col-span-1">
                        <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                          Grade description
                        </span>
                        <input
                          type="text"
                          placeholder="e.g. Excellent"
                          disabled={choice === "standard"}
                          value={row.description}
                          onChange={(event) =>
                            updateRow(index, "description", event.target.value)
                          }
                          aria-label="Grade description"
                          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed"
                        />
                      </label>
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
              onClick={() => {
                setError("");
                if (choice === "configured") {
                  const validationError = validateScale();
                  if (validationError) {
                    setError(validationError);
                    return;
                  }
                }
                setShowSaveConfirmation(true);
              }}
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

      {showGradeModal && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-grade-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowGradeModal(false);
          }}
        >
          <div className="my-auto w-full max-w-lg overflow-hidden rounded-3xl border border-white/80 bg-white shadow-[0_30px_100px_-20px_rgba(15,23,42,0.55)]">
            <div className="flex items-start justify-between border-b border-slate-100 px-5 py-5 sm:px-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-violet-700">
                  Custom grading
                </p>
                <h2 id="add-grade-title" className="mt-1 text-xl font-bold text-slate-900">
                  Add a grade range
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGradeModal(false)}
                aria-label="Close add grade"
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <label>
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  Minimum mark
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="e.g. 80"
                  value={gradeDraft.min}
                  onFocus={(event) => event.currentTarget.select()}
                  onChange={(event) =>
                    setGradeDraft((current) => ({
                      ...current,
                      min: event.target.value === "" ? 0 : Number(event.target.value),
                    }))
                  }
                  className="h-12 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-semibold outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                />
              </label>
              <label>
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  Maximum mark
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="e.g. 100"
                  value={gradeDraft.max}
                  onFocus={(event) => event.currentTarget.select()}
                  onChange={(event) =>
                    setGradeDraft((current) => ({
                      ...current,
                      max: event.target.value === "" ? 0 : Number(event.target.value),
                    }))
                  }
                  className="h-12 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-semibold outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  Grade
                </span>
                <input
                  type="text"
                  placeholder="e.g. A or 1"
                  value={gradeDraft.grade}
                  onChange={(event) =>
                    setGradeDraft((current) => ({
                      ...current,
                      grade: event.target.value,
                    }))
                  }
                  className="h-12 w-full rounded-xl border border-slate-200 px-3.5 text-sm font-bold uppercase outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="mb-2 block text-xs font-bold text-slate-700">
                  Grade description
                </span>
                <input
                  type="text"
                  placeholder="e.g. Excellent"
                  value={gradeDraft.description}
                  onChange={(event) =>
                    setGradeDraft((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  className="h-12 w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10"
                />
              </label>

              {gradeModalError && (
                <div className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">
                  {gradeModalError}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={() => setShowGradeModal(false)}
                className="h-11 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={addGrade}
                className="h-11 rounded-xl bg-violet-600 text-sm font-bold text-white shadow-md shadow-violet-200 transition hover:bg-violet-700"
              >
                Add grade
              </button>
            </div>
          </div>
        </div>
      )}

      {showSaveConfirmation && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-grading-confirmation-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowSaveConfirmation(false);
            }
          }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_24px_80px_-20px_rgba(15,23,42,0.55)]">
            <div className="p-5 text-center sm:p-6">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                <GraduationCap size={23} />
              </div>
              <h2
                id="save-grading-confirmation-title"
                className="mt-4 text-lg font-bold text-slate-900"
              >
                Confirm grading system
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                Are you sure you want to use this grading key for this project?
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowSaveConfirmation(false)}
                className="h-11 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                No
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowSaveConfirmation(false);
                  void saveChoice();
                }}
                className="h-11 rounded-xl bg-blue-700 text-sm font-bold text-white shadow-md shadow-blue-200 transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving..." : "Yes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
