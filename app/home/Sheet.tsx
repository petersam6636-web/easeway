
"use client";

import {
  memo,
  useEffect,
  useMemo,
  useState,
  useCallback,
} from "react";

import type {
  MouseEvent,
  KeyboardEvent,
} from "react";

import { useRouter } from "next/navigation";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";

import {
  CalendarDays,
  Users,
  ArrowRight,
  School,
  ChartNoAxesColumnIncreasing,
  MoreVertical,
  Trash2,
  Loader2,
  AlertTriangle,
  X,
} from "lucide-react";

// ==========================================
// PROJECT TYPE
// ==========================================

type ProjectData = {
  id: string | number;
  header?: string | null;
  description?: string | null;
  method?: string | null;
  passMark?: number | string | null;
  class_text?: boolean | null;
  created_at?: string | null;
  deleted_at?: string | null;
  deleted?: string | null;
  entryMethod?: string | null;

  school_data?: {
    school_name?: string | null;
    logo_image?: string | null;
  } | null;

  students?: unknown[] | null;
};

// ==========================================
// DATE FORMATTER
// ==========================================

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(date?: string | null) {
  if (!date) return "Date unavailable";

  const parsedDate = new Date(date);

  if (isNaN(parsedDate.getTime())) {
    return "Date unavailable";
  }

  return dateFormatter.format(parsedDate);
}

const JHS_PROGRESS_SUBJECTS = [
  "English",
  "Mathematics",
  "Science",
  "Computing",
  "Social Studies",
  "Creative Arts",
  "Career Technology",
  "RME",
  "Fante/twi",
];

const PRIMARY_PROGRESS_SUBJECTS = [
  "English",
  "Mathematics",
  "Science",
  "Computing",
  "Creative Arts",
  "RME",
  "History",
  "Fante/twi",
];

function normalizeProgressSubject(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/fante[\s/_-]*twi/g, "fante/twi")
    .replace(/[^a-z0-9/]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

function isProgressMarkEntered(value: unknown) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== "" &&
    Number.isFinite(Number(value))
  );
}

function isProgressExamMarkEntered(value: unknown) {
  return isProgressMarkEntered(value) && Number(value) > 0;
}

// ==========================================
// PROJECT CARD
// ==========================================

const ProjectCard = memo(function ProjectCard({
  project,
  onDelete,
  onResumeProject,
  onDownloadReport,
}: {
  project: ProjectData;
  onDelete: (id: string | number) => Promise<void>;
  onResumeProject: (id: string | number) => void;
  onDownloadReport: (id: string | number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [customSubjects, setCustomSubjects] = useState<string[]>([]);
  const [customSubjectRecords, setCustomSubjectRecords] = useState<any[]>([]);

  const normalizedMethod = project.method?.trim().toLowerCase();
  const isJHS = normalizedMethod === "jhs";
  const isPrimary = normalizedMethod === "primary";
  const isCustom = normalizedMethod === "custom";
  const canResumeProject = isCustom || isJHS || isPrimary;

  const school = project.school_data;
  const logoUrl = school?.logo_image;

  const studentCount = Array.isArray(project.students)
    ? project.students.length
    : 0;

  useEffect(() => {
    if (!isCustom) {
      setCustomSubjects([]);
      setCustomSubjectRecords([]);
      return;
    }

    let cancelled = false;

    async function loadCustomProgress() {
      try {
        const [
          { data: subjectRows, error: subjectError },
          { data: markRows, error: markError },
        ] = await Promise.all([
          supabase
            .from("project_subjects")
            .select("subject_name")
            .eq("project_id", project.id)
            .order("id", { ascending: true }),
          supabase
            .from("custom_student_subject")
            .select("student_id, subject_name, marks, class_text")
            .eq("project_id", project.id),
        ]);

        if (cancelled) return;
        if (subjectError) throw subjectError;
        if (markError) throw markError;

        setCustomSubjects(
          (subjectRows ?? [])
            .map((row) => String(row.subject_name ?? "").trim())
            .filter(Boolean)
        );
        setCustomSubjectRecords(markRows ?? []);
      } catch (error) {
        console.error("CUSTOM PROJECT PROGRESS ERROR:", error);
        if (!cancelled) {
          setCustomSubjects([]);
          setCustomSubjectRecords([]);
        }
      }
    }

    void loadCustomProgress();
    return () => {
      cancelled = true;
    };
  }, [isCustom, project.id]);

  const accent = isCustom
    ? {
        border: "border-l-yellow-500",
        title: "group-hover:text-amber-800",
        method: "text-amber-800",
        classPanel: "border-yellow-200 bg-yellow-50",
        logo: "bg-yellow-50 border-yellow-100 text-amber-700",
        arrow: "group-hover:bg-yellow-500",
        focus: "focus-visible:ring-yellow-500/20",
      }
    : isJHS
      ? {
        border: "border-l-blue-600",
        title: "group-hover:text-blue-700",
        method: "text-blue-700",
        classPanel: "border-blue-100 bg-blue-50",
        logo: "bg-blue-50 border-blue-100 text-blue-600",
        arrow: "group-hover:bg-blue-600",
        focus: "focus-visible:ring-blue-500/20",
      }
      : {
          border: "border-l-green-600",
          title: "group-hover:text-green-700",
          method: "text-green-700",
          classPanel: "border-green-100 bg-green-50",
          logo: "bg-green-50 border-green-100 text-green-700",
          arrow: "group-hover:bg-green-600",
          focus: "focus-visible:ring-green-500/20",
        };

  const progress = useMemo(() => {
    const subjects = isCustom
      ? customSubjects
      : isPrimary
        ? PRIMARY_PROGRESS_SUBJECTS
        : JHS_PROGRESS_SUBJECTS;

    const students = Array.isArray(project.students)
      ? (project.students as any[])
      : [];

    let examEntered = 0;
    let classEntered = 0;
    let completeReports = 0;
    let examCompletedSubjects = 0;
    let classCompletedSubjects = 0;

    const studentSlots = students.length * subjects.length;
    const classTextEnabled = project.class_text === true;

    students.forEach((student) => {
      const prefix = isPrimary ? "primary" : "jhs";
      const examRecords = isCustom
        ? customSubjectRecords
        : Array.isArray(student[`${prefix}_subjects`])
          ? student[`${prefix}_subjects`]
          : [];
      const classRecords = isCustom
        ? customSubjectRecords
        : Array.isArray(student[`${prefix}_classText`])
          ? student[`${prefix}_classText`]
          : [];

      let studentExamComplete = subjects.length > 0;
      let studentClassComplete = !classTextEnabled || subjects.length > 0;

      subjects.forEach((subject) => {
        const key = normalizeProgressSubject(subject);

        let examValue: unknown = null;
        let classValue: unknown = null;

        if (isCustom) {
          const row = examRecords.find(
            (record: any) =>
              String(record.student_id) === String(student.id) &&
              normalizeProgressSubject(record.subject_name) === key
          );
          examValue = row?.marks;
          classValue = row?.class_text;
        } else {
          const examRecord = examRecords.find(
            (record: any) => record && typeof record === "object"
          );
          const classRecord = classRecords.find(
            (record: any) => record && typeof record === "object"
          );
          examValue = examRecord?.[key];
          classValue = classRecord?.[key];
        }

        const examEnteredForSubject = isCustom
          ? isProgressExamMarkEntered(examValue)
          : isProgressMarkEntered(examValue);
        const classEnteredForSubject =
          isProgressMarkEntered(classValue) &&
          String(classValue).trim() !== "0";

        if (examEnteredForSubject) examEntered += 1;
        if (classTextEnabled && classEnteredForSubject) classEntered += 1;
        if (!examEnteredForSubject) studentExamComplete = false;
        if (
          classTextEnabled &&
          !classEnteredForSubject
        ) {
          studentClassComplete = false;
        }
      });

      if (studentExamComplete && studentClassComplete) {
        completeReports += 1;
      }
    });

    subjects.forEach((subject) => {
      const key = normalizeProgressSubject(subject);
      const examCompleteForAllStudents =
        students.length > 0 &&
        students.every((student) => {
          if (isCustom) {
            const row = customSubjectRecords.find(
              (record: any) =>
                String(record.student_id) === String(student.id) &&
                normalizeProgressSubject(record.subject_name) === key
            );
            return isProgressExamMarkEntered(row?.marks);
          }

          const prefix = isPrimary ? "primary" : "jhs";
          const records = Array.isArray(student[`${prefix}_subjects`])
            ? student[`${prefix}_subjects`] as any[]
            : [];
          const record = records.find((item) => item && typeof item === "object");
          return isProgressMarkEntered(record?.[key]);
        });

      if (examCompleteForAllStudents) examCompletedSubjects += 1;

      if (classTextEnabled) {
        const classCompleteForAllStudents =
          students.length > 0 &&
          students.every((student) => {
            if (isCustom) {
              const row = customSubjectRecords.find(
                (record: any) =>
                  String(record.student_id) === String(student.id) &&
                  normalizeProgressSubject(record.subject_name) === key
              );
              return (
                isProgressMarkEntered(row?.class_text) &&
                String(row?.class_text).trim() !== "0"
              );
            }

            const prefix = isPrimary ? "primary" : "jhs";
            const records = Array.isArray(student[`${prefix}_classText`])
              ? student[`${prefix}_classText`] as any[]
              : [];
            const record = records.find((item) => item && typeof item === "object");
            return (
              isProgressMarkEntered(record?.[key]) &&
              String(record?.[key]).trim() !== "0"
            );
          });

        if (classCompleteForAllStudents) classCompletedSubjects += 1;
      }
    });

    const examTotal = studentSlots;
    const classTotal = classTextEnabled ? studentSlots : 0;
    const examPercent =
      examTotal > 0 ? Math.round((examEntered / examTotal) * 100) : 0;
    const classPercent =
      classTotal > 0 ? Math.round((classEntered / classTotal) * 100) : 0;
    const missingMarks =
      Math.max(0, examTotal - examEntered) +
      Math.max(0, classTotal - classEntered);

    const status =
      studentCount === 0 || subjects.length === 0
        ? "Setup incomplete"
        : missingMarks > 0
          ? "In progress"
          : "Ready for reports";

    return {
      subjects,
      examPercent,
      classPercent,
      completeReports,
      missingMarks,
      status,
      examCompletedSubjects,
      classCompletedSubjects,
      classTextEnabled,
    };
  }, [
    customSubjects,
    customSubjectRecords,
    isCustom,
    isPrimary,
    project.class_text,
    project.students,
    studentCount,
  ]);

  // ==========================================
  // OPEN THIS EXACT PROJECT
  // ==========================================

  const handleOpenProject = useCallback(() => {
    if (deleting) return;

    if (canResumeProject) {
      onResumeProject(project.id);
      return;
    }

    onDownloadReport(project.id);
  }, [
    canResumeProject,
    deleting,
    onDownloadReport,
    onResumeProject,
    project.id,
  ]);

  const handleCardKeyDown = (
    e: KeyboardEvent<HTMLDivElement>
  ) => {
    // Only handle keyboard events from the card itself.
    // Do not interfere with buttons inside the card.
    if (e.target !== e.currentTarget) return;

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleOpenProject();
    }
  };

  // ==========================================
  // DELETE HANDLER
  // ==========================================

  async function handleDelete(e: MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();

    if (deleting) return;

    setDeleting(true);
    setDeleteError("");

    try {
      await onDelete(project.id);
      setConfirmOpen(false);
    } catch (error) {
      console.error("Project deletion failed:", error);

      setDeleteError(
        error instanceof Error
          ? error.message
          : "Unable to delete this project. Please try again."
      );

      setDeleting(false);
    }
  }

  return (
    <>
      {/* ================================== */}
      {/* PROJECT CARD */}
      {/* ================================== */}

      <div
        role="link"
        tabIndex={0}
        aria-label={
          canResumeProject
            ? `Continue ${project.header || "project"}`
            : `Open report downloads for ${project.header || "project"}`
        }
        onClick={handleOpenProject}
        onKeyDown={handleCardKeyDown}
        className={`
          group relative flex min-h-full w-full flex-col
          overflow-visible
          bg-white
          border border-gray-200
          border-l-[5px] ${accent.border}
          rounded-2xl
          p-4 sm:p-5
          shadow-sm
          hover:shadow-lg
          hover:-translate-y-0.5
          hover:border-t-gray-300
          hover:border-r-gray-300
          hover:border-b-gray-300
          transition-all duration-300 ease-out
          focus-visible:outline-none
          focus-visible:ring-4
          ${accent.focus}
          ${deleting ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}
        `}
      >
        {/* THREE DOT MENU */}

        <div className="absolute top-3 right-3 z-20">
          <button
            type="button"
            aria-label="Project options"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();

              setMenuOpen((prev) => !prev);
              setDeleteError("");
            }}
            className="
              w-8 h-8
              flex items-center justify-center
              rounded-lg
              text-gray-500
              bg-white
              hover:bg-gray-100
              hover:text-gray-900
              transition-colors
              cursor-pointer
            "
          >
            <MoreVertical size={19} />
          </button>

          {/* DROPDOWN */}

          {menuOpen && (
            <div
              className="
                absolute right-0 top-9
                w-44
                bg-white
                border border-gray-200
                rounded-xl
                shadow-xl
                p-1.5
                z-30
                animate-in fade-in zoom-in-95 duration-150
              "
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();

                  setMenuOpen(false);
                  setConfirmOpen(true);
                  setDeleteError("");
                }}
                className="
                  w-full
                  flex items-center gap-3
                  px-3 py-2.5
                  text-sm font-medium
                  text-red-600
                  hover:bg-red-50
                  rounded-lg
                  transition-colors
                  cursor-pointer
                "
              >
                <Trash2 size={16} />
                Delete Project
              </button>
            </div>
          )}
        </div>

        {/* TOP SECTION */}

        <div className="flex items-start gap-3 pr-7 sm:gap-4">
          {/* SCHOOL LOGO */}

          <div className="shrink-0">
            {logoUrl && failedImageUrl !== logoUrl ? (
              <img
                key={logoUrl}
                src={logoUrl}
                alt={`${school?.school_name || "School"} logo`}
                width={64}
                height={64}
                loading="lazy"
                onError={() => setFailedImageUrl(logoUrl)}
                className="
                  w-12 h-12 sm:w-14 sm:h-14
                  rounded-full
                  object-cover
                  border border-gray-200
                  bg-gray-50
                  transition-transform duration-300
                  group-hover:scale-105
                "
              />
            ) : (
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full border sm:h-14 sm:w-14 ${accent.logo}`}
              >
                <School size={27} />
              </div>
            )}
          </div>

          {/* PROJECT DETAILS */}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3
                  className={`
                    text-sm sm:text-base
                    font-bold text-gray-900
                    truncate
                    transition-colors duration-200
                    ${accent.title}
                  `}
                >
                  {project.header || "Untitled Project"}
                </h3>

                <p className="mt-1 truncate text-xs font-medium text-gray-500">
                  {school?.school_name || "School not specified"}
                </p>
              </div>

            </div>
          </div>
        </div>

        <div className={`mt-4 rounded-xl border p-3 ${accent.classPanel}`}>
          <p className={`text-[10px] font-bold uppercase tracking-wider ${accent.method}`}>
            Class
          </p>
          <div className="mt-1 flex items-end justify-between gap-2">
            <p className="break-words text-base font-bold text-gray-900">
              {project.description || "Class not specified"}
            </p>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                progress.status === "Ready for reports"
                  ? "bg-emerald-100 text-emerald-700"
                  : progress.status === "In progress"
                    ? "bg-amber-100 text-amber-700"
                    : "bg-slate-100 text-slate-600"
              }`}
            >
              {progress.status}
            </span>
          </div>
        </div>

        {/* PROJECT STATISTICS */}

        <div
          className="
            mt-4 grid grid-cols-3 gap-2
          "
        >
          {/* PASS MARK */}

          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3">
            <div className="flex items-center gap-2 text-gray-500">
              <ChartNoAxesColumnIncreasing
                size={16}
                className="shrink-0"
              />

              <span className="truncate text-[10px] font-semibold sm:text-xs">
                Pass Mark
              </span>
            </div>

            <p className="mt-1 text-2xl font-extrabold tabular-nums text-gray-900">
              {project.passMark ?? 0}
            </p>
          </div>

          {/* STUDENTS */}

          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3">
            <div className="flex items-center gap-2 text-gray-500">
              <Users size={16} className="shrink-0" />

              <span className="truncate text-[10px] font-semibold sm:text-xs">
                Students
              </span>
            </div>

            <p className="mt-1 text-2xl font-extrabold tabular-nums text-gray-900">
              {studentCount}
            </p>
          </div>

          {/* SUBJECTS */}

          <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-3">
            <div className="flex items-center gap-2 text-gray-500">
              <ChartNoAxesColumnIncreasing
                size={16}
                className="shrink-0"
              />

              <span className="truncate text-[10px] font-semibold sm:text-xs">
                Subjects
              </span>
            </div>

            <p className="mt-1 text-2xl font-extrabold tabular-nums text-gray-900">
              {progress.subjects.length}
            </p>
          </div>

        </div>

        {/* PROJECT PROGRESS */}

        <div className="mt-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
          {progress.classTextEnabled && (
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
                <span className="font-semibold text-gray-600">Class Scores</span>
                <span className="font-extrabold tabular-nums text-gray-900">
                  {progress.classPercent}%
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                <div
                  className="h-full rounded-full bg-blue-600 transition-[width] duration-500"
                  style={{ width: `${progress.classPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className={progress.classTextEnabled ? "mt-3" : ""}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
              <span className="font-semibold text-gray-600">Examination</span>
              <span className="font-extrabold tabular-nums text-gray-900">
                {progress.examPercent}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-500"
                style={{ width: `${progress.examPercent}%` }}
              />
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-200 pt-3">
            <div>
              <p className="text-[10px] font-medium text-gray-500">
                Complete reports
              </p>
              <p className="mt-0.5 text-sm font-extrabold tabular-nums text-gray-900">
                {progress.completeReports}/{studentCount}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-medium text-gray-500">
                Missing marks
              </p>
              <p
                className={`mt-0.5 text-sm font-extrabold tabular-nums ${
                  progress.missingMarks > 0
                    ? "text-red-600"
                    : "text-emerald-700"
                }`}
              >
                {progress.missingMarks}
              </p>
            </div>
          </div>
        </div>

        {/* BOTTOM SECTION */}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3">
          <div
            className="
              flex items-center gap-2
              min-w-0
              text-xs text-gray-400
            "
          >
            <CalendarDays size={15} className="shrink-0" />

            <span className="truncate">
              Created: {formatDate(project.created_at)}
            </span>
          </div>

          <div className={`flex shrink-0 items-center gap-2 text-xs font-bold ${accent.method}`}>
            <span>
              {canResumeProject ? "Continue project" : "Open reports"}
            </span>
            <span
              className={`
                flex h-8 w-8 items-center justify-center
                rounded-full bg-gray-50 text-gray-500
                transition-all duration-300 group-hover:text-white
                ${accent.arrow} group-hover:translate-x-1
              `}
            >
              <ArrowRight size={16} />
            </span>
          </div>
        </div>
      </div>

      {/* ================================== */}
      {/* DELETE CONFIRMATION POPUP */}
      {/* ================================== */}

      {confirmOpen && (
        <div
          className="
            fixed inset-0 z-[9999]
            flex items-center justify-center
            p-4
            bg-gray-950/40
            backdrop-blur-md
          "
          onClick={(e) => e.stopPropagation()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delete-title-${project.id}`}
            className="
              relative
              w-full max-w-[400px]
              bg-white
              rounded-2xl
              border border-gray-100
              shadow-2xl
              p-6 sm:p-7
              animate-in fade-in zoom-in-95 duration-200
            "
          >
            {/* CLOSE BUTTON */}

            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setConfirmOpen(false);
                setDeleteError("");
              }}
              aria-label="Close confirmation"
              className="
                absolute top-4 right-4
                w-8 h-8
                flex items-center justify-center
                rounded-full
                text-gray-400
                hover:text-gray-800
                hover:bg-gray-100
                transition-colors
                disabled:opacity-50
                cursor-pointer
              "
            >
              <X size={18} />
            </button>

            {/* WARNING ICON */}

            <div
              className="
                w-14 h-14
                rounded-2xl
                bg-red-50
                flex items-center justify-center
                mb-5
              "
            >
              <AlertTriangle
                size={27}
                className="text-red-600"
              />
            </div>

            {/* TITLE */}

            <h3
              id={`delete-title-${project.id}`}
              className="text-xl font-bold text-gray-900"
            >
              Delete project?
            </h3>

            {/* DESCRIPTION */}

            <p className="text-sm text-gray-500 mt-3 leading-relaxed">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-gray-800">
                {project.header || "this project"}
              </span>
              ?
              <span className="block mt-2">
                This project will be removed from your active projects.
              </span>
            </p>

            {/* ERROR */}

            {deleteError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-100">
                <p className="text-sm text-red-600">
                  {deleteError}
                </p>
              </div>
            )}

            {/* ACTION BUTTONS */}

            <div className="flex items-center gap-3 mt-7">
              <button
                type="button"
                disabled={deleting}
                onClick={() => {
                  setConfirmOpen(false);
                  setDeleteError("");
                }}
                className="
                  flex-1
                  py-3
                  rounded-xl
                  border border-gray-200
                  bg-white
                  text-gray-700
                  text-sm font-semibold
                  hover:bg-gray-50
                  disabled:opacity-50
                  transition-colors
                  cursor-pointer
                "
              >
                No, Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="
                  flex-1
                  flex items-center justify-center gap-2
                  py-3
                  rounded-xl
                  bg-red-600
                  text-white
                  text-sm font-semibold
                  hover:bg-red-700
                  disabled:opacity-60
                  transition-colors
                  cursor-pointer
                "
              >
                {deleting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    Yes, Delete
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
});

// ==========================================
// MAIN SHEETS COMPONENT
// ==========================================

export default function Sheets() {
  const router = useRouter();

  const {
    anotherOne,
    studentsSubject,
    setStudentsSubject,
  } = useApp();

  const userId = anotherOne?.id;

  const handleDownloadReport = useCallback(
    (id: string | number) => {
      router.push(
        `/home/project/final?projectId=${encodeURIComponent(String(id))}`
      );
    },
    [router]
  );

  const handleResumeProject = useCallback(
    (id: string | number) => {
      router.push(`/home/project/${encodeURIComponent(String(id))}`);
    },
    [router]
  );

  // ==========================================
  // GET PROJECTS FROM GLOBAL CONTEXT
  // ==========================================

  const projects = useMemo<ProjectData[]>(() => {
    if (!Array.isArray(studentsSubject)) {
      return [];
    }

    return (studentsSubject as ProjectData[])
      .map((project, originalIndex) => ({
        project,
        originalIndex,
      }))
      .filter(({ project }) => project.deleted === "No")
      .sort((a, b) => {
        const dateA = a.project.created_at
          ? new Date(a.project.created_at).getTime()
          : 0;

        const dateB = b.project.created_at
          ? new Date(b.project.created_at).getTime()
          : 0;

        const validDateA = Number.isFinite(dateA) ? dateA : 0;
        const validDateB = Number.isFinite(dateB) ? dateB : 0;

        const dateDifference = validDateB - validDateA;

        if (dateDifference === 0) {
          return a.originalIndex - b.originalIndex;
        }

        return dateDifference;
      })
      .map(({ project }) => project);
  }, [studentsSubject]);

  // ==========================================
  // DELETE PROJECT
  // ==========================================

  const handleDeleteProject = useCallback(
    async (id: string | number) => {
      if (!userId) {
        throw new Error("User not authenticated.");
      }

      const { error } = await supabase
        .from("projects")
        .update({
          deleted: "Yes",
          deleted_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("user_id", userId);

      if (error) {
        throw new Error(error.message);
      }

      const currentProjects = Array.isArray(studentsSubject)
        ? (studentsSubject as ProjectData[])
        : [];

      const updatedProjects = currentProjects.map((project) =>
        String(project.id) === String(id)
          ? {
              ...project,
              deleted: "Yes",
              deleted_at: new Date().toISOString(),
            }
          : project
      );

      setStudentsSubject(updatedProjects);
    },
    [userId, studentsSubject, setStudentsSubject]
  );

  // ==========================================
  // EMPTY STATE
  // ==========================================

  if (projects.length === 0) {
    return null;
  }

  // ==========================================
  // RENDER PROJECTS
  // ==========================================

  return (
    <section className="w-full">
      <div
        className="
          grid w-full
          grid-cols-[repeat(auto-fill,minmax(min(100%,360px),1fr))]
          gap-5
        "
      >
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onDelete={handleDeleteProject}
            onResumeProject={handleResumeProject}
            onDownloadReport={handleDownloadReport}
          />
        ))}
      </div>
    </section>
  );
}
