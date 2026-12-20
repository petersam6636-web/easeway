
"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import useApp from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";
import {
    FileText,
    Home,
    ArrowRight,
    GraduationCap,
    Printer,
    Users,
    BookOpen,
    School,
    ChevronDown,
    X,
    AlertCircle,
} from "lucide-react";
import { getCompetitionRank } from "@/utils/ranking";
import {
    getCustomStudentSubjects,
    getCustomStudentSubjectRecords,
    getProjectSubjectDefinitions,
} from "@/lib/projectSubjects";

// ======================================================
// SUBJECT CONFIGURATION
// ======================================================

const JHS_SUBJECTS = [
    { key: "english", name: "English", shortName: "ENGLISH" },
    { key: "mathematics", name: "Mathematics", shortName: "MATHS" },
    { key: "science", name: "Science", shortName: "SCIENCE" },
    { key: "computing", name: "Computing", shortName: "COMPUTING" },
    { key: "social_studies", name: "Social Studies", shortName: "SOCIAL STUDIES" },
    { key: "creative_arts", name: "Creative Arts", shortName: "CREATIVE ARTS" },
    { key: "career_technology", name: "Career Technology", shortName: "CAREER TECH." },
    { key: "rme", name: "RME", shortName: "RME" },
    { key: "fante_twi", name: "Fante/twi", shortName: "FANTE/TWI" },
];

const PRIMARY_SUBJECTS = [
    { key: "english", name: "English", shortName: "ENGLISH" },
    { key: "mathematics", name: "Mathematics", shortName: "MATHS" },
    { key: "science", name: "Science", shortName: "SCIENCE" },
    { key: "computing", name: "Computing", shortName: "COMPUTING" },
    { key: "creative_arts", name: "Creative Arts", shortName: "CREATIVE ARTS" },
    { key: "rme", name: "RME", shortName: "RME" },
    { key: "history", name: "HIstory", shortName: "HISTORY" },
    { key: "fante_twi", name: "Fante/twi", shortName: "FANTE/TWI" },
];

type ReportDataRecord = Record<string, unknown>;

function getProjectMethod(project: any): "PRIMARY" | "JHS" | "CUSTOM" {
    const method = String(
        project?.method ?? project?.project_method ?? "JHS"
    ).trim().toUpperCase();

    if (method === "CUSTOM") return "CUSTOM";
    return method.includes("PRIMARY") ? "PRIMARY" : "JHS";
}

function getProjectSubjects(method: string, project?: any) {
    if (method === "CUSTOM") {
        const customSubjects = Array.isArray(project?.custom_subjects)
            ? project.custom_subjects
            : [];

        return customSubjects.map((subject: any) => {
            const name = String(subject.subject_name ?? "").trim();
            const key = normalizeSubjectKey(name);

            return {
                key,
                name,
                shortName: name.toUpperCase(),
            };
        }).filter((subject: any) => subject.key && subject.name);
    }

    return method === "PRIMARY" ? PRIMARY_SUBJECTS : JHS_SUBJECTS;
}

function normalizeSubjectKey(value: any) {
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function getSubjectAliases(key: string) {
    const aliases: Record<string, string[]> = {
        english: ["english", "english_language"],
        mathematics: ["mathematics", "maths", "math"],
        science: ["science", "integrated_science"],
        history: ["history"],
        social_studies: [
            "social_studies",
            "social studies",
            "social_studies_education",
        ],
        computing: [
            "computing",
            "ict",
            "information_communication_technology",
        ],
        creative_arts: [
            "creative_arts",
            "creative_arts_and_design",
            "creative_arts_design",
        ],
        career_technology: [
            "career_technology",
            "career_tech",
            "career_technology_and_design",
        ],
        rme: [
            "rme",
            "religious_and_moral_education",
            "religious_moral_education",
        ],
        peh: [
            "peh",
            "physical_education",
            "physical_education_and_health",
        ],
        fante_twi: ["fante_twi", "fante/twi", "fante", "twi"],
    };

    return aliases[key] ?? [key];
}

// ======================================================
// GRADING
// ======================================================

const GRADE_SCALE = [
    { min: 80, max: 100, grade: "A", description: "EXCELLENT" },
    { min: 70, max: 79, grade: "B", description: "VERY GOOD" },
    { min: 60, max: 69, grade: "C", description: "GOOD" },
    { min: 45, max: 59, grade: "D", description: "CREDIT" },
    { min: 35, max: 44, grade: "E", description: "PASS" },
    { min: 0, max: 34, grade: "F", description: "FAIL" },
];

const BASIC_GRADE_SCALE = [
    {
        min: 80,
        range: "80+",
        grade: "A",
        description: "Advanced",
    },
    { min: 75, range: "75–79", grade: "P", description: "Proficient" },
    {
        min: 70,
        range: "70–74",
        grade: "AP",
        description: "Approaching Proficiency",
    },
    { min: 65, range: "65–69", grade: "D", description: "Developing" },
    {
        min: Number.NEGATIVE_INFINITY,
        range: "64 and below",
        grade: "B",
        description: "Beginning",
    },
];

function getGradingKeyRows(secondarySchool: boolean) {
    if (secondarySchool) {
        return GRADE_SCALE.map((item) => ({
            marks:
                item.max === 100
                    ? `${item.min}% and above`
                    : `${item.min}–${item.max}%`,
            grade: item.grade,
            description: item.description,
        }));
    }

    return BASIC_GRADE_SCALE.map((item) => ({
        marks:
            item.range === "80+"
                ? "80% and above"
                : item.range === "64 and below"
                  ? "64% and below"
                  : `${item.range}%`,
        grade: item.grade,
        description: item.description,
    }));
}

function getGrade(mark: number) {
    if (mark >= 80) return "A";
    if (mark >= 70) return "B";
    if (mark >= 60) return "C";
    if (mark >= 45) return "D";
    if (mark >= 35) return "E";
    return "F";
}

function getNewRemark(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) return "Not Graded";

    if (mark >= 80) return "Highly Proficient";
    if (mark >= 68) return "Proficient";
    if (mark >= 54) return "Approaching Proficient";
    if (mark >= 40) return "Developing";

    return "Emerging";
}

function getBasicGradeInfo(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) return null;

    return BASIC_GRADE_SCALE.find((item) => mark >= item.min) ?? null;
}

function getBasicGrade(mark: number | null) {
    return getBasicGradeInfo(mark)?.grade ?? "—";
}

function getBasicRemark(mark: number | null) {
    return getBasicGradeInfo(mark)?.description ?? "Not Graded";
}

function getBasicGradeRemark(mark: number | null) {
    const grade = getBasicGradeInfo(mark);

    return grade
        ? `${grade.grade} - ${grade.description}`
        : "Not Graded";
}

function isSecondarySchool(project: any) {
    return getSchoolLevel(project) === "Secondary school";
}

function getSchoolLevel(project: any) {
    return String(project?.level ?? "").trim().toLowerCase() === "secondary school"
        ? "Secondary school"
        : "Basic School";
}

// ======================================================
// GENERAL HELPERS
// ======================================================

function formatDate(value: any) {
    if (!value) return "Not specified";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "long",
        year: "numeric",
    });
}

function getNumericAttendance(value: any) {
    if (value === null || value === undefined || value === "") return null;

    const text = String(value).trim();
    if (!text) return null;

    const isPercentage = text.endsWith("%");
    const number = Number(isPercentage ? text.slice(0, -1).trim() : text);

    return Number.isFinite(number) ? { number, isPercentage } : null;
}

function ordinal(value: number) {
    const remainder = value % 100;

    if (remainder >= 11 && remainder <= 13) return `${value}th`;

    switch (value % 10) {
        case 1:
            return `${value}st`;
        case 2:
            return `${value}nd`;
        case 3:
            return `${value}rd`;
        default:
            return `${value}th`;
    }
}

function getStudentIdentity(student: any, index = 0) {
    const identity =
        student.id ??
        student.student_id ??
        student.admission_number ??
        student.full_name ??
        student.name ??
        `student-${index}`;

    return String(identity).trim().toLowerCase();
}

function getProjectIdentity(project: any, index = 0) {
    return String(
        project.id ??
        project.project_id ??
        project.header ??
        `project-${index}`
    );
}

async function fetchReportProject(projectId: string) {
    const { data: project, error: projectError } = await supabase
        .from("projects")
        .select("*")
        .eq("id", projectId)
        .maybeSingle();

    if (projectError) throw new Error(projectError.message);
    if (!project) return null;

    const method = getProjectMethod(project);
    const isCustomProject = method === "CUSTOM";
    const prefix = method === "PRIMARY" ? "primary" : "jhs";
    const studentTable = `${prefix}_students`;
    const studentDataTable = `${prefix}_student_data`;
    const subjectTable = `${prefix}_subjects`;
    const classTextTable =
        method === "PRIMARY" ? "primary_classText" : "jhs_classText";

    const [
        { data: schoolRows, error: schoolError },
        { data: studentRows, error: studentError },
    ] = await Promise.all([
        supabase
            .from("school_data")
            .select("*")
            .eq("project_id", projectId)
            .limit(1),
        supabase
            .from(studentTable)
            .select("*")
            .eq("project_id", projectId),
    ]);

    if (schoolError) throw new Error(schoolError.message);
    if (studentError) throw new Error(studentError.message);

    const students = (studentRows ?? []) as ReportDataRecord[];
    const studentIds = students.map((student) => student.id);
    let studentData: ReportDataRecord[] = [];
    let subjects: ReportDataRecord[] = [];
    let classText: ReportDataRecord[] = [];
    let customSubjects: { subject_name: string }[] = [];
    let customStudentData: Awaited<
        ReturnType<typeof getCustomStudentSubjects>
    > = [];
    let customStudentSubjects: Awaited<
        ReturnType<typeof getCustomStudentSubjectRecords>
    > = [];

    if (isCustomProject) {
        const numericProjectId = Number(project.id);

        if (!Number.isSafeInteger(numericProjectId) || numericProjectId <= 0) {
            throw new Error("The custom project ID is invalid.");
        }

        const [
            projectSubjectRows,
            studentDataRows,
            studentSubjectRows,
        ] = await Promise.all([
            getProjectSubjectDefinitions(numericProjectId),
            getCustomStudentSubjects(numericProjectId),
            getCustomStudentSubjectRecords(numericProjectId),
        ]);
        const subjectNameMap = new Map<string, string>();
        [
            ...projectSubjectRows.map((subject) => subject.subject_name),
            ...studentDataRows.flatMap((student) =>
                student.subjects.map((subject) => subject.subject_name)
            ),
        ].forEach((value) => {
            const name = value.trim();
            if (name) subjectNameMap.set(name.toLowerCase(), name);
        });
        customSubjects = Array.from(subjectNameMap.values()).map(
            (subject_name) => ({ subject_name })
        );
        customStudentData = studentDataRows;
        customStudentSubjects = studentSubjectRows;

        if (customSubjects.length === 0) {
            throw new Error("No custom subjects are configured for this project.");
        }
    }

    if (studentIds.length > 0) {
        const { data: studentDataRows, error: studentDataError } =
            await supabase
                .from(studentDataTable)
                .select("*")
                .in("student_id", studentIds);

        if (studentDataError) throw new Error(studentDataError.message);

        studentData = (studentDataRows ?? []) as ReportDataRecord[];

        if (!isCustomProject) {
            const { data: subjectRows, error: subjectError } = await supabase
                .from(subjectTable)
                .select("*")
                .in("student_id", studentIds);

            if (subjectError) throw new Error(subjectError.message);
            subjects = (subjectRows ?? []) as ReportDataRecord[];
        }

        if (!isCustomProject && project.class_text === true) {
            const { data, error } = await supabase
                .from(classTextTable)
                .select("*")
                .in("student_id", studentIds);

            if (error) throw new Error(error.message);
            classText = (data ?? []) as ReportDataRecord[];
        }
    }

    const reportStudents = students.map((student) => ({
        ...student,
        [`${prefix}_student_data`]:
            studentData.find(
                (record) => String(record.student_id) === String(student.id)
            ) ?? null,
        [`${prefix}_subjects`]: subjects.filter(
            (record) => String(record.student_id) === String(student.id)
        ),
        ...(method === "PRIMARY"
            ? {
                  primary_classText: classText.filter(
                      (record) =>
                          String(record.student_id) === String(student.id)
                  ),
              }
            : {
                  jhs_classText: classText.filter(
                      (record) =>
                          String(record.student_id) === String(student.id)
                  ),
              }),
        ...(isCustomProject
            ? (() => {
                  const rpcStudent = customStudentData.find(
                      (record) =>
                          String(record.student_id) === String(student.id)
                  );

                  return {
                      custom_subjects: customSubjects.map((subject) => {
                          const normalizedName = normalizeSubjectKey(
                              subject.subject_name
                          );
                          const savedRecord = customStudentSubjects.find(
                              (record) =>
                                  String(record.student_id) ===
                                      String(student.id) &&
                                  normalizeSubjectKey(record.subject_name) ===
                                      normalizedName
                          );
                          const rpcSubject = rpcStudent?.subjects.find(
                              (item) =>
                                  normalizeSubjectKey(item.subject_name) ===
                                  normalizedName
                          );

                          return {
                              subject_name: subject.subject_name,
                              marks:
                                  savedRecord?.marks ??
                                  rpcSubject?.marks ??
                                  null,
                              class_text: savedRecord?.class_text ?? null,
                          };
                      }),
                  };
              })()
            : {}),
    }));

    if (!isCustomProject) {
        const subjectsForReport = getProjectSubjects(method);
        const missingMarks: string[] = [];

        reportStudents.forEach((student) => {
            subjectsForReport.forEach((subject) => {
                const { examMark, classMark } = getStudentSubjectScores(
                    student,
                    method,
                    subject.key
                );

                if (examMark === null) {
                    missingMarks.push(
                        `${getStudentName(student)} — ${subject.name} examination`
                    );
                }

                if (project.class_text === true && classMark === null) {
                    missingMarks.push(
                        `${getStudentName(student)} — ${subject.name} Class Score`
                    );
                }
            });
        });

        if (missingMarks.length > 0) {
            const examples = missingMarks.slice(0, 5).join("; ");
            const remainingCount = missingMarks.length - 5;

            throw new Error(
                `Reports are unavailable until every student has all required scores. Missing ${missingMarks.length} mark${missingMarks.length === 1 ? "" : "s"}: ${examples}${remainingCount > 0 ? `; and ${remainingCount} more` : ""}.`
            );
        }
    }

    return {
        ...project,
        school_data: schoolRows?.[0] ?? null,
        custom_subjects: customSubjects,
        class_text: project.class_text === true,
        students: reportStudents,
    };
}

function getUniqueStudents(students: any[]) {
    const uniqueStudents = new Map();

    students.forEach((student, index) => {
        const identity = getStudentIdentity(student, index);

        if (!uniqueStudents.has(identity)) {
            uniqueStudents.set(identity, student);
        }
    });

    return Array.from(uniqueStudents.values());
}

function getStudentName(student: any) {
    return String(
        student.full_name ??
        student.name ??
        student.student_name ??
        "Student"
    );
}

function getStudentInfo(student: any, method: string) {
    const value =
        method === "PRIMARY"
            ? student.primary_student_data ?? student.primary_student_info
            : student.jhs_student_data ?? student.jhs_student_info;

    return Array.isArray(value) ? value[0] ?? {} : value ?? {};
}

function getProjectPassMark(project: any) {
    const value =
        project.passMark ??
        project.pass_mark ??
        project.passmark ??
        0;

    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : 0;
}

// ======================================================
// METHOD-SPECIFIC SUBJECT DATA
// ======================================================

function getStudentSubjectData(student: any, method: string) {
    if (method === "PRIMARY") {
        const primarySubjects = student.primary_subjects;

        if (
            primarySubjects !== null &&
            primarySubjects !== undefined &&
            (!Array.isArray(primarySubjects) || primarySubjects.length > 0)
        ) {
            return primarySubjects;
        }

        return (
            student.primary_student_data ??
            student.primary_student_info ??
            {}
        );
    }

    const jhsSubjects = student.jhs_subjects;

    if (
        jhsSubjects !== null &&
        jhsSubjects !== undefined &&
        (!Array.isArray(jhsSubjects) || jhsSubjects.length > 0)
    ) {
        return jhsSubjects;
    }

    return student.jhs_student_data ?? student.jhs_student_info ?? {};
}

function getStudentClassTextData(student: any, method: string) {
    if (method === "PRIMARY") {
        return student.primary_classText ?? {};
    }

    return student.jhs_classText ?? {};
}

function extractNumericMark(value: any, depth = 0): number | null {
    if (
        depth > 6 ||
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return null;
    }

    if (typeof value === "number") {
        return Number.isFinite(value) ? value : null;
    }

    if (typeof value === "string") {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }

    if (typeof value !== "object") return null;

    if (Array.isArray(value)) {
        for (const item of value) {
            const result = extractNumericMark(item, depth + 1);
            if (result !== null) return result;
        }

        return null;
    }

    const possibleKeys = [
        "value",
        "mark",
        "marks",
        "score",
        "obtained_marks",
        "obtainedMarks",
        "total_score",
    ];

    for (const key of possibleKeys) {
        if (value[key] !== undefined && value[key] !== null) {
            const result = extractNumericMark(value[key], depth + 1);

            if (result !== null) return result;
        }
    }

    return null;
}

function findSubjectMark(
    data: any,
    aliases: string[],
    depth = 0
): number | null {
    if (depth > 9 || data === null || data === undefined) {
        return null;
    }

    const normalizedAliases = aliases.map(normalizeSubjectKey);

    if (Array.isArray(data)) {
        for (const item of data) {
            const result = findSubjectMark(item, aliases, depth + 1);

            if (result !== null) return result;
        }

        return null;
    }

    if (typeof data !== "object") return null;

    for (const [storedKey, storedValue] of Object.entries(data)) {
        if (normalizedAliases.includes(normalizeSubjectKey(storedKey))) {
            const result = extractNumericMark(storedValue);

            if (result !== null) return result;
        }
    }

    const subjectName =
        data.subject_name ??
        data.subjectName ??
        data.subject ??
        data.name ??
        data.title;

    if (
        typeof subjectName === "string" &&
        normalizedAliases.includes(normalizeSubjectKey(subjectName))
    ) {
        const result = extractNumericMark(data);

        if (result !== null) return result;
    }

    for (const value of Object.values(data)) {
        if (value && typeof value === "object") {
            const result = findSubjectMark(value, aliases, depth + 1);

            if (result !== null) return result;
        }
    }

    return null;
}

function getSubjectMark(subjectData: any, subjectKey: string) {
    return findSubjectMark(subjectData, getSubjectAliases(subjectKey));
}

function getStudentSubjectScores(
    student: any,
    method: string,
    subjectKey: string
) {
    if (method === "CUSTOM") {
        const subject = Array.isArray(student.custom_subjects)
            ? student.custom_subjects.find(
                  (item: any) =>
                      normalizeSubjectKey(item.subject_name) === subjectKey
              )
            : null;

        if (!subject) return { examMark: null, classMark: null };

        return {
            examMark: extractNumericMark(subject.marks),
            classMark: extractNumericMark(subject.class_text),
        };
    }

    return {
        examMark: getSubjectMark(
            getStudentSubjectData(student, method),
            subjectKey
        ),
        classMark: getSubjectMark(
            getStudentClassTextData(student, method),
            subjectKey
        ),
    };
}

function getStudentSubjectMark(
    student: any,
    method: string,
    subjectKey: string,
    includeClassScores: boolean
) {
    const { examMark, classMark } = getStudentSubjectScores(
        student,
        method,
        subjectKey
    );

    if (!includeClassScores) return examMark;
    return examMark === null && classMark === null
        ? null
        : (examMark ?? 0) + (classMark ?? 0);
}

function getStudentSubjectMarks(
    student: any,
    method: string,
    project: any,
    includeClassText = false
) {
    return getProjectSubjects(method, project).map((subject) => {
        const { examMark, classMark } = getStudentSubjectScores(
            student,
            method,
            subject.key
        );

        return {
            key: subject.key,
            name: subject.name,
            shortName: subject.shortName,
            examMark,
            classMark: includeClassText ? classMark : null,
            mark: includeClassText
                ? examMark === null && classMark === null
                    ? null
                    : (examMark ?? 0) + (classMark ?? 0)
                : examMark,
        };
    });
}

function getStudentTotal(
    student: any,
    method: string,
    project: any,
    includeClassText = false
) {
    return getStudentSubjectMarks(
        student,
        method,
        project,
        includeClassText
    ).reduce(
        (total, subject) => total + (subject.mark ?? 0),
        0
    );
}

// ======================================================
// SUBJECT RANKINGS
// ======================================================

function getSubjectRankings(
    students: any[],
    method: string,
    project: any,
    includeClassText = false
) {
    const rankings: Record<string, Map<any, number>> = {};

    getProjectSubjects(method, project).forEach((subject) => {
        const rankedStudents = students
            .map((student) => ({
                student,
                mark: getStudentSubjectMark(
                    student,
                    method,
                    subject.key,
                    includeClassText
                ),
            }))
            .filter((item) => item.mark !== null)
            .sort((a, b) => b.mark! - a.mark!);

        const subjectMarks = rankedStudents.map(({ mark }) => mark);
        rankings[subject.key] = new Map();

        rankedStudents.forEach(({ student, mark }) => {
            const position = getCompetitionRank(mark, subjectMarks);

            if (position !== null) {
                rankings[subject.key].set(student, position);
            }
        });
    });

    return rankings;
}

// ======================================================
// BUILD REPORTS
// ======================================================

function buildReports(projects: any[]) {
    const reports: any[] = [];

    projects.forEach((project, projectIndex) => {
        const method = getProjectMethod(project);

        const rawStudents = Array.isArray(project.students)
            ? project.students
            : [];

        const students = getUniqueStudents(rawStudents);
        const school = project.school_data ?? {};
        const passMark = getProjectPassMark(project);
        const includeClassText = project.class_text === true;

        const rankedStudents = students
            .map((student) => ({
                student,
                total: getStudentTotal(
                    student,
                    method,
                    project,
                    includeClassText
                ),
            }))
            .sort((a, b) => b.total - a.total);

        const overallScores = rankedStudents.map(({ total }) => total);
        const subjectRankings = getSubjectRankings(
            students,
            method,
            project,
            includeClassText
        );

        rankedStudents.forEach(({ student, total }, index) => {
            const studentInfo = getStudentInfo(student, method);
            const marks = getStudentSubjectMarks(
                student,
                method,
                project,
                includeClassText
            );

            const subjects = marks.map((subject) => ({
                ...subject,
                position:
                    subject.mark !== null
                        ? subjectRankings[subject.key]?.get(student) ?? null
                        : null,
                grade:
                    subject.mark !== null
                        ? getGrade(subject.mark)
                        : "—",
            }));

            const availableSubjects = subjects.filter(
                (subject) => subject.mark !== null
            );

            const maximum = availableSubjects.length * 100;

            const average =
                availableSubjects.length > 0
                    ? total / availableSubjects.length
                    : 0;

            const qualified =
                availableSubjects.length > 0 && total >= passMark;

            const projectIdentity = getProjectIdentity(
                project,
                projectIndex
            );

            reports.push({
                id: `${projectIdentity}-${getStudentIdentity(student, index)}`,
                project,
                school,
                student,
                studentInfo,
                method,
                subjects,
                total,
                maximum,
                average,
                overallRemark:
                    availableSubjects.length > 0
                        ? isSecondarySchool(project)
                            ? getNewRemark(average)
                            : getBasicGradeRemark(average)
                        : "—",
                overallPosition: getCompetitionRank(total, overallScores),
                projectStudentCount: students.length,
                passMark,
                qualified,
                includeClassText,
            });
        });
    });

    return reports;
}

// ======================================================
// ADDITIONAL STUDENT DETAILS
// ======================================================

function getAdditionalStudentDetails(student: any, studentInfo: any) {
    const possibleFields = [
        { label: "Age", keys: ["age"] },
        { label: "House", keys: ["house", "house_name"] },
        {
            label: "Guardian",
            keys: ["guardian_name", "parent_name", "parent_guardian"],
        },
        {
            label: "Guardian Contact",
            keys: ["guardian_phone", "parent_phone", "phone", "contact"],
        },
    ];

    const details: { label: string; value: string }[] = [];

    for (const field of possibleFields) {
        let value = null;

        for (const key of field.keys) {
            value = studentInfo?.[key] ?? student?.[key];

            if (value !== null && value !== undefined && value !== "") {
                break;
            }
        }

        if (value === null || value === undefined || value === "") {
            continue;
        }

        if (Array.isArray(value)) value = value.join(", ");
        if (typeof value === "object") continue;

        details.push({
            label: field.label,
            value: String(value),
        });
    }

    return details;
}

// ======================================================
// IMAGE HELPERS
// ======================================================

function waitForImage(img: HTMLImageElement) {
    return new Promise<void>((resolve) => {
        const finish = () => resolve();

        if (img.complete) {
            if (typeof img.decode === "function") {
                img.decode().catch(() => {}).finally(finish);
            } else {
                finish();
            }

            return;
        }

        img.addEventListener("load", finish, { once: true });
        img.addEventListener("error", finish, { once: true });
    });
}

// ======================================================
// SCHOOL LOGO
// ======================================================

function SchoolLogo({ src }: { src: string }) {
    return (
        <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-blue-900 bg-white p-1">
            {src ? (
                <img
                    src={src}
                    alt="School logo"
                    crossOrigin="anonymous"
                    className="h-full w-full rounded-full object-cover"
                />
            ) : (
                <GraduationCap size={21} className="text-blue-900" />
            )}
        </div>
    );
}

// ======================================================
// INDIVIDUAL STUDENT REPORT CARD
// COMPACT A4 PORTRAIT
// ======================================================

function TerminalReportCard({
    report,
    cardRef,
}: {
    report: any;
    cardRef: (element: HTMLDivElement | null) => void;
}) {
    const {
        project,
        school,
        student,
        studentInfo,
        subjects,
        total,
        maximum,
        average,
        overallPosition,
        projectStudentCount,
        method,
        passMark,
        qualified,
        includeClassText,
    } = report;
    const secondarySchool = isSecondarySchool(project);

    const schoolName =
        school.school_name ??
        project.header ??
        project.name ??
        "School Name";

    const schoolLogo = String(
        school.logo_image ?? project.school_logo ?? ""
    );

    const studentName = getStudentName(student);

    const studentClass =
        student.class_name ??
        student.class ??
        student.current_class ??
        student.grade ??
        studentInfo.class_name ??
        studentInfo.class ??
        project.description ??
        "Not specified";

    const studentId =
        student.student_id ??
        student.admission_number ??
        student.id ??
        "Not specified";

    const term =
        project.term ??
        project.academic_term ??
        school.term ??
        "Not specified";

    const academicYear =
        project.academic_year ?? school.academic_year ?? "";

    const reopeningDate =
        project.reopening_date ??
        project.re_opening_date ??
        project.reopen_date ??
        school.reopening_date ??
        school.re_opening_date;

    const vacationDate =
        project.vacation_date ??
        project.vacation ??
        school.vacation_date;

    const region = school.location ?? project.location ?? "Not specified";

    const attendanceValue = studentInfo.attendance;
    const attendance = getNumericAttendance(attendanceValue);
    const totalAttendance = getNumericAttendance(project.total_attendance);
    const attitude =
        studentInfo.conduct ??
        studentInfo.attitude ??
        studentInfo.behaviour;
    const profileImage = String(
        studentInfo.profile_image ?? student.profile_image ?? ""
    ).trim();
    const interest = studentInfo.interest;

    const teacherRemark =
        studentInfo.class_teacher_remark ??
        studentInfo.teacher_remark ??
        studentInfo.remarks ??
        student.teacher_remark ??
        "";

    const headTeacherRemark =
        studentInfo.head_teacher_remark ??
        student.head_teacher_remark ??
        "";

    const additionalDetails = getAdditionalStudentDetails(
        student,
        studentInfo
    );

    const profileDetails = [
        ...additionalDetails,
        ...[
            {
                label: "Guardian",
                value:
                    studentInfo.guardian ??
                    studentInfo.guardian_name ??
                    studentInfo.parent_name,
            },
            {
                label: "Guardian Contact",
                value:
                    studentInfo.guardian_contact ??
                    studentInfo.guardian_phone ??
                    studentInfo.parent_phone,
            },
        ].filter(
            (item) =>
                item.value !== null &&
                item.value !== undefined &&
                item.value !== ""
        ),
    ].filter(
        (item, index, all) =>
            all.findIndex((other) => other.label === item.label) === index
    );
    const gradingKeyRows = getGradingKeyRows(secondarySchool);
    const attendanceCount = attendance
        ? `${attendance.number}${attendance.isPercentage ? "%" : ""}`
        : attendanceValue !== null &&
            attendanceValue !== undefined &&
            String(attendanceValue).trim()
          ? String(attendanceValue)
          : "Not recorded";
    const conductText = Array.isArray(attitude)
        ? attitude.join(", ")
        : String(attitude ?? "Not recorded");
    const interestText = Array.isArray(interest)
        ? interest.join(", ")
        : String(interest ?? "Not recorded");

    return (
        <div
            ref={cardRef}
            data-report-id={report.id}
            className="report-card relative mx-auto box-border flex h-[345.35mm] w-[244.2mm] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-[5mm] text-slate-900 shadow-sm"
            style={{
                fontFamily: "Arial, sans-serif",
                printColorAdjust: "exact",
                WebkitPrintColorAdjust: "exact",
            }}
        >
            <div className="pointer-events-none absolute inset-[3mm] rounded-xl border-2 border-blue-950/80" />

            {schoolLogo && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <img
                        src={schoolLogo}
                        alt=""
                        crossOrigin="anonymous"
                        className="h-[105mm] w-[105mm] rounded-full object-contain opacity-[0.06]"
                    />
                </div>
            )}

            <div className="relative z-10 flex min-h-0 flex-1 flex-col">
                <header className="shrink-0 border-b-2 border-blue-950 pb-4 text-center">
                    <div className="flex items-center justify-center gap-4">
                        {schoolLogo ? (
                            <img
                                src={schoolLogo}
                                alt="School logo"
                                crossOrigin="anonymous"
                                className="h-[22mm] w-[22mm] shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                            />
                        ) : (
                            <div className="flex h-[22mm] w-[22mm] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-blue-950">
                                <GraduationCap size={38} />
                            </div>
                        )}

                        <div className="min-w-0 flex-1">
                            <h1 className="break-words text-[22px] font-extrabold uppercase tracking-wide text-blue-950">
                                {schoolName}
                            </h1>

                            {region && (
                                <p className="mt-1 text-[11px] text-slate-600">
                                    {region}
                                </p>
                            )}

                            <div className="mt-3 inline-block rounded-md bg-blue-950 px-10 py-2 text-white">
                                <h2 className="text-[15px] font-extrabold uppercase tracking-[0.2em]">
                                    Terminal Report
                                </h2>
                            </div>

                            <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                                {getSchoolLevel(project)}
                            </p>
                        </div>

                        {schoolLogo ? (
                            <img
                                src={schoolLogo}
                                alt="School logo"
                                crossOrigin="anonymous"
                                className="h-[22mm] w-[22mm] shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                            />
                        ) : (
                            <div className="h-[22mm] w-[22mm]" />
                        )}
                    </div>
                </header>

                <section className="mt-4 grid grid-cols-4 gap-3 border-b border-slate-300 pb-3 text-[11px]">
                    <div>
                        <p className="text-slate-500">Term</p>
                        <p className="font-bold text-slate-900">{term}</p>
                    </div>

                    <div>
                        <p className="text-slate-500">Academic Year</p>
                        <p className="font-bold text-slate-900">
                            {academicYear ||
                                (vacationDate
                                    ? new Date(String(vacationDate)).getFullYear()
                                    : "Not specified")}
                        </p>
                    </div>

                    <div>
                        <p className="text-slate-500">Reopening Date</p>
                        <p className="font-bold text-slate-900">
                            {formatDate(reopeningDate)}
                        </p>
                    </div>

                    <div>
                        <p className="text-slate-500">Vacation Date</p>
                        <p className="font-bold text-slate-900">
                            {formatDate(vacationDate)}
                        </p>
                    </div>
                </section>

                <section className="mt-4 grid grid-cols-4 gap-3 rounded-xl border border-slate-300 p-3 text-[11px]">
                    <div className="col-span-2 min-w-0">
                        <p className="text-slate-500">Student Name</p>
                        <div className="mt-1 flex items-center gap-3">
                            {profileImage && (
                                <img
                                    src={profileImage}
                                    alt={studentName}
                                    crossOrigin="anonymous"
                                    className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                                />
                            )}
                            <div className="min-w-0">
                                <p className="break-words font-extrabold uppercase text-slate-950">
                                    {studentName}
                                </p>
                                <p className="mt-1 break-words font-semibold text-slate-700">
                                    Class: {studentClass}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div>
                        <p className="text-slate-500">Overall Position</p>
                        <p className="mt-1 font-extrabold text-blue-950">
                            {ordinal(overallPosition)} of {projectStudentCount}
                        </p>
                    </div>

                    <div>
                        <p className="text-slate-500">Assessment</p>
                        <p className="mt-1 font-bold text-slate-900">
                            Terminal Assessment
                        </p>
                    </div>
                </section>

                <section className="mt-5 shrink-0 overflow-hidden rounded-xl border border-slate-300">
                    <h3 className="mb-2 px-3 pt-3 text-center text-sm font-extrabold uppercase tracking-wider text-blue-950">
                        Academic Performance
                    </h3>

                    <table className="w-full table-fixed border-collapse text-[10px]">
                        <thead>
                            <tr className="bg-blue-950 text-white">
                                <th className={`${includeClassText ? "w-[23%]" : "w-[35%]"} border border-blue-950 px-2 py-2 text-left`}>
                                    Subject
                                </th>
                                <th className={`${includeClassText ? "w-[12%]" : "w-[20%]"} border border-blue-800 px-1 py-2 text-center`}>
                                    Exams Score
                                </th>
                                {includeClassText && (
                                    <th className="w-[12%] border border-blue-800 px-1 py-2 text-center">
                                        Class Scores
                                    </th>
                                )}
                                {includeClassText && (
                                    <th className="w-[13%] border border-blue-800 px-1 py-2 text-center">
                                        Total (100%)
                                    </th>
                                )}
                                <th className={`${includeClassText ? "w-[12%]" : "w-[15%]"} border border-blue-800 px-1 py-2 text-center`}>
                                    Position
                                </th>
                                {!secondarySchool && (
                                    <th className={`${includeClassText ? "w-[9%]" : "w-[10%]"} border border-blue-800 px-1 py-2 text-center`}>
                                        Grade
                                    </th>
                                )}
                                <th className={`${secondarySchool
                                    ? includeClassText ? "w-[28%]" : "w-[30%]"
                                    : includeClassText ? "w-[19%]" : "w-[20%]"
                                } border border-blue-800 px-1 py-2 text-center`}>
                                    {secondarySchool ? "Grade" : "Remark"}
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {subjects.map((item: any) => (
                                <tr key={item.key}>
                                    <td className="break-words border border-slate-300 px-2 py-2 font-semibold text-slate-800">
                                        {item.name}
                                    </td>

                                    <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                        {item.examMark ?? "-"}
                                    </td>

                                    {includeClassText && (
                                        <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                            {item.classMark ?? "-"}
                                        </td>
                                    )}

                                    {includeClassText && (
                                        <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                            {item.mark ?? "-"}
                                        </td>
                                    )}

                                    <td className="border border-slate-300 px-1 py-2 text-center text-slate-700">
                                        {item.position !== null
                                            ? ordinal(item.position)
                                            : "-"}
                                    </td>

                                    {!secondarySchool && (
                                        <td className="border border-slate-300 px-1 py-2 text-center font-semibold text-slate-700">
                                            {getBasicGrade(item.mark)}
                                        </td>
                                    )}

                                    <td className="break-words border border-slate-300 px-1 py-2 text-center font-semibold text-slate-700">
                                        {secondarySchool
                                            ? item.grade
                                            : getBasicRemark(item.mark)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>

                <section className="mt-4 grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-center">
                    <div className="border-r border-slate-200 p-3">
                        <p className="text-[10px] font-semibold text-slate-500">
                            TOTAL SCORE
                        </p>
                        <p className="mt-1 text-lg font-extrabold">
                            {total}/{maximum}
                        </p>
                    </div>

                    <div className="border-r border-slate-200 p-3">
                        <p className="text-[10px] font-semibold text-slate-500">
                            AVERAGE
                        </p>
                        <p className="mt-1 text-lg font-extrabold">
                            {average.toFixed(1)}%
                        </p>
                    </div>

                    <div className="p-3">
                        <p className="text-[10px] font-semibold text-slate-500">
                            OVERALL REMARK
                        </p>
                        <p className="mt-1 text-base font-extrabold">
                            {subjects.some((item: any) => item.mark !== null)
                                ? secondarySchool
                                    ? getNewRemark(average)
                                    : getBasicGradeRemark(average)
                                : "Not Graded"}
                        </p>
                    </div>
                </section>

                <section className="mt-3 flex items-center justify-between rounded-xl border-2 border-blue-950 p-3 text-[11px]">
                    <div>
                        <p className="font-bold uppercase text-blue-950">
                            Project Qualification
                        </p>
                        <p className="mt-1 text-slate-500">
                            Required pass mark: {passMark}
                        </p>
                    </div>

                    <span
                        className={`rounded px-4 py-2 font-extrabold uppercase tracking-wider text-white ${
                            qualified ? "bg-blue-950" : "bg-red-600"
                        }`}
                    >
                        {qualified ? "QUALIFIED" : "NOT QUALIFIED"}
                    </span>
                </section>

                <section className="mt-3 rounded-xl border border-slate-300 bg-slate-50/50 p-3">
                    <h3 className="mb-2 text-center text-xs font-extrabold uppercase tracking-wider text-blue-950">
                        Other Areas of Assessment
                    </h3>

                    <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-2">
                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
                            <p className="text-[10px] font-bold uppercase text-slate-500">
                                Attendance
                            </p>
                            <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5 font-extrabold text-blue-950">
                                <span>{attendanceCount}</span>
                                <span className="font-medium text-slate-500">
                                    out of
                                </span>
                                <span>
                                    {totalAttendance?.number ?? "Not recorded"}
                                </span>
                            </p>
                        </div>

                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
                            <p className="text-[10px] font-bold uppercase text-slate-500">
                                Conduct
                            </p>
                            <p className="mt-1 break-words whitespace-pre-wrap text-sm font-semibold text-slate-800">
                                {conductText}
                            </p>
                        </div>

                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
                            <p className="text-[10px] font-bold uppercase text-slate-500">
                                Interest
                            </p>
                            <p className="mt-1 break-words whitespace-pre-wrap font-semibold text-slate-800">
                                {interestText}
                            </p>
                        </div>

                        <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2">
                            <p className="text-[10px] font-bold uppercase text-slate-500">
                                Vacation Date
                            </p>
                            <p className="mt-1 break-words font-semibold text-slate-800">
                                {formatDate(vacationDate)}
                            </p>
                        </div>
                    </div>
                </section>

                <section className="mt-2 rounded-xl border border-slate-300 p-2">
                    <h3 className="mb-1 text-center text-xs font-extrabold uppercase tracking-wide text-blue-950">
                        Grading Key
                    </h3>

                    <div className="overflow-hidden rounded-lg border border-slate-300">
                        <table className="w-full table-fixed border-collapse text-[9px] leading-tight">
                            <thead>
                                <tr className="bg-blue-950 text-white">
                                    <th className="w-[35%] border border-blue-800 px-2 py-1 text-left">
                                        Marks
                                    </th>
                                    <th className="w-[15%] border border-blue-800 px-2 py-1 text-center">
                                        Grade
                                    </th>
                                    <th className="w-[50%] border border-blue-800 px-2 py-1 text-left">
                                        Grade Description
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {gradingKeyRows.map((item) => (
                                    <tr key={`${item.marks}-${item.grade}`}>
                                        <td className="break-words border border-slate-300 px-2 py-1 font-semibold text-slate-800">
                                            {item.marks}
                                        </td>
                                        <td className="border border-slate-300 px-2 py-1 text-center font-extrabold text-blue-950">
                                            {item.grade}
                                        </td>
                                        <td className="break-words border border-slate-300 px-2 py-1 font-semibold text-slate-700">
                                            {item.description}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {profileDetails.length > 0 && (
                    <section className="mt-4 rounded-xl border border-slate-300 p-3">
                        <h3 className="mb-2 text-[10px] font-extrabold uppercase text-blue-950">
                            Student Information
                        </h3>

                        <div className="grid grid-cols-4 gap-3 text-[10px]">
                            {profileDetails.map((field) => (
                                <div key={field.label}>
                                    <p className="font-semibold text-slate-500">
                                        {field.label}
                                    </p>
                                    <p className="mt-1 font-bold text-slate-900">
                                        {String(field.value)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {(teacherRemark || headTeacherRemark) && (
                    <section className="mt-4 grid grid-cols-1 gap-3 text-[10px] sm:grid-cols-2">
                        <div className="rounded-xl border border-slate-300 p-3">
                            <p className="mb-1 font-bold uppercase text-blue-950">
                                Class Teacher's Remark
                            </p>
                            <p className="min-h-[28px]">
                                {teacherRemark || " "}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-300 p-3">
                            <p className="mb-1 font-bold uppercase text-blue-950">
                                Head Teacher's Remark
                            </p>
                            <p className="min-h-[28px]">
                                {headTeacherRemark || " "}
                            </p>
                        </div>
                    </section>
                )}

                <section className="mt-auto grid grid-cols-3 gap-8 px-5 pb-2 pt-8 text-center text-[10px]">
                    <div className="border-t border-slate-500 pt-2 font-semibold">
                        Class Teacher's Signature
                    </div>
                    <div className="border-t border-slate-500 pt-2 font-semibold">
                        Head Teacher's Signature
                    </div>
                    <div className="border-t border-slate-500 pt-2 font-semibold">
                        Parent / Guardian
                    </div>
                </section>

                <footer className="shrink-0 border-t border-blue-200 pt-2 text-center text-[8px] font-semibold uppercase tracking-wider text-slate-400">
                    Generated by Easeway School Management
                </footer>
            </div>
        </div>
    );
}

// ======================================================
// CLASS RESULTS SHEET
// A4 LANDSCAPE
// NO GRADE COLUMN
// ======================================================

function ClassResultSheet({
    project,
    reports,
    sheetRef,
}: {
    project: any;
    reports: any[];
    sheetRef: (element: HTMLDivElement | null) => void;
}) {
    const method = getProjectMethod(project);
    const school = project.school_data ?? {};
    const passMark = getProjectPassMark(project);
    const subjects = getProjectSubjects(method, project);

    const schoolName =
        school.school_name ??
        project.header ??
        project.name ??
        "SCHOOL NAME";

    const projectName =
        project.header ??
        project.name ??
        `${method} Project`;

    const schoolLogo = String(
        school.logo_image ?? project.school_logo ?? ""
    );

    const term =
        project.term ??
        project.academic_term ??
        school.term ??
        "Not specified";

    const academicYear =
        project.academic_year ?? school.academic_year ?? "";

    // No Grade column:
    // Position = 4%, Student Name = 18%,
    // Total = 6%, Qualification = 10%.
    // All remaining width is shared by the selected subjects.
    const subjectColumnWidth =
        (100 - 4 - 18 - 6 - 10) / subjects.length;

    return (
        <div
            ref={sheetRef}
            className="class-result-sheet relative box-border min-h-[210mm] w-[297mm] overflow-visible bg-white p-[6mm] text-slate-900"
            style={{
                fontFamily: "Arial, sans-serif",
                printColorAdjust: "exact",
                WebkitPrintColorAdjust: "exact",
            }}
        >
            <div className="relative flex min-h-[198mm] flex-col border-2 border-blue-950 p-2.5">
                {/* PROJECT / SCHOOL LOGO WATERMARK */}

                {schoolLogo && (
                    <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center">
                        <img
                            src={schoolLogo}
                            alt=""
                            crossOrigin="anonymous"
                            className="h-[105mm] w-[105mm] rounded-full object-contain opacity-[0.06]"
                        />
                    </div>
                )}

                {/* ALL REPORT CONTENT STAYS ABOVE THE WATERMARK */}

                <div className="relative z-10 flex min-h-[185mm] flex-col">
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-blue-950 pb-2">
                        <div className="flex min-w-0 items-center gap-2">
                            {schoolLogo ? (
                                <img
                                    src={schoolLogo}
                                    alt="School logo"
                                    crossOrigin="anonymous"
                                    className="h-10 w-10 shrink-0 rounded-full border-2 border-blue-900 object-cover"
                                />
                            ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-blue-900">
                                    <GraduationCap
                                        size={21}
                                        className="text-blue-900"
                                    />
                                </div>
                            )}

                            <div className="min-w-0">
                                <h1 className="truncate text-[13px] font-extrabold uppercase text-blue-950">
                                    {schoolName}
                                </h1>

                                <p className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-slate-600">
                                    Class Academic Results
                                </p>

                                <p className="mt-0.5 truncate text-[7px] text-slate-500">
                                    {projectName}
                                </p>
                            </div>
                        </div>

                        <div className="shrink-0 text-right text-[7px]">
                            <p>
                                <strong>Level:</strong>{" "}
                                {getSchoolLevel(project)}
                            </p>

                            <p className="mt-0.5">
                                <strong>Term:</strong> {term}
                            </p>

                            {academicYear && (
                                <p className="mt-0.5">
                                    <strong>Academic Year:</strong>{" "}
                                    {academicYear}
                                </p>
                            )}

                            <p className="mt-0.5">
                                <strong>Pass Mark:</strong> {passMark}
                            </p>
                        </div>
                    </div>

                    <div className="mt-1.5 flex shrink-0 items-center justify-between text-[6.5px] font-semibold text-slate-600">
                        <span>STUDENTS: {reports.length} TOTAL</span>
                    </div>

                    <div className="mt-1">
                        <table className="w-full table-fixed border-collapse text-[6px] leading-tight">
                            <colgroup>
                                <col style={{ width: "4%" }} />
                                <col style={{ width: "18%" }} />

                                {subjects.map((subject) => (
                                    <col
                                        key={subject.key}
                                        style={{
                                            width: `${subjectColumnWidth}%`,
                                        }}
                                    />
                                ))}

                                <col style={{ width: "6%" }} />
                                <col style={{ width: "10%" }} />
                            </colgroup>

                            <thead>
                                <tr className="bg-blue-950 text-white">
                                    <th className="border border-blue-800 px-0.5 py-1.5 text-center">
                                        POS.
                                    </th>

                                    <th className="border border-blue-800 px-1 py-1.5 text-left">
                                        STUDENT NAME
                                    </th>

                                    {subjects.map((subject) => (
                                        <th
                                            key={subject.key}
                                            className="break-words border border-blue-800 px-0.5 py-1 text-center"
                                        >
                                            {subject.shortName}
                                        </th>
                                    ))}

                                    <th className="border border-blue-800 px-0.5 py-1 text-center">
                                        TOTAL
                                    </th>

                                    <th className="border border-blue-800 px-0.5 py-1 text-center">
                                        QUALIFICATION
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {reports.map((report) => (
                                    <tr key={report.id}>
                                        <td className="border border-slate-300 px-0.5 py-1.5 text-center font-bold">
                                            {report.overallPosition !== null &&
                                            report.overallPosition !== undefined
                                                ? ordinal(report.overallPosition)
                                                : "—"}
                                        </td>

                                        <td className="break-words border border-slate-300 px-1 py-1.5 font-semibold uppercase">
                                            {getStudentName(report.student)}
                                        </td>

                                        {subjects.map((subject) => {
                                            const mark = report.subjects.find(
                                                (item: any) =>
                                                    item.key === subject.key
                                            )?.mark;

                                            return (
                                                <td
                                                    key={subject.key}
                                                    className="border border-slate-300 px-0.5 py-1.5 text-center"
                                                >
                                                    {mark ?? "—"}
                                                </td>
                                            );
                                        })}

                                        <td className="border border-slate-300 px-0.5 py-1.5 text-center font-extrabold">
                                            {report.total}
                                        </td>

                                        <td
                                            className={`border border-slate-300 px-0.5 py-1.5 text-center font-extrabold ${
                                                report.qualified
                                                    ? "text-blue-800"
                                                    : "text-red-600"
                                            }`}
                                        >
                                            {report.qualified
                                                ? "QUALIFIED"
                                                : "NOT QUALIFIED"}
                                        </td>
                                    </tr>
                                ))}

                                {reports.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={subjects.length + 4}
                                            className="border border-slate-300 px-3 py-8 text-center text-slate-500"
                                        >
                                            No student results available.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* This footer stays after the last row in the combined report. */}

                    <div className="mt-1.5 flex shrink-0 items-center justify-between border-t border-slate-300 pt-1.5 text-[6.5px]">
                        <div className="flex items-center gap-3">
                            <span className="font-bold text-blue-800">
                                QUALIFIED: Total ≥ {passMark}
                            </span>

                            <span className="font-bold text-red-600">
                                NOT QUALIFIED: Total below {passMark}
                            </span>
                        </div>

                        <span className="text-slate-400">
                            Generated by Easeway School Management
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ======================================================
// MAIN PAGE
// ======================================================

export default function FetchStudentsSubject() {
    const { projectId } = useApp();

    const [selectedProject, setSelectedProject] = useState<any>(null);
    const [projectResolved, setProjectResolved] = useState(false);
    const [projectLoadError, setProjectLoadError] = useState("");
    const [scoreEntryHref, setScoreEntryHref] = useState("");
    const [busyKey, setBusyKey] = useState("");
    const [printJob, setPrintJob] = useState<any>(null);
    const [popupError, setPopupError] = useState("");
    const [expandedProjectId, setExpandedProjectId] = useState<string | null>(
        null
    );
    const [isPrinting, setIsPrinting] = useState(false);

    const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const sheetRefs = useRef<Record<string, HTMLDivElement | null>>({});

    // ==================================================
    // RESOLVE SELECTED PROJECT
    // ==================================================

    useEffect(() => {
        let active = true;

        setProjectResolved(false);

        const routeProjectId =
            new URLSearchParams(window.location.search).get("projectId");
        const selectedProjectId = routeProjectId || projectId;

        if (!selectedProjectId) {
            setSelectedProject(null);
            setExpandedProjectId(null);
            setScoreEntryHref("");
            setProjectResolved(true);

            return () => {
                active = false;
            };
        }

        setScoreEntryHref(
            `/home/project/${encodeURIComponent(String(selectedProjectId))}`
        );
        setProjectLoadError("");

        const loadProject = async () => {
            try {
                const matchedProject =
                    await fetchReportProject(String(selectedProjectId));

                if (!active) return;

                setSelectedProject(matchedProject);
                setExpandedProjectId(
                    matchedProject
                        ? String(
                              matchedProject.id ??
                                  matchedProject.project_id
                          )
                        : null
                );
                setProjectLoadError("");
            } catch (error) {
                console.error("REPORT PROJECT LOAD ERROR:", error);

                if (active) {
                    setSelectedProject(null);
                    setExpandedProjectId(null);
                    setProjectLoadError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load the selected project."
                    );
                }
            } finally {
                if (active) setProjectResolved(true);
            }
        };

        void loadProject();

        return () => {
            active = false;
        };
    }, [projectId]);

    // ==================================================
    // SELECTED PROJECT REPORTS
    // ==================================================

    const projects = useMemo(
        () => (selectedProject ? [selectedProject] : []),
        [selectedProject]
    );

    const reports = useMemo(
        () => buildReports(projects),
        [projects]
    );

    // ==================================================
    // GROUP REPORTS BY PROJECT
    // ==================================================

    const projectGroups = useMemo(() => {
        return projects.map((project, index) => {
            const groupId = getProjectIdentity(project, index);
            const method = getProjectMethod(project);

            const projectReports = reports
                .filter((report) => report.project === project)
                .sort((a, b) => b.total - a.total);

            return {
                id: groupId,
                project,
                method,
                reports: projectReports,
                subjects: getProjectSubjects(method, project),
                passMark: getProjectPassMark(project),
                resultSheets: [projectReports],
            };
        });
    }, [projects, reports]);

    // ==================================================
    // PRINT SELECTED PROJECT
    // ==================================================

    const printProject = (
        group: any,
        type: string,
        studentId = ""
    ) => {
        if (busyKey || isPrinting) return;

        if (group.reports.length === 0) {
            setPopupError(
                "There are no student results available to print."
            );
            return;
        }

        setPopupError("");
        setBusyKey(`${group.id}-${type}`);

        setPrintJob({
            projectId: group.id,
            type,
            studentId,
        });
    };

    // ==================================================
    // PREPARE PRINT CONTENT
    // ==================================================

    useEffect(() => {
        if (!printJob) return;

        let cancelled = false;

        const prepareAndPrint = async () => {
            try {
                setIsPrinting(true);

                await new Promise<void>((resolve) => {
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => resolve());
                    });
                });

                if (cancelled) return;

                const group = projectGroups.find(
                    (item) => item.id === printJob.projectId
                );

                if (!group) {
                    throw new Error(
                        "The selected project could not be found."
                    );
                }

                const selectedStudentReports =
                    printJob.type === "student"
                        ? group.reports.filter(
                              (report) =>
                                  getStudentIdentity(report.student) ===
                                  printJob.studentId
                          )
                        : group.reports;

                const elements =
                    printJob.type === "students" ||
                    printJob.type === "student"
                        ? selectedStudentReports.map(
                              (report) => cardRefs.current[report.id]
                          )
                        : group.resultSheets.map(
                              (_: any, sheetIndex: number) =>
                                  sheetRefs.current[
                                      `${group.id}-${sheetIndex}`
                                  ]
                          );

                const validElements = elements.filter(
                    (element: any) => Boolean(element)
                );

                if (validElements.length === 0) {
                    throw new Error(
                        "The print pages could not be prepared."
                    );
                }

                await document.fonts.ready;

                await Promise.all(
                    validElements.flatMap((element: HTMLElement) =>
                        Array.from(
                            element.querySelectorAll("img")
                        ).map((img) => waitForImage(img as HTMLImageElement))
                    )
                );

                if (cancelled) return;

                await new Promise<void>((resolve) => {
                    requestAnimationFrame(() => resolve());
                });

                if (cancelled) return;

                window.print();
            } catch (error) {
                console.error("PRINT ERROR:", error);
                setPopupError(
                    error instanceof Error
                        ? error.message
                        : "Unable to prepare the print pages. Please try again."
                );

                setPrintJob(null);
                setBusyKey("");
                setIsPrinting(false);
            }
        };

        prepareAndPrint();

        return () => {
            cancelled = true;
        };
    }, [printJob, projectGroups]);

    // ==================================================
    // CLEAR PRINT STATE
    // ==================================================

    useEffect(() => {
        const handleAfterPrint = () => {
            setPrintJob(null);
            setBusyKey("");
            setIsPrinting(false);
        };

        window.addEventListener("afterprint", handleAfterPrint);

        return () => {
            window.removeEventListener("afterprint", handleAfterPrint);
        };
    }, []);

    // ==================================================
    // TOGGLE PROJECT
    // ==================================================

    const toggleProject = (groupId: string) => {
        setExpandedProjectId((current) =>
            current === groupId ? null : groupId
        );
    };

    // ==================================================
    // LOADING
    // ==================================================

    if (!projectResolved) {
        return (
<main className="flex min-h-[75vh] items-center justify-center px-2 sm:px-3 md:px-5">
    <div className="flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-blue-100 bg-white p-8 text-center shadow-sm">

        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-50">
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-800" />
        </div>

        <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-800">
                Loading Student Reports
            </h2>

            <p className="text-sm leading-6 text-slate-600">
                Loading the selected project and its student results.
            </p>
        </div>
    </div>
</main>
        );
    }

    // ==================================================
    // EMPTY STATE
    // ==================================================

    if (!selectedProject) {
        return (
            <main className="flex min-h-[75vh] flex-col items-center justify-center px-2 py-10 text-center sm:px-3 md:px-5">
                <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-50 text-blue-600 ring-8 ring-blue-50/50">
                    <GraduationCap size={40} strokeWidth={1.8} />
                </div>

                <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {projectLoadError
                        ? "Reports Could Not Be Prepared"
                        : "We're Preparing Your Report Card"}
                </h1>

                <p className="mt-3 max-w-md text-sm leading-7 text-slate-500 sm:text-base">
                    {projectLoadError ||
                        "Go to the homepage and select the project you just created."}
                </p>

                <Link
                    href={projectLoadError && scoreEntryHref
                        ? scoreEntryHref
                        : "/home"}
                    className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition-all duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-blue-600/30"
                >
                    {projectLoadError ? (
                        <BookOpen size={18} />
                    ) : (
                        <Home size={18} />
                    )}
                    {projectLoadError
                        ? "Return to Score Entry"
                        : "Return to Homepage"}
                    <ArrowRight size={17} />
                </Link>

                {!projectLoadError && (
                    <p className="mt-4 text-xs text-slate-400">
                        Thank you for your patience.
                    </p>
                )}
            </main>
        );
    }

    if (reports.length === 0) {
        return (
            <main className="flex min-h-[75vh] flex-col items-center justify-center px-2 text-center sm:px-3 md:px-5">
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                    <FileText size={38} />
                </div>

                <h1 className="text-2xl font-bold text-slate-900">
                    No Student Reports Yet
                </h1>

                <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">
                    This project was found, but it does not contain students
                    with report data yet.
                </p>
            </main>
        );
    }

    // ==================================================
    // PAGE UI
    // ==================================================

    return (
        <>
            <style jsx global>{`
                @media print {
                    @page {
                        size: ${printJob?.type === "results"
                            ? "A4 landscape"
                            : "A4 portrait"};
                        margin: 0;
                    }

                    html,
                    body {
                        width: 100% !important;
                        height: auto !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: white !important;
                        overflow: visible !important;
                    }

                    body * {
                        visibility: hidden !important;
                    }

                    #easeway-print-area,
                    #easeway-print-area * {
                        visibility: visible !important;
                    }

                    #easeway-print-area {
                        position: absolute !important;
                        top: 0 !important;
                        left: 0 !important;
                        width: 100% !important;
                        height: auto !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: visible !important;
                        background: white !important;
                        z-index: 999999 !important;
                    }

                    #easeway-print-area .print-page {
                        display: block !important;
                        position: relative !important;
                        width: 210mm !important;
                        height: 297mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: hidden !important;
                        box-shadow: none !important;
                        break-after: page !important;
                        page-break-after: always !important;
                    }

                    #easeway-print-area .print-page:last-child {
                        break-after: auto !important;
                        page-break-after: auto !important;
                    }

                    #easeway-print-area .print-page-results {
                        width: 297mm !important;
                        height: auto !important;
                        min-height: 210mm !important;
                        max-height: none !important;
                        overflow: visible !important;
                        break-after: auto !important;
                        page-break-after: auto !important;
                    }

                    #easeway-print-area .report-card {
                        position: relative !important;
                        width: 244.2mm !important;
                        height: 345.35mm !important;
                        min-height: 345.35mm !important;
                        max-height: 345.35mm !important;
                        margin: 0 !important;
                        padding: 5mm !important;
                        overflow: hidden !important;
                        box-sizing: border-box !important;
                        zoom: 0.86 !important;
                    }

                    #easeway-print-area .class-result-sheet {
                        width: 297mm !important;
                        height: auto !important;
                        min-height: 210mm !important;
                        max-height: none !important;
                        margin: 0 !important;
                        padding: 6mm !important;
                        overflow: visible !important;
                        box-sizing: border-box !important;
                    }

                    #easeway-print-area .class-result-sheet thead {
                        display: table-header-group !important;
                    }

                    #easeway-print-area .class-result-sheet tr {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                    }

                    * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                }
            `}</style>

            <main className="min-h-screen bg-slate-50 px-2 py-1.5 sm:px-3 sm:py-2.5 md:px-3 md:py-3 lg:px-5 lg:py-5">
                <div className="mx-auto max-w-7xl">
                    {/* PAGE HEADER */}

                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                        <div className="bg-gradient-to-r from-blue-950 via-blue-800 to-blue-700 px-5 py-7 sm:px-7">
                            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                                <div className="flex items-start gap-4">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white">
                                        <GraduationCap size={27} />
                                    </div>

                                    <div>
                                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-100">
                                            Academic Management
                                        </p>

                                        <h1 className="mt-1 text-2xl font-bold text-white">
                                            Terminal Reports
                                        </h1>

                                        <p className="mt-2 max-w-xl text-sm leading-6 text-blue-100">
                                            Prepare professional student
                                            report cards and complete class
                                            results for the project you
                                            selected.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* SUMMARY */}

                        <div className="grid grid-cols-2 divide-x divide-slate-200">
                            <div className="flex items-center justify-center gap-3 px-5 py-4">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                                    <Users size={20} />
                                </div>

                                <div>
                                    <p className="text-xs text-slate-500">
                                        Total Students
                                    </p>

                                    <p className="text-xl font-bold text-slate-900">
                                        {reports.length}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center justify-center gap-3 px-5 py-4">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                                    <BookOpen size={20} />
                                </div>

                                <div>
                                    <p className="text-xs text-slate-500">
                                        Selected Project
                                    </p>

                                    <p className="text-xl font-bold text-slate-900">
                                        {projectGroups.length ? "1" : "0"}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* PROJECT DOWNLOAD AREA */}

                    <section className="mx-auto mt-8 max-w-4xl">
                        <div className="mb-6">
                            <h2 className="text-xl font-bold text-slate-900">
                                Selected Project
                            </h2>

                            <p className="mt-1 text-sm leading-6 text-slate-500">
                                Only this project’s students, school details
                                and academic results are shown here.
                            </p>
                        </div>

                        <div className="space-y-5">
                            {projectGroups
                                .filter(
                                    (group) =>
                                        !expandedProjectId ||
                                        group.id === expandedProjectId
                                )
                                .map((group) => {
                                    const project = group.project;

                                    const projectName =
                                        project.header ??
                                        project.name ??
                                        "Untitled Project";

                                    const projectClass =
                                        project.class_name ??
                                        project.class ??
                                        project.grade ??
                                        "";

                                    const isExpanded =
                                        expandedProjectId === group.id;

                                    const qualifiedCount =
                                        group.reports.filter(
                                            (report: any) => report.qualified
                                        ).length;

                                    const notQualifiedCount =
                                        group.reports.length -
                                        qualifiedCount;

                                    const printingStudents =
                                        busyKey === `${group.id}-students`;

                                    const printingResults =
                                        busyKey === `${group.id}-results`;

                                    return (
                                        <article
                                            key={group.id}
                                            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
                                        >
                                            {/* PROJECT HEADER */}

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleProject(group.id)
                                                }
                                                className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-5 text-left transition hover:bg-slate-50 sm:px-6"
                                            >
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                                                        <School size={23} />
                                                    </div>

                                                    <div className="min-w-0">
                                                        <h3 className="truncate text-base font-bold text-slate-900">
                                                            {projectName}
                                                        </h3>

                                                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                                            <span>
                                                                {group.method ===
                                                                "PRIMARY"
                                                                    ? "Primary"
                                                                    : "Junior High School"}
                                                            </span>

                                                            {projectClass && (
                                                                <span>
                                                                    Class:{" "}
                                                                    {projectClass}
                                                                </span>
                                                            )}

                                                            <span>
                                                                {
                                                                    group.reports
                                                                        .length
                                                                }{" "}
                                                                {group.reports
                                                                    .length ===
                                                                1
                                                                    ? "Student"
                                                                    : "Students"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex shrink-0 items-center gap-3">
                                                    <span className="hidden rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 sm:inline-flex">
                                                        Pass mark:{" "}
                                                        {group.passMark}
                                                    </span>

                                                    <ChevronDown
                                                        size={20}
                                                        className={`text-slate-400 transition-transform ${
                                                            isExpanded
                                                                ? "rotate-180"
                                                                : ""
                                                        }`}
                                                    />
                                                </div>
                                            </button>

                                            {/* PROJECT CONTENT */}

                                            {isExpanded && (
                                                <div className="border-t border-slate-100 px-5 py-5 sm:px-6">
                                                    <div className="mb-5">
                                                        <p className="text-sm font-semibold text-slate-800">
                                                            Academic report
                                                            centre
                                                        </p>

                                                        <p className="mt-1 text-xs leading-5 text-slate-500">
                                                            Print individual
                                                            A4 report cards for
                                                            every student or
                                                            generate ranked
                                                            class results
                                                            sheets showing
                                                            subject marks,
                                                            total scores and
                                                            qualification
                                                            status.
                                                        </p>
                                                    </div>

                                                    {/* PROJECT STATISTICS */}

                                                    <div className="mb-5 grid grid-cols-3 gap-2">
                                                        <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
                                                            <p className="text-[10px] font-medium text-slate-500">
                                                                Students
                                                            </p>

                                                            <p className="mt-1 text-lg font-bold text-slate-900">
                                                                {
                                                                    group
                                                                        .reports
                                                                        .length
                                                                }
                                                            </p>
                                                        </div>

                                                        <div className="rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-3">
                                                            <p className="text-[10px] font-medium text-blue-700">
                                                                Qualified
                                                            </p>

                                                            <p className="mt-1 text-lg font-bold text-blue-900">
                                                                {
                                                                    qualifiedCount
                                                                }
                                                            </p>
                                                        </div>

                                                        <div className="rounded-xl border border-red-100 bg-red-50/60 px-3 py-3">
                                                            <p className="text-[10px] font-medium text-red-600">
                                                                Not Qualified
                                                            </p>

                                                            <p className="mt-1 text-lg font-bold text-red-700">
                                                                {
                                                                    notQualifiedCount
                                                                }
                                                            </p>
                                                        </div>
                                                    </div>

                                                    {/* METHOD-SPECIFIC SUBJECTS */}

                                                    <div className="mb-5">
                                                        <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                            {group.method ===
                                                            "PRIMARY"
                                                                ? "Primary subjects in this project"
                                                                : "JHS subjects in this project"}
                                                        </p>

                                                        <div className="flex flex-wrap gap-2">
                                                            {group.subjects.map(
                                                                (
                                                                    subject: any
                                                                ) => (
                                                                    <span
                                                                        key={
                                                                            subject.key
                                                                        }
                                                                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600"
                                                                    >
                                                                        {
                                                                            subject.name
                                                                        }
                                                                    </span>
                                                                )
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* PRINT BUTTONS */}

                                                    <div className="grid gap-3 sm:grid-cols-2">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                printProject(
                                                                    group,
                                                                    "students",
                                                                    ""
                                                                )
                                                            }
                                                            disabled={
                                                                Boolean(
                                                                    busyKey
                                                                ) ||
                                                                group.reports
                                                                    .length ===
                                                                    0
                                                            }
                                                            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-950 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            {printingStudents ? (
                                                                <>
                                                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                                                    Preparing
                                                                    Reports...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Printer
                                                                        size={
                                                                            17
                                                                        }
                                                                    />
                                                                    Print
                                                                    Student
                                                                    Reports
                                                                </>
                                                            )}
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                printProject(
                                                                    group,
                                                                    "results",
                                                                    ""
                                                                )
                                                            }
                                                            disabled={
                                                                Boolean(
                                                                    busyKey
                                                                ) ||
                                                                group.reports
                                                                    .length ===
                                                                    0
                                                            }
                                                            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3.5 text-sm font-bold text-blue-950 transition hover:border-blue-300 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            {printingResults ? (
                                                                <>
                                                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-800 border-t-transparent" />
                                                                    Preparing
                                                                    Results...
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Printer
                                                                        size={
                                                                            17
                                                                        }
                                                                    />
                                                                    Print All
                                                                    Results
                                                                </>
                                                            )}
                                                        </button>
                                                    </div>

                                                    <p className="mt-3 text-center text-[10px] leading-5 text-slate-400">
                                                        Student reports: A4
                                                        portrait
                                                        {" · "}
                                                        Class results: A4
                                                        landscape
                                                        {" · "}
                                                        Use your printer to
                                                        print the selected
                                                        project
                                                    </p>
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                        </div>
                    </section>
                </div>
            </main>

            {/* ==================================================
                HIDDEN PRINT AREA
                ONLY THE SELECTED PROJECT IS RENDERED HERE
            ================================================== */}

            <div
                id="easeway-print-area"
                aria-hidden="true"
                className="pointer-events-none fixed -left-[100000px] top-0"
            >
                {printJob &&
                    projectGroups
                        .filter(
                            (group) => group.id === printJob.projectId
                        )
                        .map((group) => (
                            <div
                                key={`${group.id}-${printJob.type}`}
                                data-print-group={group.id}
                            >
                                {(printJob.type === "students" ||
                                    printJob.type === "student") &&
                                    group.reports
                                        .filter(
                                            (report: any) =>
                                                printJob.type === "students" ||
                                                getStudentIdentity(
                                                    report.student
                                                ) === printJob.studentId
                                        )
                                        .map((report: any) => (
                                            <div
                                                key={report.id}
                                                className="print-page"
                                            >
                                                <TerminalReportCard
                                                    report={report}
                                                    cardRef={(element) => {
                                                        cardRefs.current[
                                                            report.id
                                                        ] = element;
                                                    }}
                                                />
                                            </div>
                                        ))}

                                {printJob.type === "results" &&
                                    group.resultSheets.map(
                                        (
                                            pageReports: any[],
                                            sheetIndex: number
                                        ) => (
                                            <div
                                                key={`${group.id}-results`}
                                                className="print-page print-page-results"
                                            >
                                                <ClassResultSheet
                                                    project={group.project}
                                                    reports={pageReports}
                                                    sheetRef={(element) => {
                                                        sheetRefs.current[
                                                            `${group.id}-${sheetIndex}`
                                                        ] = element;
                                                    }}
                                                />
                                            </div>
                                        )
                                    )}
                            </div>
                        ))}
            </div>

            {/* ERROR POPUP */}

            {popupError && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/50 p-4">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="print-error-title"
                        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
                    >
                        <div className="flex items-center justify-between border-b border-red-100 bg-red-50 px-5 py-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                                    <AlertCircle size={22} />
                                </div>

                                <h2
                                    id="print-error-title"
                                    className="text-base font-bold text-red-800"
                                >
                                    Printing Error
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={() => setPopupError("")}
                                aria-label="Close error"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-100 hover:text-red-700"
                            >
                                <X size={19} />
                            </button>
                        </div>

                        <div className="px-5 py-5">
                            <p className="text-sm leading-6 text-slate-600">
                                {popupError}
                            </p>

                            <button
                                type="button"
                                onClick={() => setPopupError("")}
                                className="mt-5 w-full cursor-pointer rounded-xl bg-blue-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
