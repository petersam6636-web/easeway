
"use client";

import { useCallback, useEffect, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { appcontext } from "@/lib/appContext";
import { SUPABASE_STORAGE_FULL_MESSAGE } from "@/lib/supabaseErrors";

type FormStep = "school" | "date";
type PageType = "select" | "details";

export default function ContextFile(props: any) {
  const [showStorageFull, setShowStorageFull] = useState(false);

  useEffect(() => {
    const handleStorageFull = () => setShowStorageFull(true);
    window.addEventListener("easeway-storage-full", handleStorageFull);
    return () =>
      window.removeEventListener("easeway-storage-full", handleStorageFull);
  }, []);

  useEffect(() => {
    if (!showStorageFull) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowStorageFull(false);
    };
    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [showStorageFull]);

  const [authInitialized, setAuthInitialized] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [anotherOne, setanotherOne] = useState<{email: string, id: string}>({
    id: "",
    email: "",
  });
const [studentsSubjectLoading, setStudentsSubjectLoading] =
    useState(true);
  const [subjectSteps, setSubjectSteps] = useState<any[]>([]);
  const [allStudents, setAllStudents] = useState<any[]>([]);
  const [studentsSubjectCache, setStudentsSubjectCache] = useState({
    userId: "",
    fetchedAt: 0,
  });
  const [studentsSubject, setStudentsSubjectState] = useState<any[]>([]);
  const setStudentsSubject = useCallback<
    Dispatch<SetStateAction<any[]>>
  >(
    (value) => {
      setStudentsSubjectState(value);
      setStudentsSubjectCache({ userId: "", fetchedAt: 0 });
    },
    [setStudentsSubjectCache]
  );
  const [projects, setProjects] = useState<any[]>([]);

  const [projectMethod, setProjectMethod] = useState("");
  const [searching, setSearching] = useState(false);
  const [step, setStep] = useState<FormStep>("school");

  const [projectDetails, setProjectDetails] = useState<ProjectDetailsType>({
    header: "",
    description: "",
    total_attendance: "",
    method: "",
    entryMethod: "",
    level: null,
    class_text: false,
    passMark: 0,
    index: 0,
    user_id: "",
    deleted: "No",
  });

  const [page, setPage] = useState<PageType>("select");
  const [projectId, setProjectId] = useState(0);

  const [schoolData_ui, setSchoolData_ui] = useState({
    school_name: "",
    logo_image: "",
    location: "",
    vacation_date: "",
    reopening_date: "",
    term: "",
  });

  return (
    <appcontext.Provider
      value={{
        authInitialized,
        setAuthInitialized,

        isAuthenticated,
        setIsAuthenticated,

        anotherOne,
        setanotherOne,

        subjectSteps,
        setSubjectSteps,

        allStudents,
        setAllStudents,

        studentsSubject,
        setStudentsSubject,

        studentsSubjectCache,
        setStudentsSubjectCache,

studentsSubjectLoading, setStudentsSubjectLoading,

        projects,
        setProjects,

        projectMethod,
        setProjectMethod,

        projectDetails,
        setProjectDetails,

        schoolData_ui,
        setSchoolData_ui,

        projectId,
        setProjectId,

        page,
        setPage,

        searching,
        setSearching,

        step,
        setStep,
      }}
    >
      {props.children}
      {showStorageFull && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="storage-full-title"
          className="fixed inset-0 z-[9999] flex h-dvh w-screen items-center justify-center bg-slate-950/60 px-4 py-6 backdrop-blur-md"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
            <button
              type="button"
              onClick={() => setShowStorageFull(false)}
              aria-label="Close storage full message"
              className="absolute right-3 top-3 rounded-lg px-2 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              Close
            </button>
            <h2 id="storage-full-title" className="pr-16 text-xl font-bold text-slate-900">
              Storage is full
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              {SUPABASE_STORAGE_FULL_MESSAGE}
            </p>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              For more help, open Settings and join the Easeway WhatsApp Group.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="https://chat.whatsapp.com/DRvyzAaitGpIjo77tw11ma"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShowStorageFull(false)}
                className="inline-flex items-center justify-center rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700"
              >
                Join WhatsApp Group
              </a>
            </div>
          </div>
        </div>
      )}
    </appcontext.Provider>
  );
}
