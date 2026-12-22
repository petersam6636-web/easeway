
type StudentOtherInfo = {
  id: number;
  student_id: number;
  attendance: string;
  attitude: string;
  interest: string;
  conduct?: string | null;
  class_teacher_remark?: string | null;
  profile_image?: string | null;
  created_at: string;
};

type PrimarySubject = {
  english: number | undefined;
  science: number | undefined;
  mathematics: number | undefined;
  computing: number | undefined;
  creative_arts: number | undefined;
  career_technology: number | undefined;
  rme: number | undefined;
  "fante/twi": number | undefined;
  student_id: number;
  jhs_student_data: StudentOtherInfo;
  id: number;
  user_id: string;
  created_at: string;
};

type JHSJuniorSubject = {
  jhs_student_data: StudentOtherInfo;
  english: number | undefined;
  science: number | undefined;
  mathematics: number | undefined;
  history: number | undefined;
  computing: number | undefined;
  creative_arts: number | undefined;
  career_technology: number | undefined;
  rme: number | undefined;
  "fante/twi": number | undefined;
  student_id: number;
  id: number;
  user_id: string;
  created_at: string;
};

type JHSStudent = {
  id: number;
  full_name: string;
  user_id: string;
  created_at: string;
  jhs_subjects: JHSJuniorSubject[];
  jhs_classText: JHSJuniorSubject[];
};

interface project_subject  {
  id: number;
  project_id: number;
  subject_name: string;
  marks: number;
  created_at: string;
}

type PrimaryStudent = {
  id: number;
  full_name: string;
  user_id: string;
  created_at: string;
  primary_subjects: PrimarySubject[];
  primary_classText: PrimarySubject[];
};

type SchoolsData = {
  school_name: string;
  logo_image: string;
  id: number;
  vacation_date: string ;
  reopening_date: string ;
  term: string ;
  location: string;
  project_id: number;
  created_at: string;
};

type SubjectType = {
  id: number;
  header: string;
  description: string;
  user_id: string;
  method: string;
  entryMethod: string;
  level: string | null;
  class_text: boolean;
  passMark: number;
  grading_mode?: "standard" | "configured";
  grading_scale?: unknown;
  index: number;
  deleted: string;
  created_at: string;
  deleted_at?: string | null;
  total_attendance?: string | null;
  user_id: string
};

type CombinedStudent =
  | (JHSStudent & { academic_level: "JHS" })
  | (PrimaryStudent & { academic_level: "Primary" });

type ProjectWithStudents = SubjectType & {
  school_data: SchoolsData | null;
  students: CombinedStudent[];
};
 type SchoolData = {
  school_name: string;
  location: string;
  logo_image: string
 }

 interface ProjectDetailsType {
  header: string;
  description: string;
  method: string;
  entryMethod: string;
   level: string | null;
  class_text: boolean;
  passMark: number;
  total_attendance?: string | null;
  index: number;
  user_id: string;
  deleted: string;
  deleted_at?: string | null;
 }

 type ProjectType =
  | "english"
  | "science"
  | "mathematics"
  | "computing"
  | "creative_arts"
  | "career_technology"
  | "rme"
  | "fante/twi"
  | "history"
  | "peh";