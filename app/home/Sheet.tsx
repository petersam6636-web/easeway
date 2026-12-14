
"use client";

import {
  memo,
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
  GraduationCap,
  Users,
  ArrowRight,
  School,
  ChartNoAxesColumnIncreasing,
  FileDown,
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
  deleted?: string | null;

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

// ==========================================
// PROJECT CARD
// ==========================================

const ProjectCard = memo(function ProjectCard({
  project,
  onDelete,
  onSelectProject,
  onDownloadReport,
}: {
  project: ProjectData;
  onDelete: (id: string | number) => Promise<void>;
  onSelectProject: (id: string | number) => void;
  onDownloadReport: (id: string | number) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const normalizedMethod = project.method?.trim().toLowerCase();
  const isJHS = normalizedMethod === "jhs";
  const isCustom = normalizedMethod === "custom";
  const methodLabel = isCustom
    ? "Custom Subjects"
    : project.method || "Unknown";

  const school = project.school_data;
  const logoUrl = school?.logo_image;

  const studentCount = Array.isArray(project.students)
    ? project.students.length
    : 0;

  const accent = isCustom
    ? {
        border: "border-l-yellow-500",
        badge: "bg-yellow-50 text-amber-800",
        title: "group-hover:text-amber-800",
        method: "text-amber-800",
        passPanel: "border-yellow-200 bg-yellow-50 text-amber-900",
        button: "bg-yellow-600 hover:bg-yellow-700 text-white",
        arrow: "group-hover:bg-yellow-500",
        focus: "focus-visible:ring-yellow-500/20",
      }
    : isJHS
      ? {
        border: "border-l-blue-600",
        badge: "bg-blue-50 text-blue-700",
        title: "group-hover:text-blue-700",
        method: "text-blue-700",
        passPanel: "border-blue-100 bg-blue-50 text-blue-900",
        button: "bg-blue-700 hover:bg-blue-800 text-white",
        arrow: "group-hover:bg-blue-600",
        focus: "focus-visible:ring-blue-500/20",
      }
      : {
          border: "border-l-green-600",
          badge: "bg-green-50 text-green-700",
          title: "group-hover:text-green-700",
          method: "text-green-700",
          passPanel: "border-green-100 bg-green-50 text-green-900",
          button: "bg-green-700 hover:bg-green-800 text-white",
          arrow: "group-hover:bg-green-600",
          focus: "focus-visible:ring-green-500/20",
        };

  // ==========================================
  // OPEN THIS EXACT PROJECT
  // ==========================================

  const handleOpenProject = useCallback(() => {
    if (deleting) return;

    // Save the ID belonging to this particular card.
    onSelectProject(project.id);
  }, [deleting, onSelectProject, project.id]);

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
        aria-label={`Open ${project.header || "project"}`}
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
                className="
                  w-12 h-12 sm:w-14 sm:h-14
                  rounded-full
                  bg-gray-50
                  border border-gray-200
                  flex items-center justify-center
                "
              >
                <School size={27} className="text-gray-400" />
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

                <p
                  className="
                    text-xs sm:text-sm
                    text-gray-500
                    font-medium
                    mt-1
                    truncate
                  "
                >
                  {school?.school_name || "School not specified"}
                </p>
              </div>

              {/* METHOD BADGE */}

              <span
                className={`
                  shrink-0
                  text-[10px] sm:text-xs
                  font-semibold
                  px-3 py-1.5
                  rounded-full
                  ${accent.badge}
                `}
              >
                {methodLabel}
              </span>
            </div>

            <div className="mt-4 flex min-w-0 items-start gap-2.5 rounded-xl border border-gray-100 bg-gray-50/80 p-3">
              <School size={16} className="mt-0.5 shrink-0 text-gray-500" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Class
                </p>
                <p className="mt-0.5 break-words text-sm font-semibold text-gray-800">
                  {project.description || "Class not specified"}
                </p>
              </div>
              {project.class_text === true && (
                <span className="ml-auto shrink-0 rounded-full bg-white px-2 py-1 text-[9px] font-semibold text-gray-600 ring-1 ring-gray-200">
                  Class-text marks
                </span>
              )}
            </div>
          </div>
        </div>

        {/* PROJECT STATISTICS */}

        <div
          className="
            mt-4 grid grid-cols-2 gap-2
            sm:grid-cols-3
          "
        >
          {/* PASS MARK */}

          <div className={`min-w-0 rounded-xl border p-3 ${accent.passPanel}`}>
            <div className="flex items-center gap-2 opacity-70">
              <ChartNoAxesColumnIncreasing
                size={16}
                className="shrink-0"
              />

              <span className="truncate text-[10px] font-semibold sm:text-xs">
                Pass Mark
              </span>
            </div>

            <p className="mt-1 text-2xl font-extrabold tabular-nums">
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

          {/* METHOD */}

          <div className="col-span-2 min-w-0 rounded-xl border border-gray-100 bg-white p-3 sm:col-span-1">
            <div className="flex items-center gap-2 text-gray-500">
              <GraduationCap size={17} className="shrink-0" />

              <span className="truncate text-[10px] font-semibold sm:text-xs">
                Method
              </span>
            </div>

            <p
              className={`
                mt-1 truncate text-sm font-bold sm:text-base
                ${accent.method}
              `}
            >
              {methodLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onDownloadReport(project.id);
          }}
          disabled={deleting}
          className={`mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-bold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${accent.button}`}
          aria-label={`Open report downloads for ${project.header || "project"}`}
        >
          <FileDown size={16} />
          Download reports
        </button>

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

          {/* ARROW */}

          <div
            className={`
              w-8 h-8 shrink-0
              rounded-full
              flex items-center justify-center
              bg-gray-50
              text-gray-500
              transition-all duration-300
              group-hover:text-white
              ${accent.arrow}
              group-hover:translate-x-1
            `}
          >
            <ArrowRight size={16} />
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
    setProjectId,
  } = useApp();

  const userId = anotherOne?.id;

  // ==========================================
  // SELECTED PROJECT HANDLER
  // ==========================================

  const handleSelectProject = useCallback(
    (id: string | number) => {
      // Always store the selected ID as a string.
      // This matches the dynamic route's projectId format.
      const selectedProjectId = String(id);

      // Save the selected project ID in global app context.
      setProjectId(selectedProjectId);

      // Navigate using the same exact ID.
      router.push(`/home/project/${encodeURIComponent(selectedProjectId)}`);
    },
    [router, setProjectId]
  );

  const handleDownloadReport = useCallback(
    (id: string | number) => {
      router.push(
        `/home/project/final?projectId=${encodeURIComponent(String(id))}`
      );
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
        .update({ deleted: "Yes" })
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
          ? { ...project, deleted: "Yes" }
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
          grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))]
          gap-5
        "
      >
        {projects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            onDelete={handleDeleteProject}
            onSelectProject={handleSelectProject}
            onDownloadReport={handleDownloadReport}
          />
        ))}
      </div>
    </section>
  );
}
