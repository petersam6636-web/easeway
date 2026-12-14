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
    "Ga",
    "Fanti",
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
    "Additional Mathematics",
    "Geography",
    "Government",
    "Literature in English",
    "Information and Communication Technology",
    "Computer Science",
    "Accounting",
    "Business Management",
    "Visual Arts",
    "Home Economics",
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
  const [showBrowseSubjects, setShowBrowseSubjects] = useState(false);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setProjectMethod("custom");
  }, [setProjectMethod]);

  useEffect(() => {
    const dialogOpen =
      showBrowseSubjects ||
      Boolean(pendingCustomSubject) ||
      showContinueConfirmation;

    if (!dialogOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || saving) return;
      setShowBrowseSubjects(false);
      setPendingCustomSubject("");
      setShowContinueConfirmation(false);
    };

    window.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [
    pendingCustomSubject,
    saving,
    showBrowseSubjects,
    showContinueConfirmation,
  ]);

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
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-4 inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-white hover:text-blue-800 sm:text-sm"
        >
          <ArrowLeft size={16} />
          Back
        </button>

        <header className="mb-5 rounded-2xl border border-blue-100 bg-gradient-to-r from-blue-50 via-white to-white p-4 shadow-sm sm:p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-800 sm:h-12 sm:w-12">
              <Sparkles size={23} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">
                Custom project
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Choose your subjects
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
                Add your own subjects or browse common choices by school level.
                Your selection is saved to this project.
              </p>
            </div>
          </div>
        </header>

        <div className="flex min-w-0 flex-col items-start gap-4 xl:flex-row xl:gap-6">
          <section className="w-full min-w-0 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6 xl:flex-[2]">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <BookOpen size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Add subjects
                </h2>
                <p className="text-xs text-slate-500">
                  Type a subject or choose from the subject library.
                </p>
              </div>
            </div>

            <label
              htmlFor="custom-subject-name"
              className="mb-2 block text-xs font-semibold text-slate-700"
            >
              Subject name
            </label>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <input
                id="custom-subject-name"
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
                placeholder="For example, Agriculture"
                aria-label="Custom subject name"
                className="box-border h-12 min-h-12 w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
              />
              <button
                type="button"
                onClick={handleCustomSubjectSubmit}
                className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 sm:w-auto"
              >
                <Plus size={17} />
                Add subject
              </button>
            </div>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-100" />
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                or
              </span>
              <span className="h-px flex-1 bg-slate-100" />
            </div>

            <button
              type="button"
              onClick={() => setShowBrowseSubjects(true)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-100"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 shadow-sm">
                  <Search size={18} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-blue-950">
                    Browse common subjects
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-600">
                    Nursery, Primary, JHS and SHS
                  </span>
                </span>
              </span>
              <ArrowRight size={18} className="shrink-0 text-blue-700" />
            </button>

            {errorMessage && !pendingCustomSubject && !showContinueConfirmation && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3 py-3 text-xs text-red-700"
              >
                {errorMessage}
              </div>
            )}
          </section>

          <section className="flex w-full min-w-0 flex-col rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6 xl:flex-1">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-700">
                  Selection
                </p>
                <h2 className="mt-1 text-base font-bold text-slate-900">
                  Your subjects
                </h2>
              </div>
              <span className="flex h-10 min-w-10 items-center justify-center rounded-full bg-blue-100 px-3 text-sm font-bold text-blue-800">
                {selectedSubjects.length}
              </span>
            </div>

            {loadingSubjects ? (
              <div className="flex min-h-32 items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 size={16} className="animate-spin text-blue-700" />
                Loading saved subjects...
              </div>
            ) : selectedSubjects.length === 0 ? (
              <div className="my-4 flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
                <BookOpen size={22} className="mb-2 text-slate-400" />
                <p className="text-sm font-semibold text-slate-700">
                  No subjects added yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Add one above or browse the subject library.
                </p>
              </div>
            ) : (
              <ul className="mt-4 max-h-72 min-w-0 space-y-2 overflow-y-auto pr-1">
                {selectedSubjects.map((subject) => (
                  <li
                    key={subject.toLowerCase()}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/50 px-3 py-2"
                  >
                    <span className="min-w-0 break-words text-sm font-medium text-slate-800">
                      {subject}
                    </span>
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
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 pt-1">
              <button
                type="button"
                onClick={() => setShowContinueConfirmation(true)}
                disabled={
                  loadingSubjects ||
                  saving ||
                  selectedSubjects.length === 0
                }
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue
                <ArrowRight size={17} />
              </button>
              <p className="mt-2 text-center text-[11px] leading-relaxed text-slate-500">
                {selectedSubjects.length} subject
                {selectedSubjects.length === 1 ? "" : "s"} selected
              </p>
            </div>
          </section>
        </div>
      </div>

      {showBrowseSubjects && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-blue-950/65 p-2 backdrop-blur-sm sm:p-5"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowBrowseSubjects(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="browse-subjects-title"
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-2xl sm:rounded-3xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-blue-100 bg-blue-50/70 px-4 py-4 sm:px-6">
              <div className="flex min-w-0 items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-800">
                  <BookOpen size={20} />
                </span>
                <div className="min-w-0">
                  <h2
                    id="browse-subjects-title"
                    className="text-base font-bold text-slate-900 sm:text-lg"
                  >
                    Browse subjects
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Tap the plus button to add a subject to your project.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBrowseSubjects(false)}
                aria-label="Close subject browser"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white hover:text-blue-800"
              >
                <X size={19} />
              </button>
            </div>

            <div className="shrink-0 space-y-3 border-b border-slate-100 px-4 py-3 sm:px-6">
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
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                />
              </div>
              <div
                className="flex flex-wrap gap-1.5 sm:gap-2"
                aria-label="Filter by school level"
              >
                {["All", ...Object.keys(SUBJECTS_BY_LEVEL)].map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setSelectedLevel(level)}
                    aria-pressed={selectedLevel === level}
                    className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors sm:text-xs ${
                      selectedLevel === level
                        ? "border-blue-700 bg-blue-700 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-800"
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-4">
              {filteredSubjects.length === 0 ? (
                <p className="px-3 py-10 text-center text-sm text-slate-500">
                  No subjects match your search.
                </p>
              ) : (
                <ul className="grid grid-cols-1 items-start gap-2 sm:grid-cols-2">
                  {filteredSubjects.map(({ level, subject }) => {
                    const selected = isSelected(subject);

                    return (
                      <li
                        key={`${level}-${subject}`}
                        className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2.5 transition hover:border-blue-100 hover:bg-blue-50/50"
                      >
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-slate-800">
                            {subject}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-slate-500">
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
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                            selected
                              ? "bg-blue-100 text-blue-700"
                              : "bg-blue-50 text-blue-800 hover:bg-blue-700 hover:text-white"
                          }`}
                        >
                          {selected ? <Check size={17} /> : <Plus size={18} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-blue-100 bg-white px-4 py-3 sm:px-6">
              <p className="text-xs font-semibold text-slate-700">
                <span className="text-blue-800">{selectedSubjects.length}</span>{" "}
                subject{selectedSubjects.length === 1 ? "" : "s"} added
              </p>
              <button
                type="button"
                onClick={() => setShowBrowseSubjects(false)}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-blue-700 px-5 text-xs font-semibold text-white transition hover:bg-blue-800"
              >
                Done
              </button>
            </div>
          </section>
        </div>
      )}

      {(pendingCustomSubject || showContinueConfirmation) && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-3 backdrop-blur-sm sm:p-5"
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
            className="flex max-h-[84dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-white px-4 py-4 sm:px-5">
              <div className="min-w-0">
                <h2
                  id="subject-confirmation-title"
                  className="text-base font-bold text-slate-900"
                >
                  {pendingCustomSubject
                    ? "Add this subject?"
                    : "Confirm your subjects"}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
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
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-blue-800 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
              {pendingCustomSubject ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">
                  {pendingCustomSubject}
                </div>
              ) : (
                <ul className="grid grid-cols-1 items-start gap-2 sm:grid-cols-2">
                  {selectedSubjects.map((subject) => (
                    <li
                      key={subject.toLowerCase()}
                      className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700"
                    >
                      <Check size={15} className="shrink-0 text-blue-700" />
                      <span className="break-words">{subject}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mx-4 mb-2 shrink-0 rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs text-red-700 sm:mx-5"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
              <button
                type="button"
                onClick={() => {
                  setPendingCustomSubject("");
                  setShowContinueConfirmation(false);
                }}
                disabled={saving}
                className="h-10 w-full rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto"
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
                className="inline-flex h-10 w-full min-w-32 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50 sm:w-auto"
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
