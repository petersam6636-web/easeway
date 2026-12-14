"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";

const SUBJECTS_BY_LEVEL: Record<string, string[]> = {
  Nursery: [
    "Language and Literacy",
    "Numeracy",
    "Our World Our People",
    "Creative Arts",
    "Physical Development",
    "Ghanaian Language",
  ],
  Primary: [
    "English Language",
    "Mathematics",
    "Science",
    "Computing",
    "History",
    "Creative Arts",
    "Religious and Moral Education",
    "Ghanaian Language",
    "Physical Education",
    "French",
  ],
  JHS: [
    "English Language",
    "Mathematics",
    "Integrated Science",
    "Social Studies",
    "Computing",
    "Career Technology",
    "Creative Arts and Design",
    "Religious and Moral Education",
    "Ghanaian Language",
    "French",
  ],
  SHS: [
    "English Language",
    "Core Mathematics",
    "Integrated Science",
    "Social Studies",
    "Biology",
    "Chemistry",
    "Physics",
    "Economics",
    "Geography",
    "Government",
    "Literature in English",
    "Information and Communication Technology",
    "Accounting",
    "Business Management",
    "French",
  ],
};

const ALL_SUBJECTS = Object.entries(SUBJECTS_BY_LEVEL).flatMap(
  ([level, subjects]) => subjects.map((subject) => ({ level, subject }))
);

function getErrorMessage(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return error instanceof Error
    ? error.message
    : "Unable to save the selected subjects. Please try again.";
}

export default function EnterSubjects() {
  const router = useRouter();
  const { projectId, setProjectMethod, setSubjectSteps } = useApp();

  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedLevel, setSelectedLevel] = useState("All");
  const [search, setSearch] = useState("");
  const [customSubject, setCustomSubject] = useState("");
  const [pendingCustomSubject, setPendingCustomSubject] = useState("");
  const [showContinueConfirmation, setShowContinueConfirmation] =
    useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setProjectMethod("custom");
  }, [setProjectMethod]);

  useEffect(() => {
    let cancelled = false;

    const loadSavedSubjects = async () => {
      if (!projectId) {
        setErrorMessage(
          "Project information is missing. Please create your project again."
        );
        setLoadingSubjects(false);
        return;
      }

      setLoadingSubjects(true);
      setErrorMessage("");

      const { data, error } = await supabase
        .from("project_subjects")
        .select("subject_name")
        .eq("project_id", projectId)
        .order("id", { ascending: true });

      if (cancelled) return;

      if (error) {
        console.error("Custom subject loading failed:", error);
        setErrorMessage(getErrorMessage(error));
        setLoadingSubjects(false);
        return;
      }

      const names = (data ?? [])
        .map((row) => row.subject_name.trim())
        .filter(Boolean);

      setSelectedSubjects(
        names.filter(
          (subject, index) =>
            names.findIndex(
              (item) => item.toLowerCase() === subject.toLowerCase()
            ) === index
        )
      );
      setLoadingSubjects(false);
    };

    loadSavedSubjects();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const filteredSubjects = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return ALL_SUBJECTS.filter(
      ({ level, subject }) =>
        (selectedLevel === "All" || level === selectedLevel) &&
        (!normalizedSearch ||
          subject.toLowerCase().includes(normalizedSearch))
    );
  }, [search, selectedLevel]);

  const isSelected = (subject: string) =>
    selectedSubjects.some(
      (selected) => selected.toLowerCase() === subject.toLowerCase()
    );

  const addSubject = (subject: string) => {
    const trimmedSubject = subject.trim();

    if (!trimmedSubject || isSelected(trimmedSubject)) return;

    setSelectedSubjects((current) => [...current, trimmedSubject]);
    setErrorMessage("");
  };

  const handleCustomSubjectSubmit = () => {
    const trimmedSubject = customSubject.trim();

    if (!trimmedSubject) {
      setErrorMessage("Enter a subject name first.");
      return;
    }

    if (isSelected(trimmedSubject)) {
      setErrorMessage("That subject is already in your list.");
      return;
    }

    setPendingCustomSubject(trimmedSubject);
    setErrorMessage("");
  };

  const confirmCustomSubject = () => {
    addSubject(pendingCustomSubject);
    setCustomSubject("");
    setPendingCustomSubject("");
  };

  const saveSubjectsAndContinue = async () => {
    if (saving || selectedSubjects.length === 0) return;

    if (!projectId) {
      setErrorMessage(
        "Project information is missing. Please create your project again."
      );
      setShowContinueConfirmation(false);
      return;
    }

    setSaving(true);
    setErrorMessage("");

    try {
      const { data: savedRows, error: fetchError } = await supabase
        .from("project_subjects")
        .select("id, subject_name")
        .eq("project_id", projectId);

      if (fetchError) throw fetchError;

      const selectedNames = new Set(
        selectedSubjects.map((subject) => subject.toLowerCase())
      );
      const savedNames = new Set(
        (savedRows ?? []).map((row) => row.subject_name.trim().toLowerCase())
      );
      const removedIds = (savedRows ?? [])
        .filter(
          (row) => !selectedNames.has(row.subject_name.trim().toLowerCase())
        )
        .map((row) => row.id);
      const newSubjects = selectedSubjects
        .filter((subject) => !savedNames.has(subject.toLowerCase()))
        .map((subject) => ({
          project_id: projectId,
          subject_name: subject,
          marks: 0,
        }));

      if (newSubjects.length > 0) {
        const { error: insertError } = await supabase
          .from("project_subjects")
          .insert(newSubjects);

        if (insertError) throw insertError;
      }

      if (removedIds.length > 0) {
        const { error: deleteError } = await supabase
          .from("project_subjects")
          .delete()
          .in("id", removedIds);

        if (deleteError) throw deleteError;
      }

      setSubjectSteps(selectedSubjects);
      setProjectMethod("custom");
      setShowContinueConfirmation(false);
      router.push("/home/project/process");
    } catch (error) {
      console.error("Custom subject save failed:", error);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="min-h-screen w-full min-w-0 bg-slate-50 px-1.5 py-3 sm:px-4 md:px-6">
      <div className="mx-auto w-full min-w-0 max-w-4xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-white hover:text-amber-800 sm:text-sm"
        >
          <ArrowLeft size={16} />
          Back
        </button>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-yellow-300 bg-white shadow-sm">
          <div className="border-b border-yellow-100 bg-gradient-to-r from-yellow-50 to-white px-3 py-4 sm:px-7 sm:py-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-yellow-100 text-amber-800 sm:h-11 sm:w-11">
                <Sparkles size={22} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-800">
                  Custom project
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                  Choose your subjects
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
                  Browse common subjects by school level, or add your own.
                  You can change your selection before continuing.
                </p>
              </div>
            </div>
          </div>

          <div className="grid min-w-0 gap-5 p-3 sm:gap-6 sm:p-7 lg:grid-cols-[1.15fr_0.85fr]">
            <div className="min-w-0 space-y-4">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search subjects..."
                  aria-label="Search subjects"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm outline-none transition focus:border-yellow-400 focus:bg-white focus:ring-4 focus:ring-yellow-400/15"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 sm:gap-2" aria-label="Filter by school level">
                {["All", ...Object.keys(SUBJECTS_BY_LEVEL)].map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSelectedLevel(level)}
                    className={`rounded-full border px-2.5 py-1.5 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs ${
                      selectedLevel === level
                        ? "border-yellow-400 bg-yellow-100 text-amber-900"
                        : "border-slate-200 bg-white text-slate-600 hover:border-yellow-300"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>

              <div className="min-w-0 rounded-xl border border-slate-200">
                <div className="flex min-w-0 items-center justify-between gap-2 border-b border-slate-100 px-3 py-3 sm:px-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                    <BookOpen size={17} className="text-amber-700" />
                    Browse subjects
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {filteredSubjects.length} available
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto p-2">
                  {filteredSubjects.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-slate-500">
                      No subjects match your search.
                    </p>
                  ) : (
                    filteredSubjects.map(({ level, subject }) => {
                      const selected = isSelected(subject);

                      return (
                        <div
                          key={`${level}-${subject}`}
                          className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-800">
                              {subject}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {level}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addSubject(subject)}
                            disabled={selected}
                            aria-label={
                              selected ? `${subject} added` : `Add ${subject}`
                            }
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                              selected
                                ? "bg-green-50 text-green-700"
                                : "bg-yellow-50 text-amber-800 hover:bg-yellow-200"
                            }`}
                          >
                            {selected ? <Check size={16} /> : <Plus size={17} />}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="min-w-0 space-y-5">
              <div className="rounded-xl border border-slate-200 p-4">
                <h2 className="text-sm font-bold text-slate-800">
                  Add your own subject
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Enter a subject name if it is not in the browse list.
                </p>
                <div className="mt-3 flex flex-col gap-2 min-[380px]:flex-row">
                  <input
                    type="text"
                    value={customSubject}
                    onChange={(event) => {
                      setCustomSubject(event.target.value);
                      setErrorMessage("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleCustomSubjectSubmit();
                      }
                    }}
                    placeholder="e.g. Agriculture"
                    aria-label="Custom subject name"
                    className="h-10 w-full min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-yellow-400 focus:ring-4 focus:ring-yellow-400/15"
                  />
                  <button
                    type="button"
                    onClick={handleCustomSubjectSubmit}
                    className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg bg-amber-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-amber-800 min-[380px]:w-auto"
                  >
                    <Plus size={15} />
                    Add
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-yellow-100 bg-yellow-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-800">
                    Your subjects
                  </h2>
                  <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    {selectedSubjects.length}
                  </span>
                </div>

                {loadingSubjects ? (
                  <div className="flex items-center gap-2 py-5 text-xs text-slate-500">
                    <Loader2 size={15} className="animate-spin" />
                    Loading saved subjects...
                  </div>
                ) : selectedSubjects.length === 0 ? (
                  <p className="py-5 text-xs text-slate-500">
                    Add subjects from the list or enter your own.
                  </p>
                ) : (
                  <div className="mt-3 flex max-h-52 flex-wrap content-start gap-2 overflow-y-auto">
                    {selectedSubjects.map((subject) => (
                      <span
                        key={subject.toLowerCase()}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-yellow-200 bg-white py-1 pl-3 pr-1 text-xs font-medium text-slate-700"
                      >
                        <span className="truncate">{subject}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSubjects((current) =>
                              current.filter(
                                (item) =>
                                  item.toLowerCase() !== subject.toLowerCase()
                              )
                            )
                          }
                          aria-label={`Remove ${subject}`}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mx-3 mb-4 rounded-xl border border-red-100 bg-red-50 px-3 py-3 text-xs text-red-700 sm:mx-7 sm:px-4"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-7">
            <p className="text-[11px] leading-relaxed text-slate-500">
              Subjects are saved to this project and can be loaded again later.
            </p>
            <button
              type="button"
              onClick={() => setShowContinueConfirmation(true)}
              disabled={
                loadingSubjects ||
                saving ||
                selectedSubjects.length === 0
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-amber-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue
              <ArrowRight size={17} />
            </button>
          </div>
        </section>
      </div>

      {(pendingCustomSubject || showContinueConfirmation) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setPendingCustomSubject("");
              setShowContinueConfirmation(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="subject-confirmation-title"
            className="max-h-[85dvh] w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2
                  id="subject-confirmation-title"
                  className="text-base font-bold text-slate-900"
                >
                  {pendingCustomSubject
                    ? "Add this subject?"
                    : "Confirm your subjects"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {pendingCustomSubject
                    ? "Add this name to your custom project list."
                    : `${selectedSubjects.length} subject${
                        selectedSubjects.length === 1 ? "" : "s"
                      } will be saved for this project.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingCustomSubject("");
                  setShowContinueConfirmation(false);
                }}
                disabled={saving}
                aria-label="Close confirmation"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[50dvh] overflow-y-auto px-4 py-4 sm:px-5">
              {pendingCustomSubject ? (
                <div className="rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm font-semibold text-amber-900">
                  {pendingCustomSubject}
                </div>
              ) : (
                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {selectedSubjects.map((subject) => (
                    <li
                      key={subject.toLowerCase()}
                      className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                    >
                      <Check size={14} className="shrink-0 text-green-600" />
                      <span className="break-words">{subject}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-4 py-4 min-[380px]:flex-row min-[380px]:justify-end sm:px-5">
              <button
                type="button"
                onClick={() => {
                  setPendingCustomSubject("");
                  setShowContinueConfirmation(false);
                }}
                disabled={saving}
                className="h-10 w-full rounded-lg border border-slate-200 px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 min-[380px]:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={
                  pendingCustomSubject
                    ? confirmCustomSubject
                    : saveSubjectsAndContinue
                }
                disabled={saving}
                className="inline-flex h-10 w-full min-w-28 items-center justify-center gap-2 rounded-lg bg-amber-700 px-4 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50 min-[380px]:w-auto"
              >
                {saving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Saving...
                  </>
                ) : pendingCustomSubject ? (
                  "Add subject"
                ) : (
                  "Yes, continue"
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
