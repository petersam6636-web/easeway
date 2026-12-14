import { supabase } from "@/lib/supabase-client";

export interface ProjectSubject {
  subject_name: string;
  marks: number;
}

export interface ProjectSubjectDefinition extends ProjectSubject {
  id: number;
}

export interface CustomStudentSubject {
  subject_name: string;
  marks: number;
}

export interface CustomStudentSubjects {
  student_id: number;
  student_name: string;
  subjects: CustomStudentSubject[];
}

export type GetCustomStudentSubjectsResponse = CustomStudentSubjects[];

export async function getProjectSubjects(
  projectId: number
): Promise<ProjectSubject[]> {
  const { data, error } = await supabase.rpc("get_project_subjects", {
    p_project_id: projectId,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as ProjectSubject[];
}

export async function getProjectSubjectDefinitions(
  projectId: number,
): Promise<ProjectSubjectDefinition[]> {
  const { data, error } = await supabase
    .from("project_subjects")
    .select("id, subject_name, marks")
    .eq("project_id", projectId)
    .order("id", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as ProjectSubjectDefinition[];
}

export async function getCustomStudentSubjects(
  projectId: number
): Promise<GetCustomStudentSubjectsResponse> {
  const { data, error } = await supabase.rpc(
    "get_custom_student_subjects",
    {
      p_project_id: projectId,
    }
  );

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as GetCustomStudentSubjectsResponse;
}

export async function saveCustomStudentSubjectMark(
  projectId: number,
  studentId: number,
  studentName: string,
  projectSubjectId: number,
  subjectName: string,
  marks: number
): Promise<void> {
  const { data: existingRecord, error: findError } = await supabase
    .from("custom_student_subject")
    .select("id")
    .eq("project_id", projectId)
    .eq("project_subjects_id", projectSubjectId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (findError) {
    throw new Error(findError.message);
  }

  if (existingRecord) {
    const { error: updateError } = await supabase
      .from("custom_student_subject")
      .update({
        marks,
        student_name: studentName,
        subject_name: subjectName,
      })
      .eq("id", existingRecord.id);

    if (updateError) {
      throw new Error(updateError.message);
    }

    return;
  }

  const { error: insertError } = await supabase
    .from("custom_student_subject")
    .insert({
      project_id: projectId,
      project_subjects_id: projectSubjectId,
      student_id: studentId,
      student_name: studentName,
      subject_name: subjectName,
      marks,
    });

  if (insertError) {
    throw new Error(insertError.message);
  }
}

