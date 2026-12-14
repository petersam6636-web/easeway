
"use client";
import useApp from "@/lib/useApp";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
    GraduationCap,
    Search,
    UserRound,
    School,
    BookOpen,
    ArrowRight,
    ShieldCheck,
    AlertCircle,
    X,
} from "lucide-react";
import { supabase } from "@/lib/supabase-client";
import ProjectLoading from "@/component/Loading";
import {
    getCustomStudentSubjectRecords,
    getCustomStudentSubjects,
    getProjectSubjectDefinitions,
} from "@/lib/projectSubjects";

type DataRecord = Record<string, any>;

type FindPageProps = {
    projectId: string;
};

function normalizeName(value: unknown) {
    return String(value ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .toLowerCase();
}

function getMethod(project: DataRecord) {
    const method = String(
        project.method ?? project.project_method ?? "JHS"
    ).trim().toUpperCase();

    if (method === "CUSTOM") return "CUSTOM";
    return method.includes("PRIMARY") ? "PRIMARY" : "JHS";
}

export default function FindPage({ projectId }: FindPageProps) {
    const router = useRouter();
const {searching, setSearching} = useApp()

    const [project, setProject] = useState<DataRecord | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");

    const [studentName, setStudentName] = useState("");
    const [error, setError] = useState("");
    useEffect(() => {
        let cancelled = false;

        async function loadProject() {
            try {
                setLoading(true);
                setLoadError("");

                if (!projectId) {
                    throw new Error("This project link is invalid.");
                }

                // Use the selected project ID.
                const db = supabase as any;

                const {
                    data: projectData,
                    error: projectError,
                } = await db
                    .from("projects")
                    .select("*")
                    .eq("id", projectId)
                    .maybeSingle();

                if (projectError) throw projectError;

                if (!projectData) {
                    throw new Error(
                        "This shared project could not be found. Please check your QR code or contact your school."
                    );
                }

                const method = getMethod(projectData);

                // Fetch school information.
                const {
                    data: schoolData,
                    error: schoolError,
                } = await db
                    .from("school_data")
                    .select("*")
                    .eq("project_id", projectId)
                    .limit(1)
                    .maybeSingle();

                if (schoolError) throw schoolError;

                // Select only the tables belonging to this method.
                const studentTable =
                    method === "PRIMARY"
                        ? "primary_students"
                        : "jhs_students";

                const studentDataTable =
                    method === "PRIMARY"
                        ? "primary_student_data"
                        : "jhs_student_data";

                const subjectTable =
                    method === "PRIMARY"
                        ? "primary_subjects"
                        : "jhs_subjects";
                const classTextTable =
                    method === "PRIMARY"
                        ? "primary_classText"
                        : "jhs_classText";
                let customSubjects: { subject_name: string }[] = [];
                let customStudentData: Awaited<
                    ReturnType<typeof getCustomStudentSubjects>
                > = [];
                let customStudentSubjectRecords: Awaited<
                    ReturnType<typeof getCustomStudentSubjectRecords>
                > = [];

                if (method === "CUSTOM") {
                    const numericProjectId = Number(projectId);

                    if (
                        !Number.isSafeInteger(numericProjectId) ||
                        numericProjectId <= 0
                    ) {
                        throw new Error("The custom project ID is invalid.");
                    }

                    const [
                        projectSubjectData,
                        studentData,
                        studentSubjectData,
                    ] = await Promise.all([
                        getProjectSubjectDefinitions(numericProjectId),
                        getCustomStudentSubjects(numericProjectId),
                        getCustomStudentSubjectRecords(numericProjectId),
                    ]);

                    customStudentData = studentData;
                    customStudentSubjectRecords = studentSubjectData;
                    const subjectNameMap = new Map<string, string>();
                    [
                        ...projectSubjectData.map(
                            (subject) => subject.subject_name
                        ),
                        ...studentData.flatMap((student) =>
                            student.subjects.map(
                                (subject) => subject.subject_name
                            )
                        ),
                    ].forEach((value) => {
                        const name = value.trim();
                        if (name) {
                            subjectNameMap.set(name.toLowerCase(), name);
                        }
                    });
                    customSubjects = Array.from(
                        subjectNameMap.values()
                    ).map((subject_name) => ({ subject_name }));
                }

                // Fetch project students.
                const {
                    data: studentsData,
                    error: studentsError,
                } = await db
                    .from(studentTable)
                    .select("*")
                    .eq("project_id", projectId);

                if (studentsError) throw studentsError;

                const students: DataRecord[] = studentsData ?? [];
                let enrichedStudents: DataRecord[] = [];

                const studentIds = students
                    .map((student) => student.id)
                    .filter(
                        (studentId) =>
                            studentId !== null &&
                            studentId !== undefined
                    );

                if (studentIds.length > 0) {
                    const { data: infoData, error: infoError } = await db
                        .from(studentDataTable)
                        .select("*")
                        .in("student_id", studentIds);

                    if (infoError) throw infoError;

                    let subjectsData: DataRecord[] = [];
                    if (method !== "CUSTOM") {
                        const { data, error: subjectsError } = await db
                            .from(subjectTable)
                            .select("*")
                            .in("student_id", studentIds);

                        if (subjectsError) throw subjectsError;
                        subjectsData = data ?? [];
                    }

                    let classTextData: DataRecord[] = [];

                    if (
                        method !== "CUSTOM" &&
                        projectData.class_text === true
                    ) {
                        const {
                            data,
                            error: classTextError,
                        } = await db
                            .from(classTextTable)
                            .select("*")
                            .in("student_id", studentIds);

                        if (classTextError) throw classTextError;

                        classTextData = data ?? [];
                    }

                    enrichedStudents = students.map((student) => {
                        const studentInfo =
                            (infoData ?? []).find(
                                (item: DataRecord) =>
                                    String(item.student_id) ===
                                    String(student.id)
                            ) ?? {};

                        const studentSubjects =
                            method === "CUSTOM"
                                ? customStudentSubjectRecords.filter(
                                      (item) =>
                                          String(item.student_id) ===
                                          String(student.id)
                                  )
                                : subjectsData.filter(
                                      (item) =>
                                          String(item.student_id) ===
                                          String(student.id)
                                  );
                        const studentClassText = classTextData.filter(
                            (item: DataRecord) =>
                                String(item.student_id) ===
                                String(student.id)
                        );

                        if (method === "CUSTOM") {
                            const customStudent = customStudentData.find(
                                (item) =>
                                    String(item.student_id) ===
                                    String(student.id)
                            );
                            const studentCustomSubjects = (
                                customStudent?.subjects ?? []
                            ).map((subject) => {
                                const record =
                                    customStudentSubjectRecords.find(
                                        (item) =>
                                            String(item.student_id) ===
                                                String(student.id) &&
                                            item.subject_name
                                                .trim()
                                                .toLowerCase() ===
                                                subject.subject_name
                                                    .trim()
                                                    .toLowerCase()
                                    );

                                return {
                                    ...subject,
                                    class_text:
                                        record?.class_text ??
                                        customStudent?.class_text ??
                                        "0",
                                };
                            });

                            return {
                                ...student,
                                jhs_student_data: studentInfo,
                                custom_subjects: studentCustomSubjects,
                            };
                        }

                        return method === "PRIMARY"
                            ? {
                                ...student,
                                primary_student_data: studentInfo,
                                primary_subjects: studentSubjects,
                                primary_classText: studentClassText,
                            }
                            : {
                                ...student,
                                jhs_student_data: studentInfo,
                                jhs_subjects: studentSubjects,
                                jhs_classText: studentClassText,
                            };
                    });
                }

                const completeProject = {
                    ...projectData,
                    method,
                    custom_subjects: customSubjects,
                    school_data: schoolData ?? {},
                    students: enrichedStudents,
                };

                if (!cancelled) {
                    setProject(completeProject);
                }
            } catch (err) {
                console.error("SHARED PROJECT ERROR:", err);

                if (!cancelled) {
                    setLoadError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load this project."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        loadProject();

        return () => {
            cancelled = true;
        };
    }, [projectId]);

    function findStudent() {
        if (searching || !project) return;

        const searchName = normalizeName(studentName);

        if (!searchName) {
            setError("Please enter your full name before searching.");
            return;
        }

        setSearching(true);
        setError("");

        const students: DataRecord[] = Array.isArray(project.students)
            ? project.students
            : [];

        const matchedStudent = students.find((student) => {
            const name =
                student.full_name ??
                student.name ??
                student.student_name ??
                "";

            return normalizeName(name) === searchName;
        });

        if (!matchedStudent) {
            setSearching(false);
            setError(
                "We couldn't find a student with that name in this project. Please check the spelling and try again."
            );
            return;
        }

        const studentId = String(matchedStudent.id ?? "");

        if (!studentId) {
            setSearching(false);
            setError(
                "The matching student record is incomplete. Please contact your school."
            );
            return;
        }

        try {
            const storageKey = `easeway-share-${projectId}`;

            sessionStorage.setItem(
                storageKey,
                JSON.stringify({
                    project,
                    studentId,
                    savedAt: Date.now(),
                })
            );

            router.push(
                `/home/share/${encodeURIComponent(projectId)}/${encodeURIComponent(studentId)}`
            );
        } catch (storageError) {
            console.error("SHARE STORAGE ERROR:", storageError);
            setSearching(false);
            setError(
                "Unable to prepare your report card. Please try again."
            );
        }
    }

    if (loading) {
        return <ProjectLoading />;
    }

    if (loadError || !project) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-slate-50 px-2 py-10 sm:px-3 md:px-5">
                <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                        <AlertCircle size={30} />
                    </div>

                    <h1 className="mt-5 text-xl font-bold text-slate-900">
                        Project Not Available
                    </h1>

                    <p className="mt-2 text-sm leading-6 text-slate-500">
                        {loadError || "We couldn't find this project."}
                    </p>

                    <p className="mt-5 text-xs text-slate-400">
                        Please contact your school if you believe this link is correct.
                    </p>
                </div>
            </main>
        );
    }

    const method = getMethod(project);
    const school = project.school_data ?? {};

    const schoolName =
        school.school_name ??
        project.header ??
        project.name ??
        "School Report Portal";

    const logo = school.logo_image ?? "";
    const theme =
        method === "CUSTOM"
            ? {
                  text: "text-amber-800",
                  soft: "bg-yellow-50 border-yellow-100",
                  logo: "border-yellow-100",
                  gradient:
                      "bg-gradient-to-br from-amber-700 via-yellow-700 to-yellow-900",
                  heading: "text-yellow-100",
                  button: "bg-amber-700 hover:bg-amber-800",
                  focus:
                      "focus:border-amber-600 focus:ring-yellow-100",
                  level:
                      "border-yellow-100 bg-yellow-50/70 text-amber-800",
              }
            : method === "PRIMARY"
              ? {
                    text: "text-green-700",
                    soft: "bg-green-50 border-green-100",
                    logo: "border-green-100",
                    gradient:
                        "bg-gradient-to-br from-green-800 via-green-700 to-emerald-600",
                    heading: "text-green-100",
                    button: "bg-green-700 hover:bg-green-800",
                    focus:
                        "focus:border-green-600 focus:ring-green-100",
                    level:
                        "border-green-100 bg-green-50/70 text-green-800",
                }
              : {
                    text: "text-blue-700",
                    soft: "bg-blue-50 border-blue-100",
                    logo: "border-blue-100",
                    gradient:
                        "bg-gradient-to-br from-blue-950 via-blue-900 to-blue-700",
                    heading: "text-blue-200",
                    button: "bg-blue-950 hover:bg-blue-800",
                    focus:
                        "focus:border-blue-600 focus:ring-blue-100",
                    level:
                        "border-blue-100 bg-blue-50/70 text-blue-800",
                };
    const passMark = project.passMark ?? project.pass_mark ?? 0;

    return (
        <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-2 py-2 sm:px-3 md:px-3">
            <div className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 " />
            <div className="pointer-events-none absolute -bottom-40 -right-20 h-96 w-96 rounded-full " />

            <div className="relative z-10 w-full max-w-lg">
                <div className="mb-7 text-center">
                    <div className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border bg-white shadow-sm ${theme.logo}`}>
                        {logo ? (
                            <img
                                src={logo}
                                alt={`${schoolName} logo`}
                                className="h-full w-full object-contain p-2"
                            />
                        ) : (
                            <GraduationCap
                                size={34}
                                className={theme.text}
                            />
                        )}
                    </div>

                    <p className={`text-xs font-bold uppercase tracking-[0.2em] ${theme.text}`}>
                        Easeway Student Portal
                    </p>

                    <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                        {schoolName}
                    </h1>

                    <p className="mt-2 text-sm text-slate-500">
                        Access your academic report card.
                    </p>
                </div>

<section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,0.12)]">
              <div className={`${theme.gradient} px-6 py-7 text-white sm:px-8`}>
                        <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
                                <BookOpen size={23} />
                            </div>

                            <div>
                                <p className={`text-xs font-semibold uppercase tracking-wider ${theme.heading}`}>
                                    Student report access
                                </p>
                                <h2 className="mt-0.5 text-xl font-bold">
                                    Find Your Report
                                </h2>
                            </div>
                        </div>

                        <p className="mt-4 max-w-sm text-sm leading-6 text-white/85">
                            Enter your full name exactly as registered by your school.
                        </p>
                    </div>

                    <div className="px-6 py-7 sm:px-8">
                        <div className={`mb-4 flex items-center gap-3 rounded-xl border p-3 ${theme.level}`}>
                            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white ${theme.text}`}>
                                <School size={20} />
                            </div>

                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                                    Academic level
                                </p>
                                <p className="mt-0.5 text-sm font-bold text-slate-800">
                                    {method === "CUSTOM"
                                        ? "Custom Project"
                                        : method === "PRIMARY"
                                          ? "Primary School"
                                          : "Junior High School"}
                                </p>
                            </div>

                            <ShieldCheck
                                size={19}
                                className={`ml-auto ${theme.text}`}
                            />
                        </div>

                        <label
                            htmlFor="student-name"
                            className="mb-2 block text-sm font-bold text-slate-800"
                        >
                            Student's Full Name
                        </label>

                        <div className="relative">
                            <UserRound
                                size={19}
                                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                            />

                            <input
                                id="student-name"
                                type="text"
                                autoComplete="name"
                                value={studentName}
                                onChange={(event) => {
                                    setStudentName(event.target.value);
                                    setError("");
                                }}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") findStudent();
                                }}
                                placeholder="Enter your full name"
                                disabled={searching}
                                className={`h-14 w-full rounded-xl border border-slate-200 bg-slate-50 pl-12 pr-4 text-sm font-medium text-slate-900 outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-4 disabled:opacity-60 ${theme.focus}`}
                            />
                        </div>

                        <button
                            type="button"
                            onClick={findStudent}
                            disabled={searching}
                            className={`mt-4 flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-lg transition disabled:cursor-not-allowed disabled:opacity-70 ${theme.button}`}
                        >
                            {searching ? (
                                <>
                                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                    Finding your report...
                                </>
                            ) : (
                                <>
                                    <Search size={19} />
                                    Find My Report
                                    <ArrowRight size={18} className="ml-auto" />
                                </>
                            )}
                        </button>

                        <div className="mt-4 grid grid-cols-2 gap-2">
                            <div className={`rounded-xl border p-3 ${theme.soft}`}>
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                                    Class
                                </p>
                                <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                                    {project.description || "Not specified"}
                                </p>
                            </div>
                            <div className={`rounded-xl border p-3 ${theme.soft}`}>
                                <p className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                                    Pass mark
                                </p>
                                <p className={`mt-1 text-xl font-extrabold tabular-nums ${theme.text}`}>
                                    {passMark}
                                </p>
                            </div>
                        </div>

                        <div className="mt-5 flex items-start gap-2 text-[11px] leading-5 text-slate-400">
                            <ShieldCheck size={15} className="mt-0.5 shrink-0" />
                            <p>
                                Your report is matched against the student records for this shared project.
                            </p>
                        </div>
                    </div>
                </section>

                <p className="mt-6 text-center text-xs text-slate-400">
                    Powered by{" "}
                    <span className="font-bold text-blue-900">
                        Easeway School Management
                    </span>
                </p>
            </div>

            {error && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="student-error-title"
                        className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl"
                    >
                        <div className="flex items-center justify-between border-b border-red-100 bg-red-50 px-5 py-4">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                                    <AlertCircle size={22} />
                                </div>

                                <h2
                                    id="student-error-title"
                                    className="font-bold text-red-800"
                                >
                                    Student Not Found
                                </h2>
                            </div>

                            <button
                                type="button"
                                onClick={() => setError("")}
                                aria-label="Close"
                                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-red-100"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="px-5 py-5">
                            <p className="text-sm leading-6 text-slate-600">
                                {error}
                            </p>

                            <button
                                type="button"
                                onClick={() => setError("")}
                                className="mt-5 w-full cursor-pointer rounded-xl bg-blue-950 px-4 py-3 text-sm font-bold text-white transition hover:bg-blue-800"
                            >
                                Try Again
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}