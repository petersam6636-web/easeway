
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-client";
import { getSupabaseErrorMessage } from "@/lib/supabaseErrors";
import ProjectLoading from "@/component/Loading";
import {
  getProjectSubjectDefinitions,
  getCustomStudentSubjects,
  getCustomStudentSubjectRecords,
  saveCustomStudentSubjectMark,
  type CustomStudentSubjectRecord,
  type CustomStudentSubjects,
  type ProjectSubjectDefinition,
} from "@/lib/projectSubjects";
import { normalizeSubjectColumn } from "@/lib/subjectNames";

import {
  UserRound,
  BookOpen,
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Award,
  Users,
  ArrowRight,
  ArrowLeft,
  X,
} from "lucide-react";

type ProjectPageClientProps = {
  projectId: string;
};

type Student = {
  id: string | number;
  full_name: string;
  [key: string]: any;
};

type SubjectRecord = {
  student_id: string | number;
  [key: string]: unknown;
};

type ScoreStage = "class_text" | "examination";

function isEnteredMark(value: unknown) {
  return (
    value !== null &&
    value !== undefined &&
    String(value).trim() !== "" &&
    Number.isFinite(Number(value))
  );
}

const METADATA_COLUMNS = new Set([
  "id",
  "student_id",
  "user_id",
  "project_id",
  "created_at",
  "create_at",
  "updated_at",
  "jhs_student_data",
  "primary_student_data",
]);

function getRecordMark(record: SubjectRecord | undefined, subject: string) {
  if (!record) return undefined;
  const normalized = normalizeSubjectColumn(subject);
  if (normalized in record) return record[normalized];
  if (subject in record) return record[subject];

  const matchingKey = Object.keys(record).find(
    (key) => normalizeSubjectColumn(key) === normalized
  );
  return matchingKey ? record[matchingKey] : undefined;
}

function hasAnyEnteredScore(
  records: SubjectRecord[],
  subjects: string[]
) {
  return records.some((record) =>
    subjects.some((subject) =>
      isEnteredMark(getRecordMark(record, subject))
    )
  );
}

function evaluateMarksExpression(value: string): number | null {
  const expression = value.trim().replace(/÷/g, "/").replace(/×/g, "*");

  if (!expression || !/^[\d\s.+*/()-]+$/.test(expression)) {
    return null;
  }

  try {
    const result: unknown = eval(expression);
    return typeof result === "number" && Number.isFinite(result)
      ? result
      : null;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }

    throw error;
  }
}

const fallbackSubjectsByMethod: Record<string, string[]> = {
  jhs: [
    "english",
    "mathematics",
    "science",
    "computing",
    "social_studies",
    "creative_arts",
    "career_technology",
    "rme",
    "fante/twi",
  ],
  primary: [
    "english",
    "mathematics",
    "science",
    "computing",
    "creative_arts",
    "rme",
    "history",
    "fante/twi",
  ],
};

function getStudentsWithoutSubjectMark(
  students: Student[],
  records: SubjectRecord[],
  subject: string
) {
  const completedIds = new Set(
    records
      .filter((record) => isEnteredMark(getRecordMark(record, subject)))
      .map((record) => String(record.student_id))
  );

  return students.filter(
    (student) => !completedIds.has(String(student.id))
  );
}

function areAllStudentsComplete(
  students: Student[],
  records: SubjectRecord[],
  subjects: string[]
) {
  return (
    students.length > 0 &&
    subjects.length > 0 &&
    subjects.every((subject) =>
      students.every((student) => {
        const record = records.find(
          (item) => String(item.student_id) === String(student.id)
        );

        return isEnteredMark(getRecordMark(record, subject));
      })
    )
  );
}

function formatSubjectName(subject: string) {
  return subject
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function hasCustomSubjectStageMark(
  records: CustomStudentSubjectRecord[],
  rpcRecords: CustomStudentSubjects[],
  studentId: string | number,
  subjectName: string,
  stage: ScoreStage
) {
  const record = records.find(
    (item) =>
      String(item.student_id) === String(studentId) &&
      normalizeSubjectColumn(item.subject_name) ===
        normalizeSubjectColumn(subjectName)
  );
  const studentRecord = rpcRecords.find(
    (item) => String(item.student_id) === String(studentId)
  );
  const rpcSubject = studentRecord?.subjects?.find(
    (subject) =>
      normalizeSubjectColumn(subject.subject_name) ===
      normalizeSubjectColumn(subjectName)
  );

  if (stage === "class_text") {
    const classTextMark = String(record?.class_text ?? "").trim();

    return (
      classTextMark !== "" &&
      Number.isFinite(Number(classTextMark)) &&
      classTextMark !== "0"
    );
  }
  return Number(record?.marks) > 0 || Number(rpcSubject?.marks) > 0;
}

function getManualSubjectStorageKey(
  projectId: string,
  stage: ScoreStage
) {
  return stage === "class_text"
    ? `easeway-manual-subject-${projectId}-class-text`
    : `easeway-manual-subject-${projectId}`;
}

function readManualSubject(projectId: string, stage: ScoreStage) {
  try {
    return window.sessionStorage.getItem(
      getManualSubjectStorageKey(projectId, stage)
    );
  } catch (error) {
    console.error("READ MANUAL SUBJECT RESTORE ERROR:", error);
    return null;
  }
}

function saveManualSubject(
  projectId: string,
  stage: ScoreStage,
  subject: string
) {
  try {
    window.sessionStorage.setItem(
      getManualSubjectStorageKey(projectId, stage),
      subject
    );
  } catch (error) {
    console.error("SAVE MANUAL SUBJECT RESTORE ERROR:", error);
  }
}

function clearManualSubject(projectId: string, stage: ScoreStage) {
  try {
    window.sessionStorage.removeItem(
      getManualSubjectStorageKey(projectId, stage)
    );
  } catch (error) {
    console.error("CLEAR MANUAL SUBJECT RESTORE ERROR:", error);
  }
}

type Feedback = {
  type: "success" | "error";
  message: string;
};

function getErrorMessage(error: unknown) {
  return getSupabaseErrorMessage(error, "Could not save student marks.");
}

export default function ProjectPageClient({
  projectId,
}: ProjectPageClientProps) {
  const router = useRouter();

  // Project states
  const [project, setProject] = useState<any>(null);
  const [projectSubjects, setProjectSubjects] = useState<string[]>([]);
  const [customSubjectDetails, setCustomSubjectDetails] = useState<
    ProjectSubjectDefinition[]
  >([]);
  const [customStudentSubjects, setCustomStudentSubjects] = useState<
    CustomStudentSubjects[]
  >([]);
  const [customStudentSubjectRecords, setCustomStudentSubjectRecords] =
    useState<CustomStudentSubjectRecord[]>([]);
  const [subjectRecords, setSubjectRecords] = useState<SubjectRecord[]>([]);
  const [completedSubjects, setCompletedSubjects] = useState<string[]>([]);
  const [scoreStage, setScoreStage] = useState<ScoreStage>("examination");
  const [showScoreStageChoice, setShowScoreStageChoice] = useState(false);
  const [classTextRecords, setClassTextRecords] = useState<SubjectRecord[]>([]);
  const [examinationRecords, setExaminationRecords] = useState<SubjectRecord[]>([]);
  const [manualSelectedSubject, setManualSelectedSubject] =
    useState<string | null>(null);
  const [positionCounter, setPositionCounter] = useState(0);

  // Student states
  const [originalStudents, setOriginalStudents] = useState<Student[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);

  // Form states
  const [studentName, setStudentName] = useState("");
  const [marks, setMarks] = useState("");
  const [loading, setLoading] = useState(false);
  const [isRestoringProgress, setIsRestoringProgress] = useState(true);

  // UI states
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [showStudents, setShowStudents] = useState(false);
  const [showArithmeticHint, setShowArithmeticHint] = useState(false);
  const [isSwitchingToExamination, setIsSwitchingToExamination] =
    useState(false);
  const [transitionNextStage, setTransitionNextStage] =
    useState<ScoreStage>("examination");
  const [transitionReason, setTransitionReason] =
    useState<"auto" | "choice">("auto");

  const arithmeticHintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const marksInputRef = useRef<HTMLInputElement>(null);
  const userSelectedStageRef = useRef<ScoreStage | null>(null);
  const activeStageRef = useRef<ScoreStage>("examination");
  const lastProjectIdRef = useRef<string>(projectId);

  const showStageTransition = async (
    nextStage: ScoreStage,
    showDelay = true,
    reason: "auto" | "choice" = "auto"
  ) => {
    setTransitionNextStage(nextStage);
    setTransitionReason(reason);
    setIsSwitchingToExamination(true);
    if (showDelay) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 3000);
      });
    }
    setIsSwitchingToExamination(false);
  };

  // Always use the ID passed from the dynamic project route.
  const activeProjectId = projectId;

  const projectMethod = String(project?.method || "").toLowerCase();
  const isCustomProject = projectMethod === "custom";
  const isManualEntry =
    String(project?.entryMethod || "automatic").toLowerCase() === "manual";

  const currentSubject = String(
    isManualEntry
      ? manualSelectedSubject || ""
      : projectSubjects[positionCounter] || ""
  ).trim();

  const availableManualSubjects = projectSubjects.filter(
    (subject) =>
      !completedSubjects.some(
        (completedSubject) =>
          normalizeSubjectColumn(completedSubject) === normalizeSubjectColumn(subject)
      )
  );

  // Progress calculations
  const totalStudents = originalStudents.length;
  const studentsLeft = allStudents.length;
  const studentsAdded = Math.max(0, totalStudents - studentsLeft);

  const progressPercentage =
    totalStudents > 0
      ? (studentsAdded / totalStudents) * 100
      : 0;

  // Correct Supabase tables
  const getStudentTable = (method: string) => {
    if (method === "jhs") return "jhs_students";
    if (method === "custom") return "jhs_students";
    if (method === "primary") return "primary_students";
    return null;
  };

  const getSubjectTable = (method: string) => {
    if (method === "jhs") return "jhs_subjects";
    if (method === "primary") return "primary_subjects";
    return null;
  };

  const getClassTextTable = (method: string) => {
    if (method === "jhs") return "jhs_classText";
    if (method === "primary") return "primary_classText";
    return null;
  };

  // Restore the exact project and its saved progress.
  const restoreProject = useCallback(async (silent = false) => {
    if (lastProjectIdRef.current !== activeProjectId) {
      lastProjectIdRef.current = activeProjectId;
      userSelectedStageRef.current = null;
      activeStageRef.current = "examination";
    }

    if (!silent) {
      userSelectedStageRef.current = null;
      setIsRestoringProgress(true);
      setIsSwitchingToExamination(false);
      setProject(null);
      setProjectSubjects([]);
      setCustomSubjectDetails([]);
      setCustomStudentSubjects([]);
      setCustomStudentSubjectRecords([]);
      setSubjectRecords([]);
      setCompletedSubjects([]);
      setScoreStage("examination");
      activeStageRef.current = "examination";
      setShowScoreStageChoice(false);
      setClassTextRecords([]);
      setExaminationRecords([]);
      setManualSelectedSubject(null);
      setPositionCounter(0);
      setOriginalStudents([]);
      setAllStudents([]);
      setFeedback(null);
    }

    try {
      if (!activeProjectId) {
        throw new Error("Project ID is missing.");
      }

      // 1. Fetch the project we were previously working on.
      const { data: projectData, error: projectError } =
        await supabase
          .from("projects")
          .select("*")
          .eq("id", activeProjectId)
          .single();

      if (projectError) throw projectError;

      if (!projectData) {
        throw new Error("This project could not be found.");
      }

      setProject(projectData);

      const method = String(projectData.method || "").toLowerCase();
      const isCustomMethod = method === "custom";

      const studentTable = getStudentTable(method);
      const subjectTable = isCustomMethod
        ? null
        : getSubjectTable(method);

      if (!studentTable || (!isCustomMethod && !subjectTable)) {
        throw new Error(`Invalid project method: ${method}.`);
      }

      // 2. Fetch ALL students belonging to this project.
      // This includes students added after the project started.
      const { data: students, error: studentsError } =
        await supabase
          .from(studentTable)
          .select("*")
          .eq("project_id", activeProjectId);

      if (studentsError) throw studentsError;

      const projectStudents = (students || []) as Student[];

      setOriginalStudents(projectStudents);

      // 3. Fetch their saved subject records.
      let subjectRecords: SubjectRecord[] = [];
      let classTextRecords: SubjectRecord[] = [];
      const classTextEnabled = projectData.class_text === true;
      const classTextTable =
        classTextEnabled && !isCustomMethod
        ? getClassTextTable(method)
        : null;

      if (classTextEnabled && !isCustomMethod && !classTextTable) {
        throw new Error(`Invalid project method for Class Scores: ${method}.`);
      }

      if (projectStudents.length > 0 && subjectTable) {
        const studentIds = projectStudents.map(
          (student) => student.id
        );

        const { data, error } = await supabase
          .from(subjectTable)
          .select("*")
          .in("student_id", studentIds);

        if (error) throw error;

        subjectRecords = (data || []) as SubjectRecord[];

        if (classTextTable) {
          const {
            data: classTextData,
            error: classTextError,
          } = await supabase
            .from(classTextTable)
            .select("*")
            .in("student_id", studentIds);

          if (classTextError) throw classTextError;

          classTextRecords = (classTextData || []) as SubjectRecord[];
        }
      }

      // 4. Discover the subject columns.
      const manualEntry =
        String(projectData.entryMethod || "automatic").toLowerCase() ===
        "manual";
      let customSubjects: ProjectSubjectDefinition[] = [];
      let customStudentRecords: CustomStudentSubjects[] = [];
      let customStudentSubjectRecords: CustomStudentSubjectRecord[] = [];
      let subjects: string[];

      if (isCustomMethod) {
        const numericProjectId = Number(projectData.id);

        if (!Number.isSafeInteger(numericProjectId) || numericProjectId <= 0) {
          throw new Error("The custom project ID is invalid.");
        }

        const [
          definitions,
          studentRecords,
          studentSubjectRecords,
        ] = await Promise.all([
          getProjectSubjectDefinitions(numericProjectId),
          getCustomStudentSubjects(numericProjectId),
          getCustomStudentSubjectRecords(numericProjectId),
        ]);
        customStudentRecords = studentRecords;
        customStudentSubjectRecords = studentSubjectRecords;
        const subjectNames = Array.from(
          new Set(
            [
              ...definitions.map((subject) => subject.subject_name),
              ...studentRecords.flatMap((student) =>
                student.subjects.map((subject) => subject.subject_name)
              ),
              ...(Array.isArray(projectData.custom_subjects)
                ? projectData.custom_subjects.map((subject: unknown) =>
                    typeof subject === "string"
                      ? subject
                      : String(
                          (subject as { subject_name?: unknown })?.subject_name ?? ""
                        )
                  )
                : []),
            ]
              .map((subjectName) => subjectName.trim())
              .filter(Boolean)
          )
        );
        customSubjects = subjectNames.map((subjectName) => {
          const definition = definitions.find(
            (item) =>
              normalizeSubjectColumn(item.subject_name) ===
              normalizeSubjectColumn(subjectName)
          );

          if (!definition) {
            throw new Error(
              `The custom subject "${subjectName}" is missing from this project.`
            );
          }

          return {
            id: definition.id,
            subject_name: subjectName,
          };
        });
        subjects = Array.from(
          new Set(
            subjectNames
              .map((subjectName) => subjectName.trim())
              .filter(Boolean)
          )
        );
      } else {
        let subjectSource = subjectRecords[0] || null;

        if (!subjectSource && subjectTable) {
          const { data, error } = await supabase
            .from(subjectTable)
            .select("*")
            .limit(1);

          if (error) throw error;

          subjectSource = data?.[0] || null;
        }

        subjects = subjectSource
          ? Object.keys(subjectSource).filter(
              (column) => !METADATA_COLUMNS.has(column.trim().toLowerCase())
            )
          : [];

        if (subjects.length === 0) {
          subjects = fallbackSubjectsByMethod[method] || [];
        }
      }

      if (subjects.length === 0) {
        throw new Error(
          isCustomMethod
            ? "No custom subjects are configured for this project."
            : `Could not detect subject columns in ${subjectTable}.`
        );
      }

      setCustomSubjectDetails(customSubjects);
      setCustomStudentSubjects(customStudentRecords);
      setCustomStudentSubjectRecords(customStudentSubjectRecords);
      const classTextComplete =
        classTextEnabled &&
        (isCustomMethod
          ? projectStudents.length > 0 &&
            subjects.every((subject) =>
              projectStudents.every((student) =>
                hasCustomSubjectStageMark(
                  customStudentSubjectRecords,
                  customStudentRecords,
                  student.id,
                  subject,
                  "class_text"
                )
              )
            )
          : areAllStudentsComplete(projectStudents, classTextRecords, subjects));
      const examinationComplete = isCustomMethod
        ? projectStudents.length > 0 &&
          subjects.every((subject) =>
            projectStudents.every((student) =>
              hasCustomSubjectStageMark(
                customStudentSubjectRecords,
                customStudentRecords,
                student.id,
                subject,
                "examination"
              )
            )
          )
        : areAllStudentsComplete(projectStudents, subjectRecords, subjects);
      const classTextHasProgress = isCustomMethod
        ? projectStudents.some((student) =>
            subjects.some((subject) =>
              hasCustomSubjectStageMark(
                customStudentSubjectRecords,
                customStudentRecords,
                student.id,
                subject,
                "class_text"
              )
            )
          )
        : hasAnyEnteredScore(classTextRecords, subjects);

      const examinationHasProgress = isCustomMethod
        ? projectStudents.some((student) =>
            subjects.some((subject) =>
              hasCustomSubjectStageMark(
                customStudentSubjectRecords,
                customStudentRecords,
                student.id,
                subject,
                "examination"
              )
            )
          )
        : hasAnyEnteredScore(subjectRecords, subjects);

      const previousStage = activeStageRef.current;
      const chosenStage = userSelectedStageRef.current;
      const chosenStageIncomplete =
        chosenStage === "class_text"
          ? !classTextComplete
          : chosenStage === "examination"
            ? !examinationComplete
            : false;

      let activeStage: ScoreStage = "examination";
      let needsScoreStageChoice = false;

      if (classTextEnabled && !classTextComplete && !examinationComplete) {
        if (silent && chosenStage && chosenStageIncomplete) {
          activeStage = chosenStage;
          needsScoreStageChoice = false;
        } else if (classTextHasProgress && !examinationHasProgress) {
          activeStage = "class_text";
        } else if (examinationHasProgress && !classTextHasProgress) {
          activeStage = "examination";
        } else {
          activeStage = chosenStage ?? "class_text";
          needsScoreStageChoice = !chosenStage;
        }
      } else if (classTextEnabled && !classTextComplete) {
        activeStage = "class_text";
        userSelectedStageRef.current = null;
      } else if (classTextEnabled && !examinationComplete) {
        activeStage = "examination";
        userSelectedStageRef.current = null;
      } else {
        activeStage = "examination";
        userSelectedStageRef.current = null;
      }

      setShowScoreStageChoice(needsScoreStageChoice);
      setClassTextRecords(classTextRecords);
      setExaminationRecords(subjectRecords);
      const activeSubjectRecords =
        activeStage === "class_text"
          ? classTextRecords
          : subjectRecords;

      const stageJustSwitched =
        classTextEnabled &&
        !needsScoreStageChoice &&
        ((classTextComplete && !examinationComplete) ||
          (examinationComplete && !classTextComplete)) &&
        (!silent || previousStage !== activeStage);

      if (stageJustSwitched) {
        if (previousStage !== activeStage) {
          clearManualSubject(activeProjectId, previousStage);
          setManualSelectedSubject(null);
        }
        await showStageTransition(activeStage);
        setFeedback({
          type: "success",
          message:
            activeStage === "examination"
              ? "Class Scores are complete. Continue with Examination Scores."
              : "Examination Scores are complete. Continue with Class Scores.",
        });
      }

      activeStageRef.current = activeStage;
      setScoreStage(activeStage);
      setProjectSubjects(subjects);
      setSubjectRecords(activeSubjectRecords);

      if (needsScoreStageChoice) {
        return;
      }

      if (manualEntry) {
        const completed = isCustomMethod
          ? subjects.filter(
              (subject) =>
                projectStudents.length > 0 &&
                projectStudents.every((student) =>
                  hasCustomSubjectStageMark(
                    customStudentSubjectRecords,
                    customStudentRecords,
                    student.id,
                    subject,
                    activeStage
                  )
                )
            )
          : subjects.filter((subject) => {
              if (projectStudents.length === 0) return false;

              return projectStudents.every((student) => {
                const record = activeSubjectRecords.find(
                  (item) => String(item.student_id) === String(student.id)
                );

                return isEnteredMark(getRecordMark(record, subject));
              });
            });
        const completedSubjectNames = completed.map(normalizeSubjectColumn);
        const savedIndex = Number(projectData.index ?? 0);

        if (
          !Number.isInteger(savedIndex) ||
          savedIndex < 0 ||
          savedIndex > subjects.length
        ) {
          throw new Error("The saved project index is invalid.");
        }

        setCompletedSubjects(completed);
        const indexedManualSubject =
          savedIndex > 0 ? subjects[savedIndex - 1] : null;
        const storedSubjectName = readManualSubject(
          activeProjectId,
          activeStage
        );
        const storedManualSubject = storedSubjectName
          ? subjects.find(
              (subject) =>
                normalizeSubjectColumn(subject) === normalizeSubjectColumn(storedSubjectName)
            )
          : null;
        const completedSubjectSet = new Set(completedSubjectNames);
        const savedManualSubject = [
          storedManualSubject,
          indexedManualSubject,
        ].find(
          (subject) =>
            subject &&
            !completedSubjectSet.has(normalizeSubjectColumn(subject))
        ) ?? null;

        if (
          projectStudents.length > 0 &&
          completed.length === subjects.length
        ) {
          clearManualSubject(activeProjectId, activeStage);

          const { error: completeError } = await supabase
            .from("projects")
            .update({ index: subjects.length })
            .eq("id", activeProjectId);

          if (completeError) throw completeError;

          if (isCustomMethod) {
            router.replace(
              `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
            );
            return;
          }

          router.replace(
            `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
          );
          return;
        }

        if (isCustomMethod) {
          if (savedManualSubject) {
            const subjectIndex = subjects.findIndex(
              (subject) =>
                normalizeSubjectColumn(subject) ===
                normalizeSubjectColumn(savedManualSubject)
            );

            setManualSelectedSubject(savedManualSubject);
            setPositionCounter(subjectIndex);
            setAllStudents(
              projectStudents.filter(
                (student) =>
                  !hasCustomSubjectStageMark(
                    customStudentSubjectRecords,
                    customStudentRecords,
                    student.id,
                    savedManualSubject,
                    activeStage
                  )
              )
            );
          } else {
            clearManualSubject(activeProjectId, activeStage);
            setManualSelectedSubject(null);
            setPositionCounter(0);
            setAllStudents(projectStudents);
          }

          return;
        }

        if (
          savedManualSubject &&
          !completedSubjectNames.includes(normalizeSubjectColumn(savedManualSubject))
        ) {
          const savedManualSubjectIndex = subjects.findIndex(
            (subject) =>
              normalizeSubjectColumn(subject) === normalizeSubjectColumn(savedManualSubject)
          );

          setManualSelectedSubject(savedManualSubject);
          setPositionCounter(savedManualSubjectIndex);
          setAllStudents(
            getStudentsWithoutSubjectMark(
              projectStudents,
              activeSubjectRecords,
              savedManualSubject
            )
          );
        } else {
          clearManualSubject(activeProjectId, activeStage);
          setManualSelectedSubject(null);
          setPositionCounter(0);
          setAllStudents(projectStudents);

          if (savedIndex > 0) {
            const { error: clearIndexError } = await supabase
              .from("projects")
              .update({ index: 0 })
              .eq("id", activeProjectId);

            if (clearIndexError) throw clearIndexError;
          }
        }

        return;
      }

      // 5. Read the last saved project position.
      const savedIndex = Number(projectData.index ?? 0);

      if (
        !Number.isInteger(savedIndex) ||
        savedIndex < 0 ||
        savedIndex > subjects.length
      ) {
        throw new Error("The saved project index is invalid.");
      }

      if (isCustomMethod) {
        const nextSubjectIndex = subjects.findIndex(
          (subject) =>
            projectStudents.length > 0 &&
            projectStudents.some(
              (student) =>
                !hasCustomSubjectStageMark(
                  customStudentSubjectRecords,
                  customStudentRecords,
                  student.id,
                  subject,
                  activeStage
                )
            )
        );
        const recoveredIndex =
          nextSubjectIndex < 0 ? subjects.length : nextSubjectIndex;
        const recoveredStudents =
          nextSubjectIndex < 0
            ? []
            : projectStudents.filter(
                (student) =>
                  !hasCustomSubjectStageMark(
                    customStudentSubjectRecords,
                    customStudentRecords,
                    student.id,
                    subjects[nextSubjectIndex],
                    activeStage
                  )
              );

        setPositionCounter(recoveredIndex);
        setAllStudents(recoveredStudents);

        if (recoveredIndex !== savedIndex) {
          const { error: progressError } = await supabase
            .from("projects")
            .update({ index: recoveredIndex })
            .eq("id", activeProjectId);

          if (progressError) throw progressError;
        }

        if (projectStudents.length > 0 && recoveredIndex >= subjects.length) {
          router.replace(
            `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
          );
        }

        return;
      }

      // 6. Find the earliest subject with unfinished students.
      // The saved index may be ahead of a newly added student's progress.
      let nextPosition = -1;
      let nextStudents: Student[] = [];

      for (let i = 0; i < subjects.length; i++) {
        const subject = subjects[i];

        const completedIds = new Set(
          activeSubjectRecords
            .filter((record) => isEnteredMark(getRecordMark(record, subject)))
            .map((record) => String(record.student_id))
        );

        const remaining = projectStudents.filter(
          (student) => !completedIds.has(String(student.id))
        );

        if (remaining.length > 0) {
          nextPosition = i;
          nextStudents = remaining;
          break;
        }
      }

      // 7. All subjects are completed.
      if (nextPosition === -1) {
        const { error } = await supabase
          .from("projects")
          .update({ index: subjects.length })
          .eq("id", activeProjectId);

        if (error) throw error;

        router.replace(
          `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
        );
        return;
      }

      // 8. Keep the database project index synchronized.
      if (nextPosition !== savedIndex) {
        const { error } = await supabase
          .from("projects")
          .update({ index: nextPosition })
          .eq("id", activeProjectId);

        if (error) throw error;
      }

      // 9. Restore the correct subject and remaining students.
      setPositionCounter(nextPosition);
      setAllStudents(nextStudents);
    } catch (error) {
      console.error("RESTORE PROJECT ERROR:", error);

      setFeedback({
        type: "error",
        message: getSupabaseErrorMessage(
          error,
          "We couldn't load this project right now. Please check your internet connection and refresh the page."
        ),
      });
    } finally {
      if (!silent) {
        setIsRestoringProgress(false);
      }
    }
  }, [activeProjectId, router]);

  // Restore whenever the active project changes.
  useEffect(() => {
    restoreProject();

    return () => {
      if (arithmeticHintTimeoutRef.current) {
        clearTimeout(arithmeticHintTimeoutRef.current);
      }
    };
  }, [restoreProject]);

  useEffect(() => {
    let refreshTimeout: ReturnType<typeof setTimeout> | null = null;
    const refreshSharedProgress = () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      refreshTimeout = setTimeout(() => {
        void restoreProject(true);
      }, 120);
    };

    const channel = supabase
      .channel(`easeway-project-progress-${activeProjectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "projects", filter: `id=eq.${activeProjectId}` },
        refreshSharedProgress
      );

    const projectScopedTables = [
      "jhs_students",
      "primary_students",
      "jhs_subjects",
      "primary_subjects",
      "jhs_classText",
      "primary_classText",
      "custom_student",
      "project_subjects",
    ];

    for (const table of projectScopedTables) {
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: `project_id=eq.${activeProjectId}`,
        },
        refreshSharedProgress
      );
    }

    channel.on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "custom_student_subject",
      },
      refreshSharedProgress
    );

    channel.subscribe();

    return () => {
      if (refreshTimeout) clearTimeout(refreshTimeout);
      void supabase.removeChannel(channel);
    };
  }, [activeProjectId, restoreProject]);

  useEffect(() => {
    if (
      isRestoringProgress ||
      !project ||
      !currentSubject ||
      studentsLeft === 0
    ) {
      return;
    }

    const hintStorageKey = `easeway-marks-arithmetic-hint-${activeProjectId}`;

    try {
      if (window.sessionStorage.getItem(hintStorageKey) === "shown") {
        return;
      }
      window.sessionStorage.setItem(hintStorageKey, "shown");
    } catch (error) {
      console.error("SAVE ARITHMETIC TIP DISPLAY ERROR:", error);
    }

    arithmeticHintTimeoutRef.current = setTimeout(() => {
      setShowArithmeticHint(true);
      arithmeticHintTimeoutRef.current = setTimeout(() => {
        setShowArithmeticHint(false);
        arithmeticHintTimeoutRef.current = null;
      }, 8000);
    }, 0);
  }, [
    activeProjectId,
    currentSubject,
    isRestoringProgress,
    project,
    studentsLeft,
  ]);

  const handleScoreStageChoice = async (stage: ScoreStage) => {
    if (isSwitchingToExamination) return;
    userSelectedStageRef.current = stage;
    activeStageRef.current = stage;
    await showStageTransition(stage, true, "choice");

    const activeRecords =
      stage === "class_text" ? classTextRecords : examinationRecords;

    setShowScoreStageChoice(false);
    setScoreStage(stage);
    setSubjectRecords(activeRecords);
    setPositionCounter(0);
    setManualSelectedSubject(null);

    const completed = isCustomProject
      ? projectSubjects.filter((subject) =>
          originalStudents.length > 0 &&
          originalStudents.every((student) =>
            hasCustomSubjectStageMark(
              customStudentSubjectRecords,
              customStudentSubjects,
              student.id,
              subject,
              stage
            )
          )
        )
      : projectSubjects.filter((subject) =>
          originalStudents.length > 0 &&
          originalStudents.every((student) =>
            isEnteredMark(
              getRecordMark(
                activeRecords.find(
                  (record) => String(record.student_id) === String(student.id)
                ),
                subject
              )
            )
          )
        );

    setCompletedSubjects(completed);

    if (isManualEntry) {
      setAllStudents(originalStudents);
      setFeedback({
        type: "success",
        message:
          stage === "class_text"
            ? "Choose a subject to enter Class Scores."
            : "Choose a subject to enter examination marks.",
      });
    } else {
      const firstIncompleteIndex = projectSubjects.findIndex((subject) =>
        originalStudents.some((student) =>
          isCustomProject
            ? !hasCustomSubjectStageMark(
                customStudentSubjectRecords,
                customStudentSubjects,
                student.id,
                subject,
                stage
              )
            : !isEnteredMark(
                getRecordMark(
                  activeRecords.find(
                    (record) => String(record.student_id) === String(student.id)
                  ),
                  subject
                )
              )
        )
      );

      setPositionCounter(firstIncompleteIndex >= 0 ? firstIncompleteIndex : 0);
      setAllStudents(
        firstIncompleteIndex >= 0
          ? isCustomProject
            ? originalStudents.filter(
                (student) =>
                  !hasCustomSubjectStageMark(
                    customStudentSubjectRecords,
                    customStudentSubjects,
                    student.id,
                    projectSubjects[firstIncompleteIndex],
                    stage
                  )
              )
            : getStudentsWithoutSubjectMark(
                originalStudents,
                activeRecords,
                projectSubjects[firstIncompleteIndex]
              )
          : []
      );
    }
  };

  const handleManualSubjectSelect = (subject: string) => {
    if (
      completedSubjects.some(
        (completedSubject) =>
          normalizeSubjectColumn(completedSubject) === normalizeSubjectColumn(subject)
      )
    ) {
      return;
    }

    const subjectIndex = projectSubjects.indexOf(subject);

    if (subjectIndex < 0) {
      setFeedback({
        type: "error",
        message: "That subject is not available for this project.",
      });
      return;
    }

    setFeedback(null);
    saveManualSubject(activeProjectId, scoreStage, subject);
    setManualSelectedSubject(subject);
    setPositionCounter(subjectIndex);
    setAllStudents(
      isCustomProject
        ? originalStudents.filter(
            (student) =>
              !hasCustomSubjectStageMark(
                customStudentSubjectRecords,
                customStudentSubjects,
                student.id,
                subject,
                scoreStage
              )
          )
        : getStudentsWithoutSubjectMark(
            originalStudents,
            subjectRecords,
            subject
          )
    );
    setStudentName("");
    setMarks("");
  };

  const handleSelectStudent = (fullName: string) => {
    setStudentName(fullName);
    setMarks("");
    setFeedback(null);
    setShowStudents(false);
    requestAnimationFrame(() => marksInputRef.current?.focus());
  };

  // Save student marks.
  const handleAddStudent = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (loading || isRestoringProgress || studentsLeft === 0) return;

    setFeedback(null);

    const fullName = studentName.trim();
    const numericMarks = evaluateMarksExpression(marks);

    if (!fullName) {
      setFeedback({
        type: "error",
        message: "Please enter the student's full name.",
      });
      return;
    }

    if (
      numericMarks === null ||
      numericMarks < 0 ||
      numericMarks > 100
    ) {
      setFeedback({
        type: "error",
        message:
          numericMarks !== null && numericMarks > 100
            ? "Marks cannot be more than 100%."
            : "Please enter a valid mark or arithmetic expression symbols.",
      });
      return;
    }

    if (!currentSubject) {
      setFeedback({
        type: "error",
        message: "No subject is currently available.",
      });
      return;
    }

    // Find the student only inside this project's student list.
    const matchedStudent = allStudents.find(
      (student) =>
        String(student.full_name || "").trim().toLowerCase() ===
        fullName.toLowerCase()
    );

    if (!matchedStudent) {
      setFeedback({
        type: "error",
        message:
          `Student "${fullName}" does not exist in this project ` +
          "or has already completed this subject.",
      });
      return;
    }

    const subjectTable = isCustomProject
      ? null
      : scoreStage === "class_text"
        ? getClassTextTable(projectMethod)
        : getSubjectTable(projectMethod);

    if (!isCustomProject && !subjectTable) {
      setFeedback({
        type: "error",
        message: "The project method is invalid.",
      });
      return;
    }

    setLoading(true);

    try {
      if (isCustomProject) {
        const numericProjectId = Number(activeProjectId);

        if (!Number.isSafeInteger(numericProjectId) || numericProjectId <= 0) {
          throw new Error("The custom project ID is invalid.");
        }

        const numericStudentId = Number(matchedStudent.id);

        if (
          !Number.isSafeInteger(numericStudentId) ||
          numericStudentId <= 0
        ) {
          throw new Error("The selected student ID is invalid.");
        }

        const customSubject = customSubjectDetails.find(
          (subject) =>
            normalizeSubjectColumn(subject.subject_name) ===
            normalizeSubjectColumn(currentSubject)
        );

        if (!customSubject) {
          throw new Error(
            `The custom subject "${currentSubject}" is not available.`
          );
        }

        await saveCustomStudentSubjectMark(
          numericProjectId,
          numericStudentId,
          matchedStudent.full_name,
          customSubject.id,
          currentSubject,
          scoreStage,
          numericMarks
        );

        const [
          refreshedStudentRecords,
          refreshedStudentSubjectRecords,
          refreshedDefinitions,
        ] = await Promise.all([
          getCustomStudentSubjects(numericProjectId),
          getCustomStudentSubjectRecords(numericProjectId),
          getProjectSubjectDefinitions(numericProjectId),
        ]);
        const savedRecord = refreshedStudentSubjectRecords.find(
          (record) =>
            String(record.student_id) === String(numericStudentId) &&
            record.project_subjects_id === customSubject.id
        );
        const savedRawValue =
          scoreStage === "class_text"
            ? savedRecord?.class_text
            : savedRecord?.marks;
        const savedValue = Number(savedRawValue);

        if (
          !savedRecord ||
          savedRawValue === null ||
          savedRawValue === undefined ||
          (scoreStage === "class_text" &&
            numericMarks === 0 &&
            String(savedRawValue) !== "0.0") ||
          !Number.isFinite(savedValue) ||
          savedValue !== numericMarks
        ) {
          throw new Error(
            `The ${scoreStage === "class_text" ? "Class Scores" : "exam score"} could not be verified as saved. Please try again.`
          );
        }

        const refreshedNames = Array.from(
          new Set(
            [
              ...refreshedDefinitions.map((subject) => subject.subject_name),
              ...refreshedStudentRecords.flatMap((student) =>
                student.subjects.map((subject) => subject.subject_name)
              ),
            ]
              .map((subjectName) => subjectName.trim())
              .filter(Boolean)
          )
        );

        if (refreshedNames.length === 0) {
          throw new Error("No custom subjects are configured for this project.");
        }

        const refreshedSubjectDetails = refreshedNames.map((subjectName) => {
          const definition = refreshedDefinitions.find(
            (subject) =>
              normalizeSubjectColumn(subject.subject_name) ===
              normalizeSubjectColumn(subjectName)
          );

          if (!definition) {
            throw new Error(
              `The custom subject "${subjectName}" is missing from this project.`
            );
          }

          return {
            id: definition.id,
            subject_name: subjectName,
          };
        });

        setCustomStudentSubjects(refreshedStudentRecords);
        setCustomStudentSubjectRecords(refreshedStudentSubjectRecords);
        setProjectSubjects(refreshedNames);
        setCustomSubjectDetails(refreshedSubjectDetails);
        setStudentName("");
        setMarks("");

        const stageIsComplete = (subject: string) =>
          originalStudents.length > 0 &&
          originalStudents.every((student) =>
            hasCustomSubjectStageMark(
              refreshedStudentSubjectRecords,
              refreshedStudentRecords,
              student.id,
              subject,
              scoreStage
            )
          );
        const refreshedCompletedSubjects =
          refreshedNames.filter(stageIsComplete);
        setCompletedSubjects(refreshedCompletedSubjects);

        const refreshedStudentsLeft = originalStudents.filter(
          (student) =>
            !hasCustomSubjectStageMark(
              refreshedStudentSubjectRecords,
              refreshedStudentRecords,
              student.id,
              currentSubject,
              scoreStage
            )
        );

        if (isManualEntry) {
          setAllStudents(refreshedStudentsLeft);

          if (refreshedStudentsLeft.length === 0) {
            setManualSelectedSubject(null);
            setPositionCounter(0);
            setAllStudents(originalStudents);

            if (refreshedCompletedSubjects.length === refreshedNames.length) {
              if (
                scoreStage === "examination" &&
                project.class_text === true
              ) {
                const classComplete = isCustomProject
                  ? originalStudents.length > 0 &&
                    refreshedNames.every((subject) =>
                      originalStudents.every((student) =>
                        hasCustomSubjectStageMark(
                          refreshedStudentSubjectRecords,
                          refreshedStudentRecords,
                          student.id,
                          subject,
                          "class_text"
                        )
                      )
                    )
                  : areAllStudentsComplete(
                      originalStudents,
                      classTextRecords,
                      refreshedNames
                    );

                if (!classComplete) {
                  clearManualSubject(activeProjectId, "examination");
                  await showStageTransition("class_text");
                  userSelectedStageRef.current = null;
                  activeStageRef.current = "class_text";
                  setScoreStage("class_text");
                  setSubjectRecords(classTextRecords);
                  setCompletedSubjects([]);
                  setManualSelectedSubject(null);
                  setPositionCounter(0);
                  setAllStudents(originalStudents);
                  setFeedback({
                    type: "success",
                    message:
                      "Examination Scores are complete. Continue with Class Scores.",
                  });
                  return;
                }
              }

              if (
                scoreStage === "class_text" &&
                project.class_text === true
              ) {
                let examinationComplete = false;

                if (isCustomProject) {
                  examinationComplete =
                    originalStudents.length > 0 &&
                    refreshedNames.every((subject) =>
                      originalStudents.every((student) =>
                        hasCustomSubjectStageMark(
                          refreshedStudentSubjectRecords,
                          refreshedStudentRecords,
                          student.id,
                          subject,
                          "examination"
                        )
                      )
                    );
                } else {
                  const examinationTable = getSubjectTable(projectMethod);
                  if (examinationTable) {
                    const { data: examRows, error: examError } =
                      await supabase
                        .from(examinationTable)
                        .select("*");
                    if (examError) throw examError;
                    examinationComplete = areAllStudentsComplete(
                      originalStudents,
                      (examRows ?? []) as SubjectRecord[],
                      refreshedNames
                    );
                  }
                }

                if (examinationComplete) {
                  clearManualSubject(activeProjectId, "class_text");
                  const { error: completeError } = await supabase
                    .from("projects")
                    .update({ index: refreshedNames.length })
                    .eq("id", activeProjectId);
                  if (completeError) throw completeError;
                  router.replace(
                    `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
                  );
                  return;
                }

                clearManualSubject(activeProjectId, "class_text");
                await showStageTransition("examination");
                userSelectedStageRef.current = null;
                activeStageRef.current = "examination";
                setScoreStage("examination");
                setCompletedSubjects([]);
                setFeedback({
                  type: "success",
                  message:
                    "Class Scores are complete. Choose a subject to enter examination marks.",
                });
                return;
              }

              const { error: completeError } = await supabase
                .from("projects")
                .update({ index: refreshedNames.length })
                .eq("id", activeProjectId);

              if (completeError) throw completeError;

              router.replace(
                `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
              );
              return;
            }

            setFeedback({
              type: "success",
              message: `${currentSubject} is complete. Choose another subject.`,
            });
          } else {
            setFeedback({
              type: "success",
              message: `${matchedStudent.full_name}'s ${currentSubject} mark was saved.`,
            });
          }

          return;
        }

        if (refreshedStudentsLeft.length > 0) {
          setAllStudents(refreshedStudentsLeft);
          setFeedback({
            type: "success",
            message: `${matchedStudent.full_name}'s ${currentSubject} mark was saved.`,
          });
          return;
        }

        const nextSubjectIndex = refreshedNames.findIndex(
          (subject) =>
            originalStudents.length > 0 &&
            originalStudents.some(
              (student) =>
                !hasCustomSubjectStageMark(
                  refreshedStudentSubjectRecords,
                  refreshedStudentRecords,
                  student.id,
                  subject,
                  scoreStage
                )
            )
        );

        if (nextSubjectIndex >= 0) {
          const nextSubject = refreshedNames[nextSubjectIndex];
          const { error: progressError } = await supabase
            .from("projects")
            .update({ index: nextSubjectIndex })
            .eq("id", activeProjectId);

          if (progressError) throw progressError;

          setPositionCounter(nextSubjectIndex);
          setAllStudents(
            originalStudents.filter(
              (student) =>
                !hasCustomSubjectStageMark(
                  refreshedStudentSubjectRecords,
                  refreshedStudentRecords,
                  student.id,
                  nextSubject,
                  scoreStage
                )
            )
          );
          setFeedback({
            type: "success",
            message: `${currentSubject} is complete. Continue with ${nextSubject}.`,
          });
          return;
        }

        if (
          scoreStage === "examination" &&
          project.class_text === true
        ) {
          const classComplete = isCustomProject
            ? originalStudents.length > 0 &&
              refreshedNames.every((subject) =>
                originalStudents.every((student) =>
                  hasCustomSubjectStageMark(
                    refreshedStudentSubjectRecords,
                    refreshedStudentRecords,
                    student.id,
                    subject,
                    "class_text"
                  )
                )
              )
            : areAllStudentsComplete(
                originalStudents,
                classTextRecords,
                refreshedNames
              );

          if (!classComplete) {
            await showStageTransition("class_text");
            userSelectedStageRef.current = null;
            activeStageRef.current = "class_text";
            setScoreStage("class_text");
            setSubjectRecords(classTextRecords);
            setCompletedSubjects([]);
            setPositionCounter(0);
            setAllStudents(originalStudents);
            setFeedback({
              type: "success",
              message:
                "Examination Scores are complete. Continue with Class Scores.",
            });
            return;
          }
        }

        if (scoreStage === "class_text" && project.class_text === true) {
          let examinationComplete = false;

          if (isCustomProject) {
            examinationComplete =
              originalStudents.length > 0 &&
              refreshedNames.every((subject) =>
                originalStudents.every((student) =>
                  hasCustomSubjectStageMark(
                    refreshedStudentSubjectRecords,
                    refreshedStudentRecords,
                    student.id,
                    subject,
                    "examination"
                  )
                )
              );
          } else {
            const examinationTable = getSubjectTable(projectMethod);
            if (examinationTable) {
              const { data: examRows, error: examError } =
                await supabase
                  .from(examinationTable)
                  .select("*");
              if (examError) throw examError;
              examinationComplete = areAllStudentsComplete(
                originalStudents,
                (examRows ?? []) as SubjectRecord[],
                refreshedNames
              );
            }
          }

          if (examinationComplete) {
            clearManualSubject(activeProjectId, "class_text");
            const { error: completeError } = await supabase
              .from("projects")
              .update({ index: refreshedNames.length })
              .eq("id", activeProjectId);
            if (completeError) throw completeError;
            setAllStudents([]);
            router.replace(
              `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
            );
            return;
          }

          clearManualSubject(activeProjectId, "class_text");
          const { error: progressError } = await supabase
            .from("projects")
            .update({ index: 0 })
            .eq("id", activeProjectId);

          if (progressError) throw progressError;

          setPositionCounter(0);
          setAllStudents(originalStudents);
          await showStageTransition("examination");
          userSelectedStageRef.current = null;
          activeStageRef.current = "examination";
          setScoreStage("examination");
          setCompletedSubjects([]);
          setFeedback({
            type: "success",
            message:
              "Class Scores are complete. Examination entry is ready.",
          });
          return;
        }

        const { error: completeError } = await supabase
          .from("projects")
          .update({ index: refreshedNames.length })
          .eq("id", activeProjectId);

        if (completeError) throw completeError;

        setAllStudents([]);
        router.replace(
          `/home/project/final?projectId=${encodeURIComponent(activeProjectId)}`
        );
        return;
      }

      if (!subjectTable) {
        throw new Error("The project subject table is unavailable.");
      }

      // 1. Check whether this student already has a subject row.
      const { data: existingRecord, error: findError } =
        await supabase
          .from(subjectTable)
          .select("id, student_id")
          .eq("student_id", matchedStudent.id)
          .maybeSingle();

      if (findError) throw findError;

      const markData = {
        [normalizeSubjectColumn(currentSubject)]: numericMarks,
      };

      // 2. Update an existing record.
      if (existingRecord) {
        const { error: updateError } = await supabase
          .from(subjectTable)
          .update(markData)
          .eq("student_id", matchedStudent.id);

        if (updateError) throw updateError;
      } else {
        // 3. Create a new record if this is a newly added student.
        const { error: insertError } = await supabase
          .from(subjectTable)
          .insert({
            ...(scoreStage === "class_text"
              ? { id: matchedStudent.id }
              : {}),
            student_id: matchedStudent.id,
            ...markData,
          });

        if (insertError) throw insertError;
      }

      const { data: savedRecord, error: verifyError } =
        await supabase
          .from(subjectTable)
          .select("*")
          .eq("student_id", matchedStudent.id)
          .maybeSingle();

      if (verifyError) throw verifyError;

      const subjectColumn = normalizeSubjectColumn(currentSubject);
      const savedValue = Number(savedRecord?.[subjectColumn]);
      if (
        !savedRecord ||
        !Number.isFinite(savedValue) ||
        savedValue !== numericMarks
      ) {
        throw new Error(
          "The mark could not be verified as saved. Please try again."
        );
      }

      const remainingStudents = allStudents.filter(
        (student) => String(student.id) !== String(matchedStudent.id)
      );

      setStudentName("");
      setMarks("");
      setAllStudents(remainingStudents);
      setFeedback({
        type: "success",
        message: `${matchedStudent.full_name}'s ${currentSubject} mark was saved.`,
      });

      if (remainingStudents.length === 0) {
        await restoreProject(true);
      }

    } catch (error) {
      console.error("SAVE STUDENT MARKS ERROR:", error);

      setFeedback({
        type: "error",
        message: getErrorMessage(error),
      });

      // Do not reload if saving fails.
    } finally {
      setLoading(false);
    }
  };

  const transitionOverlay = isSwitchingToExamination ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[140] flex animate-in items-center justify-center bg-slate-950/30 px-4 backdrop-blur-sm fade-in duration-300"
    >
      <div className="w-full max-w-sm animate-in fade-in zoom-in-95 rounded-2xl border border-white/70 bg-white p-6 text-center shadow-2xl duration-300">
        <Loader2
          size={30}
          className="mx-auto animate-spin text-blue-700"
        />
        <p className="mt-4 text-base font-bold text-slate-900">
          {transitionNextStage === "examination"
            ? "Switching to exams"
            : "Switching to Class Scores"}
        </p>
        <p className="mt-1 text-sm text-slate-500">
          {transitionNextStage === "examination"
            ? "Preparing the examination score entry for this project..."
            : transitionReason === "choice"
              ? "Preparing the class score entry for this project..."
              : "Examination Scores are complete. Preparing your class score entry..."}
        </p>
      </div>
    </div>
  ) : null;

  // Initial loading screen.
  if (isRestoringProgress) {
    return (
      <>
        <ProjectLoading />
        {transitionOverlay}
      </>
    );
  }

  // Project loading error.
  if (!project) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-2 sm:px-3 md:px-4">
        <div className="text-center max-w-md">
          <AlertCircle
            size={35}
            className="mx-auto text-red-500 mb-3"
          />

          <h2 className="text-lg font-bold text-slate-800">
            Project Could Not Be Loaded
          </h2>

          <p className="text-sm text-slate-500 mt-2">
            {feedback?.message || "We could not find this project."}
          </p>

          <button
            type="button"
            onClick={() => router.back()}
            className="mt-5 px-5 py-2.5 rounded-xl bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 cursor-pointer"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  if (showScoreStageChoice) {
    return (
      <>
        <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/50 px-4 py-6 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="score-stage-choice-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Award size={24} />
            </div>
            <h2 id="score-stage-choice-title" className="text-xl font-bold text-slate-900">
              Which scores should you enter first?
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Choose what to continue. Both are unfinished. Both score types are still available.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleScoreStageChoice("class_text")}
                disabled={originalStudents.length === 0 || isSwitchingToExamination}
                className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-left transition hover:border-blue-400 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="block text-sm font-bold text-blue-900">Class Scores</span>
                <span className="mt-1 block text-xs text-blue-700">Enter class assessments first</span>
              </button>
              <button
                type="button"
                onClick={() => handleScoreStageChoice("examination")}
                disabled={originalStudents.length === 0 || isSwitchingToExamination}
                className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-left transition hover:border-violet-400 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="block text-sm font-bold text-violet-900">Examination Scores</span>
                <span className="mt-1 block text-xs text-violet-700">Continue with exam marks</span>
              </button>
            </div>
          </div>
        </div>
        {transitionOverlay}
      </>
    );
  }

  if (isManualEntry && !manualSelectedSubject) {
    return (
      <>
        <div className="min-h-[65vh] flex items-center justify-center px-2 py-8 sm:px-3 md:px-4">
          <div className="w-full max-w-4xl">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                {project.class_text === true
                  ? scoreStage === "class_text"
                    ? "Class Scores entry"
                    : "Examination entry"
                  : "Manual subject entry"}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">
                Choose a subject
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                {project.class_text === true
                  ? scoreStage === "class_text"
                    ? "Enter each student's class assessment score before recording examination marks."
                    : "Select a subject to enter examination marks for every student."
                  : "Select a subject to enter marks for every student."}
              </p>
            </div>
            <p className="text-sm font-medium text-slate-500">
              {completedSubjects.length} of {projectSubjects.length} subjects
              completed
            </p>
          </div>

          {feedback && (
            <div
              role="status"
              className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
                feedback.type === "success"
                  ? "border-green-100 bg-green-50 text-green-800"
                  : "border-red-100 bg-red-50 text-red-800"
              }`}
            >
              {feedback.message}
            </div>
          )}

          {availableManualSubjects.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableManualSubjects.map((subject) => {
                const studentsRemaining = isCustomProject
                  ? originalStudents.filter(
                      (student) =>
                        !hasCustomSubjectStageMark(
                          customStudentSubjectRecords,
                          customStudentSubjects,
                          student.id,
                          subject,
                          scoreStage
                        )
                    ).length
                  : getStudentsWithoutSubjectMark(
                      originalStudents,
                      subjectRecords,
                      subject
                    ).length;

                return (
                  <button
                    key={subject}
                    type="button"
                    disabled={loading || studentsRemaining === 0}
                    onClick={() => handleManualSubjectSelect(subject)}
                    className="group flex min-h-24 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      <BookOpen size={21} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-800">
                        {formatSubjectName(subject)}
                      </span>
                      <span className="mt-1 block text-xs text-slate-500">
                        {studentsRemaining} students left
                      </span>
                    </span>
                    <ArrowRight
                      size={17}
                      className="shrink-0 text-blue-600 transition-transform group-hover:translate-x-0.5"
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-green-100 bg-green-50 p-6 text-center">
              <CheckCircle2 size={26} className="mx-auto text-green-600" />
              <p className="mt-2 font-semibold text-green-800">
                All subjects are complete
              </p>
              <p className="mt-1 text-sm text-green-700">
                {isCustomProject
                  ? "Your custom subject marks have been saved."
                  : "Every student has marks for each subject."}
              </p>
            </div>
          )}
          </div>
        </div>
        {transitionOverlay}
      </>
    );
  }

  if (
    isCustomProject &&
    !isManualEntry &&
    positionCounter >= projectSubjects.length
  ) {
    return (
      <>
        <div className="min-h-[65vh] flex items-center justify-center px-4 py-8">
          <div className="w-full max-w-lg rounded-2xl border border-green-100 bg-white p-7 text-center shadow-sm">
            <CheckCircle2 size={32} className="mx-auto text-green-600" />
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              Custom subjects complete
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Marks for all custom subjects have been saved to this project.
            </p>
            <button
              type="button"
              onClick={() => router.push("/home")}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              <ArrowLeft size={16} />
              Back to Home
            </button>
          </div>
        </div>
        {transitionOverlay}
      </>
    );
  }

  // No subject available.
  if (!currentSubject) {
    return (
      <>
        <div className="min-h-[70vh] flex items-center justify-center px-2 sm:px-3 md:px-4">
          <div className="text-center max-w-md">
            <AlertCircle
              size={35}
              className="mx-auto text-red-500 mb-3"
            />

            <h2 className="text-lg font-bold text-slate-800">
              No Subject Available
            </h2>

            <p className="text-sm text-slate-500 mt-2">
              {feedback?.message ||
                "Please check your project subject configuration."}
            </p>
          </div>
        </div>
        {transitionOverlay}
      </>
    );
  }

  return (
    <>
      {transitionOverlay}
      {showArithmeticHint && (
        <div className="fixed top-5 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-in fade-in slide-in-from-top-3 duration-200">
          <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-white p-4 text-blue-900 shadow-xl">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">Quick marks tip</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                You can enter a calculation, such as 98/2 + 60/2. We&apos;ll
                calculate and save the result.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (arithmeticHintTimeoutRef.current) {
                  clearTimeout(arithmeticHintTimeoutRef.current);
                  arithmeticHintTimeoutRef.current = null;
                }
                setShowArithmeticHint(false);
              }}
              className="shrink-0 text-slate-400 transition hover:text-slate-600"
              aria-label="Dismiss arithmetic tip"
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}

      <div className="min-h-[60vh] flex items-center justify-center px-2 py-2 sm:px-3 md:px-2">
        <div className="w-full max-w-lg">
          {/* Heading */}
          <div className="text-center mb-5">
            <h2 className="text-2xl font-bold text-slate-800">
              {project.class_text === true
                ? scoreStage === "class_text"
                  ? "Enter Class Scores"
                  : "Enter Examination Marks"
                : "Enter Student Marks"}
            </h2>

            <p className="text-sm text-slate-500 mt-2">
              {project.class_text === true
                ? scoreStage === "class_text"
                  ? "Enter the class assessment total (class tests, projects, exercises, and other class work)."
                  : "Record each student's examination marks."
                : "Record each student's marks for the selected subject."}
            </p>

            <p className="text-xs font-semibold text-blue-700 mt-2">
              {project.header}
            </p>
            {isManualEntry && (
              <button
                type="button"
                onClick={() => {
                  clearManualSubject(activeProjectId, scoreStage);
                  setManualSelectedSubject(null);
                  setAllStudents(originalStudents);
                  setStudentName("");
                  setMarks("");
                  setFeedback(null);
                }}
                disabled={loading}
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-semibold text-blue-800 shadow-sm transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60 sm:w-auto"
              >
                <BookOpen size={17} />
                Choose another subject
              </button>
            )}
          </div>

          {/* Main card */}
          <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-5 sm:p-6">
            {/* Student progress */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-blue-700" />

                  <p className="text-sm font-semibold text-slate-700">
                    Student Progress
                  </p>
                </div>

                <span className="text-xs font-semibold text-blue-700">
                  {Math.round(progressPercentage)}% completed
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="bg-red-50 border border-red-100 rounded-xl p-3">
                  <p className="text-2xl font-bold text-red-600 tabular-nums">
                    {studentsLeft}
                  </p>

                  <p className="text-xs font-medium text-red-600 mt-1">
                    Students Left
                  </p>
                </div>

                <div className="bg-green-50 border border-green-100 rounded-xl p-3">
                  <p className="text-2xl font-bold text-green-600 tabular-nums">
                    {studentsAdded}
                  </p>

                  <p className="text-xs font-medium text-green-600 mt-1">
                    Students Added
                  </p>
                </div>
              </div>

              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-green-500 rounded-full transition-all duration-500"
                  style={{
                    width: `${progressPercentage}%`,
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => setShowStudents(true)}
                disabled={studentsLeft === 0 || loading}
                className="mt-3 w-full h-10 flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-red-600 text-sm font-semibold hover:bg-red-100 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Users size={16} />
                View Students Left
              </button>
            </div>

            {/* Current subject */}
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4 mb-6 flex items-center gap-3">
              <div className="w-11 h-11 shrink-0 rounded-xl bg-white flex items-center justify-center text-blue-700">
                <BookOpen size={22} />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-medium text-blue-600">
                  Current Subject
                </p>

                <h3 className="text-lg font-bold text-blue-950 capitalize truncate">
                  {currentSubject}
                </h3>
              </div>

              <div className="ml-auto text-blue-600">
                <Award size={22} />
              </div>
            </div>

            {/* Marks form */}
            <form
              onSubmit={handleAddStudent}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.preventDefault();
              }}
              className="space-y-5"
            >
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">
                  Student Full Name
                </label>

                <div className="relative">
                  <UserRound
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      setFeedback(null);
                    }}
                    placeholder="Enter student's full name"
                    disabled={loading}
                    className="w-full min-h-14 pl-11 pr-4 rounded-xl border border-slate-200 bg-white text-base text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2 capitalize">
                  {currentSubject} Marks
                </label>

                <div className="relative">
                  <Award
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                  />

                  {(() => {
                    const trimmedMarks = marks.trim();
                    const hasArithmeticOperator = /[+\-*/×÷()]/.test(trimmedMarks);
                    const previewResult = hasArithmeticOperator
                      ? evaluateMarksExpression(trimmedMarks)
                      : null;
                    const formattedPreview =
                      previewResult === null
                        ? null
                        : Number.isInteger(previewResult)
                          ? String(previewResult)
                          : String(Number(previewResult.toFixed(2)));
                    const isOutOfRange =
                      previewResult !== null &&
                      (previewResult < 0 || previewResult > 100);

                    return (
                      <>
                        <input
                          type="text"
                          inputMode="text"
                          ref={marksInputRef}
                          value={marks}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") event.preventDefault();
                          }}
                          onChange={(e) => {
                            setMarks(e.target.value.replace(/÷/g, "/").replace(/×/g, "*"));
                            setFeedback(null);
                          }}
                          onBlur={() => {
                            const result = evaluateMarksExpression(marks);

                            if (result === null) {
                              if (marks.trim()) {
                                setFeedback({
                                  type: "error",
                                  message:
                                    "Please enter a valid mark or arithmetic expression symbols.",
                                });
                              }
                              return;
                            }
                            if (result > 100) {
                              setFeedback({
                                type: "error",
                                message: "Marks cannot be more than 100%.",
                              });
                              return;
                            }
                            if (result < 0) {
                              setFeedback({
                                type: "error",
                                message:
                                  "Enter a valid mark or arithmetic expression between 0 and 100.",
                              });
                              return;
                            }

                            setMarks(String(result));
                          }}
                          placeholder="Enter marks or a calculation"
                          disabled={loading}
                          className={`w-full min-h-14 pl-11 ${
                            hasArithmeticOperator ? "pr-24" : "pr-4"
                          } rounded-xl border border-slate-200 bg-white text-base text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition disabled:opacity-60`}
                        />
                        {hasArithmeticOperator && (
                          <span
                            aria-live="polite"
                            className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 max-w-[5.25rem] truncate rounded-lg border px-2 py-1 text-xs font-semibold tabular-nums ${
                              isOutOfRange
                                ? "border-red-200 bg-red-50 text-red-600"
                                : "border-blue-100 bg-blue-50 text-blue-700"
                            }`}
                          >
                            = {formattedPreview ?? "..."}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {feedback && (
                <div
                  className={`flex items-start gap-3 p-3 rounded-xl text-sm ${
                    feedback.type === "success"
                      ? "bg-green-50 text-green-700 border border-green-100"
                      : "bg-red-50 text-red-700 border border-red-200"
                  }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2
                      size={19}
                      className="shrink-0 mt-0.5"
                    />
                  ) : (
                    <AlertCircle
                      size={19}
                      className="shrink-0 mt-0.5"
                    />
                  )}

                  <p className="whitespace-pre-wrap break-words min-w-0">
                    {feedback.message}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  !currentSubject ||
                  studentsLeft === 0
                }
                className="w-full h-12 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold flex items-center justify-center gap-2 transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 size={19} className="animate-spin" />
                    Saving Marks...
                  </>
                ) : studentsLeft === 0 ? (
                  <>
                    <CheckCircle2 size={19} />
                    All Students Completed
                  </>
                ) : (
                  <>
                    <Plus size={19} />
                    Add Student Marks
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-xs text-slate-400 mt-5">
            Enter one student's marks at a time.
          </p>
        </div>
      </div>

      {/* Students left popup */}
      {showStudents && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-3 py-5">
          <div className="w-full max-w-md max-h-[85vh] bg-white rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center">
                    <Users size={20} />
                  </div>

                  <div>
                    <h2 className="font-bold text-slate-800">
                      Students Left
                    </h2>

                    <p className="text-xs text-slate-500">
                      {studentsLeft} students remaining
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowStudents(false)}
                  className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                  aria-label="Close students list"
                >
                  <X size={20} />
                </button>
              </div>

              <p className="text-xs text-slate-400 mt-3">
                Select a student to fill their name and enter marks.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {allStudents.length > 0 ? (
                allStudents.map((student, index) => (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() =>
                      handleSelectStudent(student.full_name)
                    }
                    className="w-full text-left flex items-center gap-3 p-3 rounded-xl border border-slate-100 hover:border-blue-200 hover:bg-blue-50 transition cursor-pointer group"
                  >
                    <div className="w-9 h-9 shrink-0 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-sm group-hover:bg-white">
                      {student.full_name?.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-bold text-slate-800">
                        {student.full_name}
                      </p>

                      <p className="text-xs text-slate-400">
                        Student #{index + 1}
                      </p>
                    </div>

                    <div className="shrink-0 text-slate-400 group-hover:text-blue-700">
                      <ArrowRight size={17} />
                    </div>
                  </button>
                ))
              ) : (
                <div className="py-10 text-center">
                  <Users
                    size={32}
                    className="mx-auto text-slate-300 mb-3"
                  />

                  <p className="text-sm font-semibold text-slate-600">
                    No students left
                  </p>

                  <p className="text-xs text-slate-400 mt-1">
                    All students have been completed.
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowStudents(false)}
                className="w-full h-11 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <ArrowLeft size={17} />
                Back to Enter Marks
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
