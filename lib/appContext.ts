
"use client";

import {
  createContext,
  type Dispatch,
  type SetStateAction,
} from "react";

type PageType = "select" | "details";
type FormStep = "school" | "date";

type ContextType = {
  authInitialized: boolean;
  setAuthInitialized: Dispatch<SetStateAction<boolean>>;

  isAuthenticated: boolean | null;
  setIsAuthenticated: Dispatch<SetStateAction<boolean | null>>;

  anotherOne: {
    id: string;
    email: string;
  };
  setanotherOne: Dispatch<
    SetStateAction<{ id: string; email: string }>
  >;

  subjectSteps: any[];
  setSubjectSteps: Dispatch<SetStateAction<any[]>>;

  allStudents: any[];
  setAllStudents: Dispatch<SetStateAction<any[]>>;

  studentsSubject: any[];
  setStudentsSubject: Dispatch<SetStateAction<any[]>>;

  studentsSubjectCache: {
    userId: string;
    fetchedAt: number;
  };
  setStudentsSubjectCache: Dispatch<
    SetStateAction<{ userId: string; fetchedAt: number }>
  >;

  projects: any[];
  setProjects: Dispatch<SetStateAction<any[]>>;

  schoolData_ui: {
    school_name: string;
    logo_image: string;
    location: string;
    vacation_date: string;
    reopening_date: string;
    term: string;
  };
  setSchoolData_ui: Dispatch<SetStateAction<any>>;

  projectDetails: ProjectDetailsType;
  setProjectDetails: Dispatch<SetStateAction<ProjectDetailsType>>;

  projectId: any;
  setProjectId: Dispatch<SetStateAction<any>>;

  projectMethod: string;
  setProjectMethod: Dispatch<SetStateAction<string>>;

  page: PageType;
  setPage: Dispatch<SetStateAction<PageType>>;

  searching: boolean;
  setSearching: Dispatch<SetStateAction<boolean>>;

  step: FormStep;
  setStep: Dispatch<SetStateAction<FormStep>>;

  studentsSubjectLoading: boolean;
   setStudentsSubjectLoading: (value: boolean) => void
};

export const appcontext = createContext<ContextType | null>(null);
