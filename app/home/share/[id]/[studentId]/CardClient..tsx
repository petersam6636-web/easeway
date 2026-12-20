
"use client";

import useApp from "@/lib/useApp";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    Printer,
    GraduationCap,
    AlertCircle,
} from "lucide-react";
import { getCompetitionRank } from "@/utils/ranking";

type DataRecord = Record<string, any>;

type CardClientProps = {
    projectId: string;
    studentId: string;
};

type StoredShareData = {
    project: DataRecord;
};

type SubjectResult = {
    name: string;
    mark: number | null;
    examMark: number | null;
    classMark: number | null;
    position: number | null;
};

type ReportMethod = "JHS" | "PRIMARY" | "CUSTOM";

const SUBJECTS: Record<"JHS" | "PRIMARY", string[]> = {
    JHS: [
        "English",
        "Mathematics",
        "Science",
        "Computing",
        "Social Studies",
        "Creative Arts",
        "Career Technology",
        "RME",
        "Fante/twi",
    ],

    PRIMARY: [
        "English",
        "Mathematics",
        "Science",
        "Computing",
        "Creative Arts",
        "RME",
        "HIstory",
        "Fante/twi",
    ],
};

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

const SUBJECT_ALIASES: Record<string, string[]> = {
    English: ["english", "english language"],
    Mathematics: ["mathematics", "maths", "math"],
    Science: ["science", "integrated science"],

    Computing: [
        "computing",
        "ict",
        "information communication technology",
    ],

    "Social Studies": [
        "social studies",
        "social_studies",
        "social studies education",
    ],

    "Creative Arts": [
        "creative arts",
        "creative_arts",
        "creative arts and design",
        "creative arts design",
    ],

    "Career Technology": [
        "career technology",
        "career_technology",
        "career tech",
        "career technology education",
    ],

    RME: ["rme", "religious and moral education"],
    HIstory: ["history"],
    "Fante/twi": ["fante", "twi", "fante/twi"],
};

const SCORE_KEYS = [
    "value",
    "mark",
    "marks",
    "score",
    "obtained_marks",
    "obtainedMarks",
    "total_score",
];

function normalize(value: unknown) {
    return String(value ?? "")
        .trim()
        .toLowerCase()
        .replace(/[_-]/g, " ")
        .replace(/\s+/g, " ");
}

function getNewRemark(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) {
        return "Not Graded";
    }

    if (mark >= 80) return "Highly Proficient";
    if (mark >= 68) return "Proficient";
    if (mark >= 54) return "Approaching Proficient";
    if (mark >= 40) return "Developing";

    return "Emerging";
}

function getBasicGradeInfo(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) {
        return null;
    }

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

function getGrade(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) return "—";
    if (mark >= 80) return "A";
    if (mark >= 70) return "B";
    if (mark >= 60) return "C";
    if (mark >= 45) return "D";
    if (mark >= 35) return "E";
    return "F";
}

function isSecondarySchool(project: DataRecord) {
    return getSchoolLevel(project) === "Secondary school";
}

function getSchoolLevel(project: DataRecord) {
    return String(project.level ?? "").trim().toLowerCase() === "secondary school"
        ? "Secondary school"
        : "Basic School";
}

function getMethod(project: DataRecord): ReportMethod {
    const method = String(
        project.method ?? project.project_method ?? "JHS"
    )
        .toUpperCase()
        .trim();

    if (method === "CUSTOM") return "CUSTOM";
    return method.includes("PRIMARY") ? "PRIMARY" : "JHS";
}

function getProjectSubjectNames(project: DataRecord, method: ReportMethod) {
    if (method === "CUSTOM") {
        return Array.isArray(project.custom_subjects)
            ? project.custom_subjects
                  .map((subject: DataRecord) =>
                      String(subject.subject_name ?? "").trim()
                  )
                  .filter(Boolean)
            : [];
    }

    return SUBJECTS[method];
}

function getSubjectName(record: DataRecord) {
    return (
        record.subject_name ??
        record.subjectName ??
        record.subject ??
        record.name ??
        record.title ??
        ""
    );
}

function getScore(record: DataRecord): number | null {
    for (const key of SCORE_KEYS) {
        const value = record?.[key];

        if (
            value !== null &&
            value !== undefined &&
            value !== "" &&
            Number.isFinite(Number(value))
        ) {
            return Number(value);
        }
    }

    return null;
}
function getSubjectScores(
    student: DataRecord,
    method: ReportMethod,
    subject: string
): { examMark: number | null; classMark: number | null } {
    if (method === "CUSTOM") {
        const customSubject = Array.isArray(student.custom_subjects)
            ? student.custom_subjects.find(
                  (record: DataRecord) =>
                      normalize(getSubjectName(record)) === normalize(subject)
              )
            : null;

        if (!customSubject) return { examMark: null, classMark: null };

        const examMark = getScore(customSubject);
        const classMark = Number(customSubject.class_text);
        const validClassMark =
            customSubject.class_text !== null &&
            customSubject.class_text !== undefined &&
            customSubject.class_text !== "" &&
            Number.isFinite(classMark)
                ? classMark
                : null;

        return { examMark, classMark: validClassMark };
    }

    const relationKey =
        method === "PRIMARY"
            ? "primary_subjects"
            : "jhs_subjects";

    const dataKey =
        method === "PRIMARY"
            ? "primary_student_data"
            : "jhs_student_data";

    const aliases =
        SUBJECT_ALIASES[subject] ?? [normalize(subject)];

    const normalizedAliases = aliases.map(normalize);

    const findMark = (sources: unknown[]) => {
        for (const source of sources) {
            if (!source) continue;

            const records = Array.isArray(source)
                ? source
                : [source];

            for (const record of records) {
                if (!record || typeof record !== "object") {
                    continue;
                }

                const recordSubject = normalize(
                    getSubjectName(record as DataRecord)
                );

                if (
                    recordSubject &&
                    normalizedAliases.includes(recordSubject)
                ) {
                    const score = getScore(record as DataRecord);

                    if (score !== null) return score;
                }

                for (const [key, value] of Object.entries(record)) {
                    if (
                        !normalizedAliases.includes(normalize(key))
                    ) {
                        continue;
                    }

                    if (
                        value !== null &&
                        value !== undefined &&
                        value !== "" &&
                        typeof value !== "object" &&
                        Number.isFinite(Number(value))
                    ) {
                        return Number(value);
                    }

                    if (value && typeof value === "object") {
                        const nestedScore = getScore(
                            value as DataRecord
                        );

                        if (nestedScore !== null) {
                            return nestedScore;
                        }
                    }
                }
            }
        }

        return null;
    };

    const classTextRelation =
        method === "PRIMARY"
            ? student?.primary_classText
            : student?.jhs_classText;
    return {
        examMark: findMark([
            student?.[relationKey],
            student?.[dataKey],
        ]),
        classMark: findMark([classTextRelation]),
    };
}

function getSubjectMark(
    student: DataRecord,
    method: ReportMethod,
    subject: string,
    includeClassScores = false
): number | null {
    const { examMark, classMark } = getSubjectScores(
        student,
        method,
        subject
    );

    if (!includeClassScores) return examMark;
    return examMark === null && classMark === null
        ? null
        : (examMark ?? 0) + (classMark ?? 0);
}

function getStudentInfo(
    student: DataRecord,
    method: ReportMethod
): DataRecord {
    const value =
        method === "PRIMARY"
            ? student.primary_student_data ??
              student.primary_student_info
            : student.jhs_student_data ??
              student.jhs_student_info;

    if (Array.isArray(value)) {
        return value[0] ?? {};
    }

    return value ?? {};
}

function getStudentName(student: DataRecord) {
    return (
        student.full_name ??
        student.name ??
        student.student_name ??
        "Student"
    );
}

function getSubjectPosition(
    student: DataRecord,
    students: DataRecord[],
    method: ReportMethod,
    subject: string,
    includeClassText = false
): number | null {
    const studentMark = getSubjectMark(
        student,
        method,
        subject,
        includeClassText
    );

    if (studentMark === null) return null;

    const subjectMarks = students.map((item) =>
        getSubjectMark(item, method, subject, includeClassText)
    );

    return getCompetitionRank(studentMark, subjectMarks);
}

function getStudentTotal(
    student: DataRecord,
    method: ReportMethod,
    subjects: string[],
    includeClassText = false
) {
    return subjects.reduce((total, subject) => {
        return (
            total +
            (getSubjectMark(
                student,
                method,
                subject,
                includeClassText
            ) ?? 0)
        );
    }, 0);
}

function formatDate(value: unknown) {
    if (!value) return "Not specified";

    const date = new Date(String(value));

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

function getNumericAttendance(value: unknown) {
    if (value === null || value === undefined || value === "") return null;

    const text = String(value).trim();
    if (!text) return null;

    const isPercentage = text.endsWith("%");
    const number = Number(isPercentage ? text.slice(0, -1).trim() : text);

    return Number.isFinite(number) ? { number, isPercentage } : null;
}

function ordinal(value: number | null) {
    if (!value) return "N/A";

    const remainder = value % 100;

    if (remainder >= 11 && remainder <= 13) {
        return `${value}th`;
    }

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

export default function CardClient({
    projectId,
    studentId,
}: CardClientProps) {
    const [storedData, setStoredData] =
        useState<StoredShareData | null>(null);

    const { setSearching } = useApp();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        setSearching(false);

        let active = true;

        try {
            if (!projectId || !studentId) {
                throw new Error(
                    "The report card link is invalid."
                );
            }

            const storageKey = `easeway-share-${projectId}`;

            const saved = sessionStorage.getItem(storageKey);

            if (!saved) {
                throw new Error(
                    "Your report information is no longer available. Please return to the student search page and search again."
                );
            }

            const parsed = JSON.parse(saved) as StoredShareData;

            if (
                !parsed?.project ||
                String(parsed.project.id) !== String(projectId)
            ) {
                throw new Error(
                    "The saved report information is invalid. Please search for your name again."
                );
            }

            const students = Array.isArray(parsed.project.students)
                ? parsed.project.students
                : [];

            const studentExists = students.some(
                (student: DataRecord) =>
                    String(student.id) === String(studentId)
            );

            if (!studentExists) {
                throw new Error(
                    "The student record could not be found in this project. Please search again."
                );
            }

            if (active) {
                setStoredData(parsed);
            }
        } catch (err) {
            console.error("REPORT CARD LOAD ERROR:", err);

            if (active) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load this report card."
                );
            }
        } finally {
            if (active) {
                setLoading(false);
            }
        }

        return () => {
            active = false;
        };
    }, [projectId, studentId, setSearching]);

    const report = useMemo(() => {
        if (!storedData) return null;

        const project = storedData.project;

        const method = getMethod(project);
        const includeClassText = project.class_text === true;

        const subjects = getProjectSubjectNames(project, method);

        const students: DataRecord[] = Array.isArray(
            project.students
        )
            ? project.students
            : [];

        const student = students.find(
            (item) => String(item.id) === String(studentId)
        );

        if (!student) return null;

        const results: SubjectResult[] = subjects.map(
            (subject) => {
                const { examMark, classMark } = getSubjectScores(
                    student,
                    method,
                    subject
                );
                const mark = getSubjectMark(
                    student,
                    method,
                    subject,
                    includeClassText
                );

                return {
                    name: subject,
                    mark,
                    examMark,
                    classMark: includeClassText ? classMark : null,
                    position: getSubjectPosition(
                        student,
                        students,
                        method,
                        subject,
                        includeClassText
                    ),
                };
            }
        );

        const total = results.reduce(
            (sum, item) => sum + (item.mark ?? 0),
            0
        );

        const markedSubjects = results.filter(
            (item) => item.mark !== null
        ).length;

        const maximum = markedSubjects * 100;

        const average =
            markedSubjects > 0
                ? total / markedSubjects
                : 0;

        const allTotals = students.map((item) =>
            getStudentTotal(
                item,
                method,
                subjects,
                includeClassText
            )
        );

        const overallPosition = getCompetitionRank(
            total,
            allTotals
        );

        const rawPassMark = Number(project.passMark ?? 0);

        const passMark = Number.isFinite(rawPassMark)
            ? rawPassMark
            : 0;

        const studentInfo = getStudentInfo(
            student,
            method
        );

        const secondarySchool = isSecondarySchool(project);

        return {
            project,
            method,
            student,
            studentInfo,
            results,
            total,
            maximum,
            average,
            overallPosition,
            projectStudentCount: students.length,
            includeClassText,
            passMark,
            qualified: markedSubjects > 0 && total >= passMark,
            overallRemark:
                markedSubjects > 0
                    ? isSecondarySchool(project)
                        ? getNewRemark(average)
                        : getBasicGradeRemark(average)
                    : "Not Graded",
            school: project.school_data ?? {},
        };
    }, [storedData, studentId]);

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-950" />

                    <p className="mt-4 text-sm font-medium text-slate-500">
                        Preparing your report card...
                    </p>
                </div>
            </div>
        );
    }

    if (error || !report) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-slate-50 px-2 py-10 sm:px-3 md:px-5">
                <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                        <AlertCircle size={30} />
                    </div>

                    <h1 className="mt-5 text-xl font-bold text-slate-900">
                        Report Card Unavailable
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                        {error ||
                            "Unable to prepare this report card."}
                    </p>

                    <Link
                        href={`/home/share/${encodeURIComponent(projectId)}`}
                        className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-950 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800"
                    >
                        <ArrowLeft size={17} />
                        Search Again
                    </Link>
                </div>
            </main>
        );
    }

    const {
        project,
        method,
        includeClassText,
        student,
        studentInfo,
        results,
        total,
        maximum,
        average,
        overallPosition,
        projectStudentCount,
        passMark,
        qualified,
        overallRemark,
        school,
    } = report;
    const secondarySchool = isSecondarySchool(project);

    const schoolName =
        school.school_name ??
        project.header ??
        project.name ??
        "School Name";

    const logo = String(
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

    const region =
        school.location ?? project.location ?? "Not specified";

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

    const profileFields = [
        {
            label: "Age",
            value: studentInfo.age ?? student.age,
        },
        {
            label: "House",
            value:
                studentInfo.house ??
                studentInfo.house_name ??
                student.house ??
                student.house_name,
        },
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
                studentInfo.parent_phone ??
                student.phone,
        },
    ].filter(
        (item) =>
            item.value !== null &&
            item.value !== undefined &&
            item.value !== ""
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
        <main className="min-h-screen bg-slate-50 px-2 py-1.5 sm:px-3 sm:py-2 md:px-2 lg:px-5 lg:py-5">
            <style jsx global>{`
                #report-print-card {
                    display: none !important;
                }

                /*
                 * PRINT SETTINGS
                 *
                 * The report is placed on one A4 page.
                 * It is absolutely positioned instead of fixed,
                 * because fixed elements can repeat on every page.
                 */

                @page {
                    size: A4 portrait;
                    margin: 0;
                }

                @media print {
                    #report-print-card {
                        display: block !important;
                    }

                    html,
                    body {
                        width: 210mm !important;
                        height: 297mm !important;
                        min-height: 297mm !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: hidden !important;
                        background: #ffffff !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }

                    /*
                     * Hide the complete website, including
                     * navigation, headers and surrounding layout.
                     */
                    body * {
                        visibility: hidden !important;
                    }

                    /*
                     * Make only the report card visible.
                     */
                    .report-paper,
                    .report-paper * {
                        visibility: visible !important;
                    }

                    /*
                     * One-page A4 layout.
                     *
                     * 244.2mm x 345.35mm is scaled by 0.86,
                     * giving an effective size of approximately
                     * 210mm x 297mm.
                     *
                     * This gives the card more layout room before
                     * scaling it down to the physical A4 page.
                     */
                    .report-paper {
                        display: block !important;
                        position: absolute !important;
                        top: 0 !important;
                        left: 0 !important;

                        width: 244.2mm !important;
                        height: 345.35mm !important;

                        max-width: none !important;
                        min-width: 0 !important;
                        min-height: 0 !important;

                        box-sizing: border-box !important;
                        margin: 0 !important;
                        padding: 5mm !important;

                        border: none !important;
                        border-radius: 4mm !important;
                        box-shadow: none !important;

                        overflow: hidden !important;

                        zoom: 0.86 !important;

                        break-before: avoid !important;
                        break-after: avoid !important;
                        break-inside: avoid !important;
                        page-break-before: avoid !important;
                        page-break-after: avoid !important;
                        page-break-inside: avoid !important;
                    }

                    /*
                     * Never print the Back or Print buttons.
                     */
                    .no-print {
                        display: none !important;
                        visibility: hidden !important;
                    }

                    /*
                     * Keep the report's colors and backgrounds.
                     */
                    .report-paper,
                    .report-paper * {
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }

                    /*
                     * Prevent table rows and sections from
                     * splitting during printing.
                     */
                    .report-paper table,
                    .report-paper thead,
                    .report-paper tbody,
                    .report-paper tr,
                    .report-paper section,
                    .report-paper header,
                    .report-paper footer {
                        break-inside: avoid !important;
                        page-break-inside: avoid !important;
                    }

                    /*
                     * Remove screen-only horizontal scrolling.
                     */
                    .report-paper .overflow-x-auto {
                        overflow: visible !important;
                    }
                }
            `}</style>

            {/* Navigation and print controls */}
            <div className="no-print mx-auto flex w-full max-w-[850px] items-center">
                <Link
                    href={`/home/share/${encodeURIComponent(projectId)}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                    <ArrowLeft size={17} />
                    Back
                </Link>
            </div>

            <section className="no-print mx-auto flex min-h-[70vh] w-full max-w-[560px] items-center justify-center">
                <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl sm:p-8 lg:p-10">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-900">
                        <GraduationCap size={34} />
                    </div>

                    <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
                        {schoolName}
                    </p>

                    <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                        Your report card is ready
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-slate-500">
                        Select Print Report to open the print dialog for{" "}
                        <span className="font-semibold text-slate-700">
                            {studentName}
                        </span>
                        .
                    </p>

                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="mt-7 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-950 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800"
                    >
                        <Printer size={18} />
                        Print Report
                    </button>
                </div>
            </section>

            <article
                id="report-print-card"
                aria-hidden="true"
                className="report-paper relative mx-auto box-border flex h-[345.35mm] w-[244.2mm] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-[5mm] text-slate-900 shadow-sm"
                style={{
                    fontFamily: "Arial, sans-serif",
                    printColorAdjust: "exact",
                    WebkitPrintColorAdjust: "exact",
                }}
            >
                <div className="pointer-events-none absolute inset-[3mm] rounded-xl border-2 border-blue-950/80" />

                {logo && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <img
                            src={logo}
                            alt=""
                            crossOrigin="anonymous"
                            className="h-[105mm] w-[105mm] rounded-full object-contain opacity-[0.06]"
                        />
                    </div>
                )}

                <div className="relative z-10 flex min-h-0 flex-1 flex-col">
                    <header className="shrink-0 border-b-2 border-blue-950 pb-4 text-center">
                        <div className="flex items-center justify-center gap-4">
                            {logo ? (
                                <img
                                    src={logo}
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

                            {logo ? (
                                <img
                                    src={logo}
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
                            <p className="font-bold text-slate-900">
                                {term}
                            </p>
                        </div>

                        <div>
                            <p className="text-slate-500">Academic Year</p>
                            <p className="font-bold text-slate-900">
                                {academicYear ||
                                    (vacationDate
                                        ? new Date(
                                              String(vacationDate)
                                          ).getFullYear()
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
                                {results.map((item) => (
                                    <tr key={item.name}>
                                        <td className="break-words border border-slate-300 px-2 py-2 font-semibold text-slate-800">
                                            {item.name}
                                        </td>

                                        <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                            {item.examMark ?? "—"}
                                        </td>

                                        {includeClassText && (
                                            <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                                {item.classMark ?? "—"}
                                            </td>
                                        )}

                                        {includeClassText && (
                                            <td className="border border-slate-300 px-1 py-2 text-center font-bold text-slate-900">
                                                {item.mark ?? "—"}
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
                                                ? getGrade(item.mark)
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
                                {overallRemark}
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

                    {profileFields.length > 0 && (
                        <section className="mt-4 rounded-xl border border-slate-300 p-3">
                            <h3 className="mb-2 text-[10px] font-extrabold uppercase text-blue-950">
                                Student Information
                            </h3>

                            <div className="grid grid-cols-4 gap-3 text-[10px]">
                                {profileFields.map((field) => (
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
                                    Class Teacher&apos;s Remark
                                </p>
                                <p className="min-h-[28px]">
                                    {teacherRemark || " "}
                                </p>
                            </div>

                            <div className="rounded-xl border border-slate-300 p-3">
                                <p className="mb-1 font-bold uppercase text-blue-950">
                                    Head Teacher&apos;s Remark
                                </p>
                                <p className="min-h-[28px]">
                                    {headTeacherRemark || " "}
                                </p>
                            </div>
                        </section>
                    )}

                    <section className="mt-auto grid grid-cols-3 gap-8 px-5 pb-2 pt-8 text-center text-[10px]">
                        <div className="border-t border-slate-500 pt-2 font-semibold">
                            Class Teacher&apos;s Signature
                        </div>
                        <div className="border-t border-slate-500 pt-2 font-semibold">
                            Head Teacher&apos;s Signature
                        </div>
                        <div className="border-t border-slate-500 pt-2 font-semibold">
                            Parent / Guardian
                        </div>
                    </section>

                    <footer className="shrink-0 border-t border-blue-200 pt-2 text-center text-[8px] font-semibold uppercase tracking-wider text-slate-400">
                        Generated by Easeway School Management
                    </footer>
                </div>
            </article>
        </main>
    );
}
