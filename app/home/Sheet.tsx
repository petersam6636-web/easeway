"use client";

import { memo, useEffect, useMemo, useState, useCallback } from "react";
import type { MouseEvent, KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";
import { getSupabaseErrorMessage } from "@/lib/supabaseErrors";
import {
  CalendarDays, Users, ArrowRight, School, ChartNoAxesColumnIncreasing,
  MoreVertical, Trash2, Loader2, AlertTriangle, X,
} from "lucide-react";

// ==========================================
// TYPES AND HELPERS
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
  school_data?: { school_name?: string | null; logo_image?: string | null } | null;
  students?: unknown[] | null;
};

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function formatDate(date?: string | null) {
  if (!date) return "Date unavailable";
  const parsedDate = new Date(date);
  if (isNaN(parsedDate.getTime())) return "Date unavailable";
  return dateFormatter.format(parsedDate);
}

const JHS_PROGRESS_SUBJECTS = [
  "English", "Mathematics", "Science", "Computing", "Social Studies",
  "Creative Arts", "Career Technology", "RME", "Fante/twi",
];

const PRIMARY_PROGRESS_SUBJECTS = [
  "English", "Mathematics", "Science", "Computing",
  "Creative Arts", "RME", "History", "Fante/twi",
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
  const studentCount = Array.isArray(project.students) ? project.students.length : 0;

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
        head: "bg-amber-800",
        text: "text-amber-800",
        cta: "bg-amber-50 group-hover:bg-amber-800",
        bar: "bg-amber-500",
        ring: "#f59e0b",
        focus: "focus-visible:ring-amber-500/30",
      }
    : isJHS
      ? {
          head: "bg-blue-900",
          text: "text-blue-800",
          cta: "bg-blue-50 group-hover:bg-blue-900",
          bar: "bg-blue-600",
          ring: "#2563eb",
          focus: "focus-visible:ring-blue-500/30",
        }
      : {
          head: "bg-emerald-800",
          text: "text-emerald-800",
          cta: "bg-emerald-50 group-hover:bg-emerald-800",
          bar: "bg-emerald-600",
          ring: "#059669",
          focus: "focus-visible:ring-emerald-500/30",
        };

  // ==========================================
  // PROGRESS
  // ==========================================

  const progress = useMemo(() => {
    const subjects = isCustom
      ? customSubjects
      : isPrimary
        ? PRIMARY_PROGRESS_SUBJECTS
        : JHS_PROGRESS_SUBJECTS;
    const students = Array.isArray(project.students) ? (project.students as any[]) : [];
    const prefix = isPrimary ? "primary" : "jhs";
    const classTextEnabled = project.class_text === true;

    const firstRecord = (value: unknown): any =>
      Array.isArray(value)
        ? value.find((item) => item && typeof item === "object")
        : undefined;

    const getMarks = (student: any, key: string) => {
      if (isCustom) {
        const row = customSubjectRecords.find(
          (record: any) =>
            String(record.student_id) === String(student.id) &&
            normalizeProgressSubject(record.subject_name) === key
        );
        return { exam: row?.marks, classScore: row?.class_text };
      }
      return {
        exam: firstRecord(student[`${prefix}_subjects`])?.[key],
        classScore: firstRecord(student[`${prefix}_classText`])?.[key],
      };
    };

    let examEntered = 0;
    let classEntered = 0;
    let completeReports = 0;

    students.forEach((student) => {
      let complete = subjects.length > 0;

      subjects.forEach((subject) => {
        const { exam, classScore } = getMarks(student, normalizeProgressSubject(subject));
        const examDone = isCustom
          ? isProgressExamMarkEntered(exam)
          : isProgressMarkEntered(exam);
        const classDone =
          isProgressMarkEntered(classScore) && String(classScore).trim() !== "0";

        if (examDone) examEntered += 1;
        else complete = false;

        if (classTextEnabled) {
          if (classDone) classEntered += 1;
          else complete = false;
        }
      });

      if (complete) completeReports += 1;
    });

    const examTotal = students.length * subjects.length;
    const classTotal = classTextEnabled ? examTotal : 0;
    const examPercent = examTotal > 0 ? Math.round((examEntered / examTotal) * 100) : 0;
    const classPercent = classTotal > 0 ? Math.round((classEntered / classTotal) * 100) : 0;
    const missingMarks =
      Math.max(0, examTotal - examEntered) + Math.max(0, classTotal - classEntered);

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
  // OPEN AND DELETE
  // ==========================================

  const isProjectComplete = progress.status === "Ready for reports";

  const handleOpenProject = useCallback(() => {
    if (deleting) return;

    if (isProjectComplete || !canResumeProject) {
      onDownloadReport(project.id);
      return;
    }

    onResumeProject(project.id);
  }, [
    canResumeProject,
    deleting,
    isProjectComplete,
    onDownloadReport,
    onResumeProject,
    project.id,
  ]);

  const handleCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Ignore keys pressed on buttons inside the card
    if (e.target !== e.currentTarget) return;

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleOpenProject();
    }
  };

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
        getSupabaseErrorMessage(
          error,
          "We couldn't move this project to trash right now. Please check your internet connection and try again."
        )
      );
      setDeleting(false);
    }
  }

  const closeConfirm = () => {
    setConfirmOpen(false);
    setDeleteError("");
  };

  // ==========================================
  // UI VALUES
  // ==========================================

  const levelLabel = isCustom
    ? "Custom class"
    : isJHS
      ? "JHS class"
      : isPrimary
        ? "Primary class"
        : "Class";

  const overall = progress.classTextEnabled
    ? Math.floor((progress.examPercent + progress.classPercent) / 2)
    : progress.examPercent;

  const bars = [
    ...(progress.classTextEnabled
      ? [{ label: "Class score", value: progress.classPercent }]
      : []),
    { label: "Examination", value: progress.examPercent },
  ];

  const stats = [
    { label: "Students", value: studentCount, Icon: Users },
    { label: "Subjects", value: progress.subjects.length, Icon: School },
    { label: "Pass mark", value: project.passMark ?? 0, Icon: ChartNoAxesColumnIncreasing },
  ];

  const statusStyle =
    progress.status === "Ready for reports"
      ? "bg-emerald-300 text-emerald-950"
      : progress.status === "In progress"
        ? "bg-amber-300 text-amber-950"
        : "bg-white/20 text-white";

  return (
    <>
      <div
        role="link"
        tabIndex={0}
        aria-label={
          isProjectComplete || !canResumeProject
            ? `Download reports for ${project.header || "project"}`
            : `Continue ${project.header || "project"}`
        }
        onClick={handleOpenProject}
        onKeyDown={handleCardKeyDown}
        className={`group relative flex min-h-full w-full flex-col rounded-3xl bg-white shadow-sm ring-1 ring-slate-200 transition duration-300 hover:-translate-y-1 hover:shadow-[0_22px_45px_-18px_rgba(15,23,42,0.35)] focus-visible:outline-none focus-visible:ring-4 motion-reduce:hover:translate-y-0 ${accent.focus} ${deleting ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
      >
        {/* HEADER */}
        <div className={`rounded-t-3xl p-5 text-white ${accent.head}`}>
          <div className="flex items-center gap-3">
            {logoUrl && failedImageUrl !== logoUrl ? (
              <img
                key={logoUrl}
                src={logoUrl}
                alt={`${school?.school_name || "School"} logo`}
                width={52}
                height={52}
                loading="lazy"
                onError={() => setFailedImageUrl(logoUrl)}
                className="h-[52px] w-[52px] shrink-0 rounded-2xl bg-white object-cover ring-2 ring-white/40"
              />
            ) : (
              <div className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-white ${accent.text}`}>
                <School size={26} />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <h3 className="truncate text-base font-bold">
                {project.header || "Untitled Project"}
              </h3>
              <p className="mt-0.5 truncate text-xs text-white/75">
                {school?.school_name || "School not specified"}
              </p>
            </div>

            <div className="relative z-20 shrink-0 self-start">
              <button
                type="button"
                aria-label="Project options"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setMenuOpen((prev) => !prev);
                  setDeleteError("");
                }}
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <MoreVertical size={19} />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-10 z-30 w-44 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-200 animate-in fade-in zoom-in-95 duration-150"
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
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                    Delete Project
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-white/70">{levelLabel}</p>
              <p className="break-words text-2xl font-extrabold leading-tight">
                {project.description || "Class not specified"}
              </p>
            </div>
            <span className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${statusStyle}`}>
              {progress.status}
            </span>
          </div>
        </div>

        {/* STATS */}
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100">
          {stats.map(({ label, value, Icon }) => (
            <div key={label} className="px-2 py-4 text-center">
              <p className="text-2xl font-extrabold tabular-nums text-slate-900">{value}</p>
              <p className="mt-0.5 flex items-center justify-center gap-1 text-[11px] font-medium text-slate-500">
                <Icon size={13} className="shrink-0" />
                {label}
              </p>
            </div>
          ))}
        </div>

        {/* PROGRESS */}
        <div className="flex items-center gap-4 p-5">
          <div
            role="img"
            aria-label={`${overall}% of marks entered`}
            className="grid h-20 w-20 shrink-0 place-items-center rounded-full"
            style={{ background: `conic-gradient(${accent.ring} ${overall * 3.6}deg, #e2e8f0 0deg)` }}
          >
            <div className="grid h-16 w-16 place-items-center rounded-full bg-white text-lg font-extrabold tabular-nums text-slate-900">
              {overall}%
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            {bars.map((bar) => (
              <div key={bar.label}>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-500">{bar.label}</span>
                  <span className="font-bold tabular-nums text-slate-900">{bar.value}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${accent.bar}`}
                    style={{ width: `${bar.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-5 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-500">
          <p>
            <span className="font-extrabold tabular-nums text-slate-900">
              {progress.completeReports}/{studentCount}
            </span>{" "}
            reports complete
          </p>
          <p>
            <span className={`font-extrabold tabular-nums ${progress.missingMarks > 0 ? "text-red-600" : "text-emerald-700"}`}>
              {progress.missingMarks}
            </span>{" "}
            marks missing
          </p>
        </div>

        {/* FOOTER */}
        <div className="mt-auto p-5 pt-4">
          <div className={`flex items-center justify-between rounded-2xl px-4 py-3.5 text-sm font-bold transition-colors duration-300 group-hover:text-white ${accent.cta} ${accent.text}`}>
            <span>
              {isProjectComplete || !canResumeProject
                ? "Download Reports"
                : "Continue Report"}
            </span>
            <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
          </div>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <CalendarDays size={13} />
            Created {formatDate(project.created_at)}
          </p>
        </div>
      </div>

      {/* DELETE CONFIRMATION */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-md sm:items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delete-title-${project.id}`}
            className="relative w-full max-w-[400px] rounded-3xl bg-white p-6 text-center shadow-2xl animate-in fade-in zoom-in-95 duration-200"
          >
            <button
              type="button"
              disabled={deleting}
              onClick={closeConfirm}
              aria-label="Close confirmation"
              className="absolute right-4 top-4 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            >
              <X size={18} />
            </button>

            <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-red-50">
              <AlertTriangle size={28} className="text-red-600" />
            </div>

            <h3 id={`delete-title-${project.id}`} className="text-xl font-bold text-slate-900">
              Delete project?
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-500">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-slate-800">
                {project.header || "this project"}
              </span>
              ?
              <span className="mt-2 block">
                This project will be removed from your active projects.
              </span>
            </p>

            {deleteError && (
              <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-600">{deleteError}</p>
            )}

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={closeConfirm}
                className="flex-1 cursor-pointer rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                No, Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-red-600 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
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
  const { anotherOne, studentsSubject, setStudentsSubject } = useApp();
  const userId = anotherOne?.id;

  const handleDownloadReport = useCallback(
    (id: string | number) => {
      router.push(`/home/project/final?projectId=${encodeURIComponent(String(id))}`);
    },
    [router]
  );

  const handleResumeProject = useCallback(
    (id: string | number) => {
      router.push(`/home/project/${encodeURIComponent(String(id))}`);
    },
    [router]
  );

  const projects = useMemo<ProjectData[]>(() => {
    if (!Array.isArray(studentsSubject)) return [];

    const time = (date?: string | null) => {
      const value = date ? new Date(date).getTime() : 0;
      return Number.isFinite(value) ? value : 0;
    };

    // Newest first; equal dates keep their original order
    return (studentsSubject as ProjectData[])
      .filter((project) => project.deleted === "No")
      .sort((a, b) => time(b.created_at) - time(a.created_at));
  }, [studentsSubject]);

  const handleDeleteProject = useCallback(
    async (id: string | number) => {
      if (!userId) throw new Error("User not authenticated.");

      const { error } = await supabase
        .from("projects")
        .update({ deleted: "Yes", deleted_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", userId);

      if (error) throw new Error(error.message);

      const currentProjects = Array.isArray(studentsSubject)
        ? (studentsSubject as ProjectData[])
        : [];

      setStudentsSubject(
        currentProjects.map((project) =>
          String(project.id) === String(id)
            ? { ...project, deleted: "Yes", deleted_at: new Date().toISOString() }
            : project
        )
      );
    },
    [userId, studentsSubject, setStudentsSubject]
  );

  if (projects.length === 0) return null;

  return (
    <section className="w-full">
      <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,360px),1fr))] gap-5">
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