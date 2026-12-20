
"use client";

import { useEffect, useRef, useState } from "react";

import Project from "./Project";
import NotProject from "./NotProject";
import ProjectLoading from "@/component/Loading";

import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";

// ======================================================
// PREVENT DUPLICATE REQUESTS
// ======================================================

// Stores requests currently fetching for each user.
// React Strict Mode executions can share the same request.
const projectFetchRequests = new Map<string, Promise<any[]>>();
const PROJECT_DATA_CACHE_TTL_MS = 60_000;

// ======================================================
// FETCH ALL PROJECT AND STUDENT DATA
// ======================================================

async function fetchProjectData(userId: string): Promise<any[]> {
  const existingRequest = projectFetchRequests.get(userId);

  if (existingRequest) {
    return existingRequest;
  }

  const request = (async () => {
    try {
      // ==========================================
      // STEP 1: FETCH THE USER'S PROJECTS
      // ==========================================

      const {
        data: projects,
        error: projectError,
      } = await supabase
        .from("projects")
        .select("*")
        .eq("user_id", userId);

      if (projectError) {
        console.error("Projects error:", projectError);
        throw projectError;
      }

      const projectRows = projects ?? [];

      if (projectRows.length === 0) {
        return [];
      }

      const projectIds = projectRows.map(
        (project) => project.id
      );

      // ==========================================
      // STEP 2: FETCH SCHOOL DATA AND STUDENTS
      // ==========================================

      const [
        { data: schoolData, error: schoolError },
        { data: jhsStudents, error: jhsStudentsError },
        { data: primaryStudents, error: primaryStudentsError },
      ] = await Promise.all([
        supabase
          .from("school_data")
          .select("*")
          .in("project_id", projectIds),

        supabase
          .from("jhs_students")
          .select("*")
          .in("project_id", projectIds),

        supabase
          .from("primary_students")
          .select("*")
          .in("project_id", projectIds),
      ]);

      if (schoolError) {
        console.error("School data error:", schoolError);
        throw schoolError;
      }

      if (jhsStudentsError) {
        console.error("JHS students error:", jhsStudentsError);
        throw jhsStudentsError;
      }

      if (primaryStudentsError) {
        console.error("Primary students error:", primaryStudentsError);
        throw primaryStudentsError;
      }

      const jhsStudentRows = jhsStudents ?? [];
      const primaryStudentRows = primaryStudents ?? [];

      // ==========================================
      // STEP 3: COMBINE STUDENTS
      // ==========================================

      const allStudents = [
        ...jhsStudentRows,
        ...primaryStudentRows,
      ];

      const studentIds = allStudents.map(
        (student) => student.id
      );
      const jhsStudentIds = jhsStudentRows.map(
        (student) => student.id
      );
      const primaryStudentIds = primaryStudentRows.map(
        (student) => student.id
      );

      // ==========================================
      // STEP 4: FETCH STUDENT DATA AND SUBJECTS
      // ==========================================

      let jhsStudentData: any[] = [];
      let primaryStudentData: any[] = [];

      let jhsSubjects: any[] = [];
      let primarySubjects: any[] = [];
      let jhsClassText: any[] = [];
      let primaryClassText: any[] = [];

      if (studentIds.length > 0) {
        const [
          { data: jhsData, error: jhsDataError },
          { data: primaryData, error: primaryDataError },
          { data: jhsSubjectData, error: jhsSubjectError },
          { data: primarySubjectData, error: primarySubjectError },
        ] = await Promise.all([
          supabase
            .from("jhs_student_data")
            .select("*")
            .in("student_id", studentIds),

          supabase
            .from("primary_student_data")
            .select("*")
            .in("student_id", studentIds),

          supabase
            .from("jhs_subjects")
            .select("*")
            .in("student_id", studentIds),

          supabase
            .from("primary_subjects")
            .select("*")
            .in("student_id", studentIds),
        ]);

        if (jhsDataError) {
          console.error("JHS student data error:", jhsDataError);
          throw jhsDataError;
        }

        if (primaryDataError) {
          console.error("Primary student data error:", primaryDataError);
          throw primaryDataError;
        }

        if (jhsSubjectError) {
          console.error("JHS subjects error:", jhsSubjectError);
          throw jhsSubjectError;
        }

        if (primarySubjectError) {
          console.error("Primary subjects error:", primarySubjectError);
          throw primarySubjectError;
        }

        jhsStudentData = jhsData ?? [];
        primaryStudentData = primaryData ?? [];

        jhsSubjects = jhsSubjectData ?? [];
        primarySubjects = primarySubjectData ?? [];
      }

      if (jhsStudentIds.length > 0) {
        const { data, error } = await supabase
          .from("jhs_classText")
          .select("*")
          .in("student_id", jhsStudentIds);

        if (error) {
          console.error("JHS class scores error:", error);
          throw error;
        }

        jhsClassText = data ?? [];
      }

      if (primaryStudentIds.length > 0) {
        const { data, error } = await supabase
          .from("primary_classText")
          .select("*")
          .in("student_id", primaryStudentIds);

        if (error) {
          console.error("Primary class scores error:", error);
          throw error;
        }

        primaryClassText = data ?? [];
      }

      // ==========================================
      // STEP 5: ATTACH DATA TO EACH JHS STUDENT
      // ==========================================

      const updatedJhsStudents = jhsStudentRows.map(
        (student) => {
          const matchingStudentData =
            jhsStudentData.find(
              (item) => item.student_id === student.id
            ) ?? null;

          const matchingSubjects = jhsSubjects.filter(
            (subject) => subject.student_id === student.id
          );
          const matchingClassText = jhsClassText.filter(
            (record) => record.student_id === student.id
          );

          return {
            ...student,
            jhs_student_data: matchingStudentData,
            jhs_subjects: matchingSubjects,
            jhs_classText: matchingClassText,
          };
        }
      );

      // ==========================================
      // STEP 6: ATTACH DATA TO EACH PRIMARY STUDENT
      // ==========================================

      const updatedPrimaryStudents = primaryStudentRows.map(
        (student) => {
          const matchingStudentData =
            primaryStudentData.find(
              (item) => item.student_id === student.id
            ) ?? null;

          const matchingSubjects = primarySubjects.filter(
            (subject) => subject.student_id === student.id
          );
          const matchingClassText = primaryClassText.filter(
            (record) => record.student_id === student.id
          );

          return {
            ...student,
            primary_student_data: matchingStudentData,
            primary_subjects: matchingSubjects,
            primary_classText: matchingClassText,
          };
        }
      );

      // ==========================================
      // STEP 7: COMBINE THE UPDATED STUDENTS
      // ==========================================

      const combinedStudents = [
        ...updatedJhsStudents,
        ...updatedPrimaryStudents,
      ];

      // ==========================================
      // STEP 8: ATTACH SCHOOL DATA AND STUDENTS
      // TO EACH PROJECT
      // ==========================================

      const combinedData = projectRows.map((project) => {
        const matchingSchool =
          schoolData?.find(
            (school) => school.project_id === project.id
          ) ?? null;

        const matchingStudents = combinedStudents.filter(
          (student) => student.project_id === project.id
        );

        return {
          ...project,
          school_data: matchingSchool,
          students: matchingStudents,
        };
      });

      // ==========================================
      // STEP 9: RETURN COMPLETE PROJECT DATA
      // ==========================================

      return combinedData;

    } catch (error) {
      console.error(
        "ERROR FETCHING EASEWAY PROJECT DATA:",
        error
      );

      if (error && typeof error === "object") {
        console.error("Error details:", {
          code: "code" in error ? error.code : undefined,
          message: "message" in error ? error.message : undefined,
          details: "details" in error ? error.details : undefined,
          hint: "hint" in error ? error.hint : undefined,
        });
      }

      throw error;
    }
  })();

  // Save the request immediately.
  projectFetchRequests.set(userId, request);

  try {
    return await request;
  } finally {
    // Remove only this completed request.
    if (projectFetchRequests.get(userId) === request) {
      projectFetchRequests.delete(userId);
    }
  }
}

// ======================================================
// MAIN COMPONENT
// ======================================================

export default function PageRender() {
  const {
    authInitialized,
    anotherOne,
    studentsSubject,
    setStudentsSubject,
    studentsSubjectCache,
    setStudentsSubjectCache,
    setStudentsSubjectLoading,
  } = useApp();

  const [loading, setLoading] = useState(
    () =>
      !authInitialized ||
      !anotherOne?.id ||
      studentsSubjectCache.userId !== anotherOne.id ||
      studentsSubjectCache.fetchedAt <= 0
  );
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const projectFetchRequestRef = useRef(0);

  // ==========================================
  // FETCH PROJECTS
  // ==========================================

  useEffect(() => {
    let isMounted = true;
    const requestId = ++projectFetchRequestRef.current;

    async function loadProjects() {
      const userId = anotherOne?.id;
      setLoadError(false);

      if (!authInitialized) {
        setStudentsSubjectLoading(true);
        setLoading(true);
        return;
      }

      if (!userId) {
        setStudentsSubject([]);
        setStudentsSubjectCache({ userId: "", fetchedAt: 0 });
        if (requestId === projectFetchRequestRef.current) {
          setStudentsSubjectLoading(false);
        }
        setLoading(false);
        return;
      }

      const hasUserCache =
        studentsSubjectCache.userId === userId &&
        studentsSubjectCache.fetchedAt > 0;

      if (hasUserCache) {
        setLoading(false);
        setStudentsSubjectLoading(false);

        if (
          Date.now() - studentsSubjectCache.fetchedAt <
          PROJECT_DATA_CACHE_TTL_MS
        ) {
          return;
        }

        void fetchProjectData(userId)
          .then((combinedData) => {
            if (
              !isMounted ||
              requestId !== projectFetchRequestRef.current
            ) {
              return;
            }

            setStudentsSubject(combinedData);
            setStudentsSubjectCache({
              userId,
              fetchedAt: Date.now(),
            });
          })
          .catch((error) => {
            console.error(
              "Unable to refresh cached project data:",
              error
            );
          });

        return;
      }

      setStudentsSubjectLoading(true);
      setLoading(true);

      try {
        const combinedData = await fetchProjectData(userId);

        if (!isMounted) return;

        // Keep ALL projects in context.
        // This includes projects in the Trash.
        setStudentsSubject(combinedData);
        setStudentsSubjectCache({
          userId,
          fetchedAt: Date.now(),
        });
      } catch (error) {
        console.error("Unable to load project data:", error);

        if (isMounted) {
          setStudentsSubject([]);
          setLoadError(true);
        }

      } finally {
        if (requestId === projectFetchRequestRef.current) {
          setStudentsSubjectLoading(false);
        }
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    void loadProjects();

    return () => {
      isMounted = false;
    };
  }, [
    authInitialized,
    anotherOne?.id,
    setStudentsSubject,
    setStudentsSubjectCache,
    setStudentsSubjectLoading,
    studentsSubjectCache.fetchedAt,
    studentsSubjectCache.userId,
    retryCount,
  ]);

  // ==========================================
  // CHECK ACTIVE PROJECTS
  // ==========================================

  const allProjects = Array.isArray(studentsSubject)
    ? studentsSubject
    : [];

  const activeProjects = allProjects.filter(
    (project: any) => project.deleted === "No"
  );



  // ==========================================
  // RENDER
  // ==========================================

  if (!authInitialized || loading) {
    return <ProjectLoading />;
  }

  if (loadError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-lg rounded-2xl border border-red-100 bg-white p-8 text-center shadow-sm"
      >
        <h1 className="text-lg font-semibold text-slate-900">
          We couldn&apos;t load your projects
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          An error occurred. Please try again in a moment.
        </p>
        <button
          type="button"
          onClick={() => setRetryCount((count) => count + 1)}
          className="mt-5 rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800"
        >
          Try again
        </button>
      </div>
    );
  }

  // Show Project only when active projects exist.
  if (activeProjects.length > 0) {
    return <Project />;
  }

  // No active projects: show NotProject.
  // Deleted projects remain in context for Trash.
  return <NotProject />;
}
