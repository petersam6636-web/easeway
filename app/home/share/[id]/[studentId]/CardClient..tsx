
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
    position: number | null;
    newRemark: string;
    remark: string;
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

function getRemark(mark: number | null) {
    if (mark === null || !Number.isFinite(mark)) {
        return "Not Graded";
    }

    if (mark >= 80) return "Excellent";
    if (mark >= 70) return "Very Good";
    if (mark >= 60) return "Good";
    if (mark >= 45) return "Credit";
    if (mark >= 35) return "Pass";

    return "Fail";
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
function getSubjectMark(
    student: DataRecord,
    method: ReportMethod,
    subject: string,
    includeClassText = false
): number | null {
    if (method === "CUSTOM") {
        const customSubject = Array.isArray(student.custom_subjects)
            ? student.custom_subjects.find(
                  (record: DataRecord) =>
                      normalize(getSubjectName(record)) === normalize(subject)
              )
            : null;

        if (!customSubject) return null;

        const examMark = getScore(customSubject);
        if (!includeClassText) return examMark;

        const classMark = Number(customSubject.class_text);
        const validClassMark =
            customSubject.class_text !== null &&
            customSubject.class_text !== undefined &&
            customSubject.class_text !== "" &&
            Number.isFinite(classMark)
                ? classMark
                : null;

        return examMark === null && validClassMark === null
            ? null
            : (examMark ?? 0) + (validClassMark ?? 0);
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

    const examMark = findMark([
        student?.[relationKey],
        student?.[dataKey],
    ]);

    if (!includeClassText) return examMark;

    const classTextRelation =
        method === "PRIMARY"
            ? student?.primary_classText
            : student?.jhs_classText;
    const classTextMark = findMark([classTextRelation]);

    return examMark === null && classTextMark === null
        ? null
        : (examMark ?? 0) + (classTextMark ?? 0);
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
                const mark = getSubjectMark(
                    student,
                    method,
                    subject,
                    includeClassText
                );

                return {
                    name: subject,
                    mark,
                    position: getSubjectPosition(
                        student,
                        students,
                        method,
                        subject,
                        includeClassText
                    ),
                    newRemark: getNewRemark(mark),
                    remark: getRemark(mark),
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

        const maximum =
            markedSubjects * (includeClassText ? 200 : 100);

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
            overallRemark: getRemark(
                markedSubjects > 0 ? average : null
            ),
            school: project.school_data ?? {},
        };
    }, [storedData, studentId]);

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className={`mx-auto h-10 w-10 animate-spin rounded-full border-4 ${reportTheme.softBorder} ${reportTheme.spinner}`} />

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
                        className={`mt-6 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-white ${reportTheme.action}`}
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

    const reportTheme =
        method === "CUSTOM"
            ? {
                  text: "text-amber-950",
                  darkBackground: "bg-amber-950",
                  darkBorder: "border-amber-950",
                  mediumBorder: "border-amber-800",
                  softBackground: "bg-yellow-50",
                  softBorder: "border-yellow-200",
                  outline: "border-amber-950/80",
                  spinner: "border-t-amber-950",
                  action: "bg-amber-800 hover:bg-amber-900",
              }
            : method === "PRIMARY"
              ? {
                    text: "text-green-950",
                    darkBackground: "bg-green-950",
                    darkBorder: "border-green-950",
                    mediumBorder: "border-green-800",
                    softBackground: "bg-green-50",
                    softBorder: "border-green-200",
                    outline: "border-green-950/80",
                    spinner: "border-t-green-950",
                    action: "bg-green-800 hover:bg-green-900",
                }
              : {
                    text: "text-blue-950",
                    darkBackground: "bg-blue-950",
                    darkBorder: "border-blue-950",
                    mediumBorder: "border-blue-800",
                    softBackground: "bg-blue-50",
                    softBorder: "border-blue-200",
                    outline: "border-blue-950/80",
                    spinner: "border-t-blue-950",
                    action: "bg-blue-950 hover:bg-blue-800",
                };

    const schoolName =
        school.school_name ??
        project.header ??
        project.name ??
        "School Name";

    const logo = String(
        school.logo_image ?? project.school_logo ?? ""
    );

    const studentName = getStudentName(student);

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

    const attendance = studentInfo.attendance;
    const attitude =
        studentInfo.attitude ?? studentInfo.behaviour;
    const interest = studentInfo.interest;

    const teacherRemark =
        studentInfo.teacher_remark ??
        studentInfo.class_teacher_remark ??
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
                        border-radius: 0 !important;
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
                    <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${reportTheme.softBackground} ${reportTheme.text}`}>
                        <GraduationCap size={34} />
                    </div>

                    <p className={`mt-5 text-xs font-bold uppercase tracking-[0.18em] ${reportTheme.text}`}>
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
                        className={`mt-7 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-bold text-white shadow-sm transition ${reportTheme.action}`}
                    >
                        <Printer size={18} />
                        Print Report
                    </button>
                </div>
            </section>

            <article
                id="report-print-card"
                aria-hidden="true"
                className="report-paper relative mx-auto box-border flex h-[345.35mm] w-[244.2mm] flex-col overflow-hidden bg-white p-[5mm] text-slate-900"
                style={{
                    fontFamily: "Arial, sans-serif",
                    printColorAdjust: "exact",
                    WebkitPrintColorAdjust: "exact",
                }}
            >
                <div className={`pointer-events-none absolute inset-[3mm] border-2 ${reportTheme.outline}`} />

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
                    <header className={`shrink-0 border-b-2 pb-4 text-center ${reportTheme.darkBorder}`}>
                        <div className="flex items-center justify-center gap-4">
                            {logo ? (
                                <img
                                    src={logo}
                                    alt="School logo"
                                    crossOrigin="anonymous"
                                    className="h-[22mm] w-[22mm] shrink-0 rounded-full border border-slate-200 bg-white object-cover"
                                />
                            ) : (
                                <div className={`flex h-[22mm] w-[22mm] shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 ${reportTheme.text}`}>
                                    <GraduationCap size={38} />
                                </div>
                            )}

                            <div className="min-w-0 flex-1">
                                <h1 className={`break-words text-[22px] font-extrabold uppercase tracking-wide ${reportTheme.text}`}>
                                    {schoolName}
                                </h1>

                                {region && (
                                    <p className="mt-1 text-[11px] text-slate-600">
                                        {region}
                                    </p>
                                )}

                                <div className={`mt-3 inline-block rounded-md px-10 py-2 text-white ${reportTheme.darkBackground}`}>
                                    <h2 className="text-[15px] font-extrabold uppercase tracking-[0.2em]">
                                        Terminal Report
                                    </h2>
                                </div>

                                <p className="mt-2 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                                    {method === "CUSTOM"
                                        ? "Custom Project"
                                        : method === "PRIMARY"
                                          ? "Primary School"
                                          : "Junior High School"}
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

                    <section className="mt-4 grid grid-cols-5 gap-3 border-b border-slate-300 pb-3 text-[11px]">
                        <div>
                            <p className="text-slate-500">Class</p>
                            <p className="font-bold text-slate-900">
                                {project.description || "Not specified"}
                            </p>
                        </div>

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

                    <section className="mt-4 grid grid-cols-4 gap-3 rounded-lg border border-slate-300 p-3 text-[11px]">
                        <div className="col-span-2">
                            <p className="text-slate-500">Student Name</p>
                            <p className="mt-1 font-extrabold uppercase text-slate-950">
                                {studentName}
                            </p>
                        </div>

                        <div>
                            <p className="text-slate-500">Overall Position</p>
                            <p className={`mt-1 font-extrabold ${reportTheme.text}`}>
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

                    <section className="mt-5 shrink-0">
                        <h3 className={`mb-2 text-center text-sm font-extrabold uppercase tracking-wider ${reportTheme.text}`}>
                            Academic Performance
                        </h3>

                        <table className="w-full table-fixed border-collapse text-[10px]">
                            <thead>
                                <tr className={`${reportTheme.darkBackground} text-white`}>
                                    <th className={`w-[30%] border px-2 py-2 text-left ${reportTheme.darkBorder}`}>
                                        Subject
                                    </th>

                                    <th className={`w-[9%] border px-1 py-2 text-center ${reportTheme.mediumBorder}`}>
                                        Marks
                                    </th>

                                    <th className={`w-[9%] border px-1 py-2 text-center ${reportTheme.mediumBorder}`}>
                                        Position
                                    </th>

                                    <th className={`w-[26%] border px-1 py-2 text-center ${reportTheme.mediumBorder}`}>
                                        New Remark
                                    </th>

                                    <th className={`w-[26%] border px-1 py-2 text-center ${reportTheme.mediumBorder}`}>
                                        Remarks
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {results.map((item) => (
                                    <tr key={item.name}>
                                        <td className="break-words border border-slate-300 px-2 py-[7px] font-semibold text-slate-800">
                                            {item.name}
                                        </td>

                                        <td className="border border-slate-300 px-1 py-[7px] text-center font-bold text-slate-900">
                                            {item.mark ?? "—"}
                                        </td>

                                        <td className="border border-slate-300 px-1 py-[7px] text-center text-slate-700">
                                            {item.position !== null
                                                ? ordinal(item.position)
                                                : "-"}
                                        </td>

                                        <td className={`break-words border border-slate-300 px-1 py-[7px] text-center font-bold ${reportTheme.text}`}>
                                            {item.newRemark}
                                        </td>

                                        <td className="break-words border border-slate-300 px-1 py-[7px] text-center font-semibold text-slate-700">
                                            {item.remark}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>

                    <section className="mt-4 grid grid-cols-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-center">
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
                                {average.toFixed(1)}
                                {includeClassText ? "" : "%"}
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

                    <section className={`mt-3 flex items-center justify-between rounded-lg border-2 p-3 text-[11px] ${reportTheme.darkBorder}`}>
                        <div>
                            <p className={`font-bold uppercase ${reportTheme.text}`}>
                                Project Qualification
                            </p>
                            <p className="mt-1 text-slate-500">
                                Required pass mark: {passMark}
                            </p>
                        </div>

                        <span
                            className={`rounded px-4 py-2 font-extrabold uppercase tracking-wider text-white ${
                                qualified ? reportTheme.darkBackground : "bg-red-600"
                            }`}
                        >
                            {qualified ? "QUALIFIED" : "NOT QUALIFIED"}
                        </span>
                    </section>

                    <section className="mt-4 grid grid-cols-2 gap-4">
                        <div className="rounded-lg border border-slate-300 p-3">
                            <h3 className={`mb-2 inline-block rounded px-3 py-1 text-[10px] font-bold uppercase text-white ${reportTheme.darkBackground}`}>
                                Grading Key
                            </h3>

                            <div className="grid grid-cols-2 gap-x-5 gap-y-1 text-[10px]">
                                {GRADE_SCALE.map((item) => (
                                    <div
                                        key={item.grade}
                                        className="flex justify-between gap-2 border-b border-slate-100 py-1"
                                    >
                                        <span>
                                            {item.min}–{item.max}
                                        </span>
                                        <span className="font-semibold">
                                            {item.grade} - {item.description}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="rounded-lg border border-slate-300 p-3">
                            <h3 className={`mb-2 inline-block rounded px-3 py-1 text-[10px] font-bold uppercase text-white ${reportTheme.darkBackground}`}>
                                Other Areas of Assessment
                            </h3>

                            <div className="space-y-2 text-[10px]">
                                <div className="grid grid-cols-[125px_10px_1fr]">
                                    <span className="font-semibold uppercase">
                                        Attendance
                                    </span>
                                    <span>:</span>
                                    <span>
                                        {attendance ?? "Not recorded"}
                                        {attendance !== null &&
                                        attendance !== undefined &&
                                        !String(attendance).includes("%")
                                            ? "%"
                                            : ""}
                                    </span>
                                </div>

                                <div className="grid grid-cols-[125px_10px_1fr]">
                                    <span className="font-semibold uppercase">
                                        Attitude / Behaviour
                                    </span>
                                    <span>:</span>
                                    <span className="uppercase">
                                        {attitude ?? "Not recorded"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-[125px_10px_1fr]">
                                    <span className="font-semibold uppercase">
                                        Interest
                                    </span>
                                    <span>:</span>
                                    <span className="uppercase">
                                        {Array.isArray(interest)
                                            ? interest.join(", ")
                                            : interest ?? "Not recorded"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-[125px_10px_1fr]">
                                    <span className="font-semibold uppercase">
                                        Vacation Date
                                    </span>
                                    <span>:</span>
                                    <span>{formatDate(vacationDate)}</span>
                                </div>
                            </div>
                        </div>
                    </section>

                    {profileFields.length > 0 && (
                        <section className="mt-4 rounded-lg border border-slate-300 p-3">
                            <h3 className={`mb-2 text-[10px] font-extrabold uppercase ${reportTheme.text}`}>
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
                        <section className="mt-4 grid grid-cols-2 gap-3 text-[10px]">
                            <div className="rounded-lg border border-slate-300 p-3">
                                <p className={`mb-1 font-bold uppercase ${reportTheme.text}`}>
                                    Class Teacher&apos;s Remark
                                </p>
                                <p className="min-h-[28px]">
                                    {teacherRemark || " "}
                                </p>
                            </div>

                            <div className="rounded-lg border border-slate-300 p-3">
                                <p className={`mb-1 font-bold uppercase ${reportTheme.text}`}>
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

                    <footer className={`shrink-0 border-t pt-2 text-center text-[8px] font-semibold uppercase tracking-wider text-slate-400 ${reportTheme.softBorder}`}>
                        Generated by Easeway School Management
                    </footer>
                </div>
            </article>
        </main>
    );
}
