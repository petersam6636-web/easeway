import { supabase } from "@/lib/supabase-client";

export interface ProjectSubject {
  subject_name: string;
  marks: number;
}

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

export async function updateProjectSubjectMarks(
  projectId: number,
  subjectName: string,
  marks: number
): Promise<void> {
  const { data, error } = await supabase
    .from("project_subjects")
    .update({ marks })
    .eq("project_id", projectId)
    .eq("subject_name", subjectName)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error(`Could not find the saved subject "${subjectName}".`);
  }
}
