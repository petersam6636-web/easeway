
"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase-client"
import useApp from "@/lib/useApp"
import { getSupabaseErrorMessage } from "@/lib/supabaseErrors"
import { normalizeSubjectColumn } from "@/lib/subjectNames"

import {
    UserRound,
    BookOpen,
    Plus,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Award,
    Users,
    ArrowLeft,
    X,
    ArrowRight
} from "lucide-react"

type Feedback = {
    type: "success" | "error"
    message: string
} | null

type SubjectStudentRecord = {
    student_id: string
    [key: string]: unknown
}

type ScoreStage = "class_text" | "examination"

const FALLBACK_SUBJECTS_BY_METHOD: Record<string, string[]> = {
    jhs: [
        "English",
        "Mathematics",
        "Science",
        "Computing",
        "social_studies",
        "Creative_arts",
        "Career_technology",
        "RME",
        "Fante/twi",
    ],
    primary: [
        "English",
        "Mathematics",
        "Science",
        "Computing",
        "Creative_arts",
        "RME",
        "HIstory",
        "Fante/twi",
    ],
}

function getFinalReportUrl(projectId: string | number) {
    return `/home/project/final?projectId=${encodeURIComponent(String(projectId))}`
}

function evaluateMarksExpression(value: string): number | null {
    const expression = value.trim().replace(/÷/g, "/").replace(/×/g, "*")

    if (!expression || !/^[\d\s.+*/()-]+$/.test(expression)) {
        return null
    }

    try {
        const result: unknown = eval(expression)
        return typeof result === "number" && Number.isFinite(result)
            ? result
            : null
    } catch (error) {
        if (error instanceof SyntaxError) {
            return null
        }

        throw error
    }
}

function isEnteredMark(value: unknown) {
    return (
        value !== null &&
        value !== undefined &&
        String(value).trim() !== "" &&
        Number.isFinite(Number(value))
    )
}

function hasAnyEnteredScore(
    records: SubjectStudentRecord[],
    subjects: string[]
) {
    return records.some((record) =>
        subjects.some((subject) =>
            isEnteredMark(record[normalizeSubjectColumn(subject)])
        )
    )
}

function getErrorMessage(error: unknown) {
    return getSupabaseErrorMessage(error, "An unknown error occurred.")
}

export default function SubjectScores() {
    const router = useRouter()

    const {
        allStudents,
        setAllStudents,
        projectMethod,
        setProjectMethod,
        subjectSteps,
        setSubjectSteps,
        projectId
    } = useApp()

    // Identify database metadata columns.
    const isMetadataSubject = useCallback((subject: unknown) => {
        const normalized = String(subject ?? "")
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, "_")

        return (
            normalized === "created_at" ||
            normalized === "create_at"
        )
    }, [])

    // Remove metadata columns. Only actual subjects remain.
    const validSubjectSteps = useMemo(() => {
        const configuredSubjects = subjectSteps.filter(
            (subject) => !isMetadataSubject(subject)
        )

        if (configuredSubjects.length > 0) return configuredSubjects

        const method = String(projectMethod).trim().toLowerCase()
        return FALLBACK_SUBJECTS_BY_METHOD[method] ?? []
    }, [subjectSteps, isMetadataSubject, projectMethod])

    const [positionCounter, setPositionCounter] = useState(0)
    const [entryMethod, setEntryMethod] = useState("automatic")
    const [includeClassText, setIncludeClassText] = useState(false)
    const [scoreStage, setScoreStage] = useState<ScoreStage>("examination")
    const [isSwitchingToExamination, setIsSwitchingToExamination] = useState(false)
    const [isSwitchingToClass, setIsSwitchingToClass] = useState(false)
    const [manualSubject, setManualSubject] = useState<string | null>(null)
    const [completedManualSubjects, setCompletedManualSubjects] = useState<string[]>([])
    const [savedSubjectRecords, setSavedSubjectRecords] = useState<SubjectStudentRecord[]>([])
    const [showScoreStageChoice, setShowScoreStageChoice] = useState(false)

    const isManualEntry = entryMethod.trim().toLowerCase() === "manual"

    const currentSubject = String(
        isManualEntry
            ? manualSubject ?? ""
            : validSubjectSteps[positionCounter] ?? ""
    ).trim()

    const manualSubjectsToEnter = useMemo(() => {
        return validSubjectSteps.filter(
            (subject) =>
                !completedManualSubjects.some(
                    (completedSubject) =>
                        normalizeSubjectColumn(completedSubject) ===
                        normalizeSubjectColumn(subject)
                )
        )
    }, [validSubjectSteps, completedManualSubjects])

    const [originalStudents] = useState(() => [...allStudents])
    const [totalStudents] = useState(() => allStudents.length)

    const [studentName, setStudentName] = useState("")
    const [marks, setMarks] = useState("")

    const [loading, setLoading] = useState(false)
    const [isRestoringProgress, setIsRestoringProgress] = useState(true)
    const [feedback, setFeedback] = useState<Feedback>(null)
    const [showArithmeticHint, setShowArithmeticHint] = useState(false)

    const [showStudents, setShowStudents] = useState(false)
    const [sharedProgressVersion, setSharedProgressVersion] = useState(0)

    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const arithmeticHintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const marksInputRef = useRef<HTMLInputElement>(null)
    const arithmeticHintShownRef = useRef(false)

    // Prevent duplicate transitions and repeated final-page navigation.
    const movingRef = useRef(false)
    const finishedRef = useRef(false)

    const studentsLeft = allStudents.length

    const studentsAdded = Math.max(
        0,
        totalStudents - studentsLeft
    )

    const progressPercentage = totalStudents > 0
        ? (studentsAdded / totalStudents) * 100
        : 0

    // Select the correct subject table.
    const getSubjectTable = useCallback(() => {
        const method = String(projectMethod).trim().toLowerCase()

        if (method === "jhs") {
            return "jhs_subjects" as const
        }

        if (method === "primary") {
            return "primary_subjects" as const
        }

        return null
    }, [projectMethod])

    const getClassTextTable = useCallback(() => {
        const method = String(projectMethod).trim().toLowerCase()

        if (method === "jhs") {
            return "jhs_classText" as const
        }

        if (method === "primary") {
            return "primary_classText" as const
        }

        return null
    }, [projectMethod])

    const areAllStudentsComplete = useCallback((records: SubjectStudentRecord[]) => {
        return (
            originalStudents.length > 0 &&
            validSubjectSteps.every((subject) => {
                const subjectColumn = normalizeSubjectColumn(subject)

                return originalStudents.every((student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return isEnteredMark(record?.[subjectColumn])
                })
            })
        )
    }, [originalStudents, validSubjectSteps])

    const transitionToClass = useCallback(async () => {
        const table = getClassTextTable()
        if (!table || !projectId) {
            throw new Error("The Class Scores table is unavailable.")
        }

        const { data, error } = await supabase
            .from(table)
            .select("*")
        if (error) throw error

        const records = (data ?? []) as unknown as SubjectStudentRecord[]
        if (areAllStudentsComplete(records)) {
            return false
        }

        setIsSwitchingToClass(true)
        await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 3000)
        })
        setIsSwitchingToClass(false)
        setScoreStage("class_text")
        setSavedSubjectRecords(records)
        setManualSubject(null)
        setCompletedManualSubjects([])
        setPositionCounter(0)
        setAllStudents(originalStudents)
        setFeedback({
            type: "success",
            message: "Examination Scores are complete. Continue with Class Scores."
        })
        return true
    }, [
        getClassTextTable,
        originalStudents,
        projectId,
        setAllStudents,
        areAllStudentsComplete,
    ])

    const transitionToExamination = useCallback(async () => {
        const table = getSubjectTable()

        if (!table || !projectId) {
            throw new Error("The project subject table is unavailable.")
        }

        const { data, error } = await supabase
            .from(table)
            .select("*")

        if (error) throw error

        const records = (data ?? []) as unknown as SubjectStudentRecord[]

        if (areAllStudentsComplete(records)) {
            const { error: completeError } = await supabase
                .from("projects")
                .update({ index: validSubjectSteps.length })
                .eq("id", projectId)

            if (completeError) throw completeError

            finishedRef.current = true
            router.replace(getFinalReportUrl(projectId))
            return
        }

        const { error: resetError } = await supabase
            .from("projects")
            .update({ index: 0 })
            .eq("id", projectId)

        if (resetError) throw resetError

        setIsSwitchingToExamination(true)
        await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 3000)
        })
        setIsSwitchingToExamination(false)

        const completedSubjects = validSubjectSteps.filter((subject) => {
            const subjectColumn = normalizeSubjectColumn(subject)

            return (
                originalStudents.length > 0 &&
                originalStudents.every((student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return isEnteredMark(record?.[subjectColumn])
                })
            )
        })

        setScoreStage("examination")
        setPositionCounter(0)
        setManualSubject(null)
        setSavedSubjectRecords(records)
        setCompletedManualSubjects(
            completedSubjects.map((subject) =>
                normalizeSubjectColumn(subject)
            )
        )
        setAllStudents(originalStudents)
        setStudentName("")
        setMarks("")
        setShowStudents(false)
        setFeedback({
            type: "success",
            message: "Class text is complete. Continue with examination marks."
        })
    }, [
        areAllStudentsComplete,
        getSubjectTable,
        originalStudents,
        projectId,
        router,
        setAllStudents,
        validSubjectSteps
    ])

    /*
     * Move to the next subject.
     *
     * Returns true when the project has reached the final page.
     * Returns false when another subject is available or an error occurs.
     */
    const moveToNextSubject = useCallback(async (
        currentPosition: number
    ): Promise<boolean> => {
        if (movingRef.current || finishedRef.current) {
            return finishedRef.current
        }

        movingRef.current = true
        setLoading(true)

        try {
            if (!projectId) {
                throw new Error("Project ID is missing.")
            }

            const table =
                includeClassText && scoreStage === "class_text"
                    ? getClassTextTable()
                    : getSubjectTable()

            if (!table) {
                throw new Error(
                    `Invalid project method: "${String(projectMethod)}". Expected JHS or Primary.`
                )
            }

            const { data, error } = await supabase
                .from(table)
                .select("*")

            if (error) {
                throw error
            }

            const records = (data ?? []) as unknown as SubjectStudentRecord[]
            const currentSubject = String(
                validSubjectSteps[currentPosition] ?? ""
            ).trim().toLowerCase()
            const studentsMissingCurrentSubject = originalStudents.filter(
                (student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return !isEnteredMark(record?.[currentSubject])
                }
            )

            if (studentsMissingCurrentSubject.length > 0) {
                setAllStudents(studentsMissingCurrentSubject)
                setPositionCounter(currentPosition)
                setFeedback({
                    type: "error",
                    message:
                        "Some student marks are still missing for this subject. Enter them before continuing."
                })
                return false
            }

            const nextPosition = currentPosition + 1

            // All real subjects have been completed.
            if (nextPosition >= validSubjectSteps.length) {
                if (includeClassText && scoreStage === "examination") {
                    const switched = await transitionToClass()
                    if (switched) return true
                }

                if (includeClassText && scoreStage === "class_text") {
                    await transitionToExamination()
                    return finishedRef.current
                }

                if (!areAllStudentsComplete(records)) {
                    const firstIncompletePosition =
                        validSubjectSteps.findIndex((subject) =>
                            originalStudents.some((student) => {
                                const record = records.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return !isEnteredMark(
                                    record?.[normalizeSubjectColumn(subject)]
                                )
                            })
                        )

                    if (firstIncompletePosition >= 0) {
                        const firstIncompleteSubject = String(
                            validSubjectSteps[firstIncompletePosition]
                        ).trim().toLowerCase()
                        const remainingStudents = originalStudents.filter(
                            (student) => {
                                const record = records.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return !isEnteredMark(
                                    record?.[firstIncompleteSubject]
                                )
                            }
                        )
                        const { error: progressError } = await supabase
                            .from("projects")
                            .update({ index: firstIncompletePosition })
                            .eq("id", projectId)

                        if (progressError) throw progressError

                        setPositionCounter(firstIncompletePosition)
                        setAllStudents(remainingStudents)
                        setFeedback({
                            type: "error",
                            message:
                                "Some student marks are still missing. Complete every subject before opening reports."
                        })
                        return false
                    }

                    setFeedback({
                        type: "error",
                        message:
                            "Add student records and enter their marks before opening reports."
                    })
                    return false
                }

                const { error } = await supabase
                    .from("projects")
                    .update({
                        index: validSubjectSteps.length
                    })
                    .eq("id", projectId)

                if (error) {
                    throw error
                }

                finishedRef.current = true
                router.replace(getFinalReportUrl(projectId))

                return true
            }

            const nextSubject = String(
                validSubjectSteps[nextPosition] ?? ""
            ).trim()

            // Never move to a metadata column.
            if (
                !nextSubject ||
                isMetadataSubject(nextSubject)
            ) {
                throw new Error(
                    "The next subject is invalid. Please check your subject configuration."
                )
            }

            const nextStudents = originalStudents.filter(
                (student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return !isEnteredMark(record?.[normalizeSubjectColumn(nextSubject)])
                }
            )

            if (
                originalStudents.length > 0 &&
                nextStudents.length === 0
            ) {
                throw new Error(
                    "No matching student records were found in the subject table. Please check the saved student records."
                )
            }

            // Save the next subject position.
            const { error: updateError } = await supabase
                .from("projects")
                .update({
                    index: nextPosition
                })
                .eq("id", projectId)

            if (updateError) {
                throw updateError
            }

            setAllStudents(nextStudents)
            setPositionCounter(nextPosition)

            setStudentName("")
            setMarks("")
            setFeedback(null)
            setShowStudents(false)

            return false

        } catch (error) {
            console.error("ERROR MOVING TO NEXT SUBJECT:", error)

            const actualError = error instanceof Error
                ? error.message
                : "Could not move to the next subject."

            setFeedback({
                type: "error",
                message: actualError
            })

            return false

        } finally {
            movingRef.current = false

            if (!finishedRef.current) {
                setLoading(false)
            }
        }
    }, [
        projectId,
        projectMethod,
        includeClassText,
        scoreStage,
        validSubjectSteps,
        originalStudents,
        getSubjectTable,
        getClassTextTable,
        areAllStudentsComplete,
        isMetadataSubject,
        setAllStudents,
        transitionToExamination,
        router
    ])

    // Restore saved project progress.
    useEffect(() => {
        let cancelled = false
        let redirecting = false

        const restoreProgress = async () => {
            setShowScoreStageChoice(false)
            if (!projectId) {
                setIsRestoringProgress(false)
                return
            }

            const hasConfiguredSubjects = subjectSteps.some(
                (subject) => !isMetadataSubject(subject)
            )

            if (!hasConfiguredSubjects && validSubjectSteps.length > 0) {
                setSubjectSteps(validSubjectSteps)
                redirecting = true
                return
            }

            // No actual subjects exist.
            if (validSubjectSteps.length === 0) {
                try {
                    const { data: project, error } = await supabase
                        .from("projects")
                        .select("id, method")
                        .eq("id", projectId)
                        .maybeSingle()

                    if (error) throw error
                    if (!project) {
                        throw new Error("The selected project could not be found.")
                    }

                    const method = String(
                        project.method ?? projectMethod ?? ""
                    )
                        .trim()
                        .toLowerCase()
                    const methodKey = method.includes("primary")
                        ? "primary"
                        : method.includes("jhs") ||
                            method.includes("junior")
                          ? "jhs"
                          : null

                    if (!methodKey) {
                        throw new Error(
                            `Invalid project method: "${method || "not set"}".`
                        )
                    }

                    const { data: savedSubjects, error: subjectError } =
                        await supabase
                            .from("project_subjects")
                            .select("subject_name")
                            .eq("project_id", projectId)
                            .order("id", { ascending: true })

                    if (subjectError) throw subjectError

                    const configuredSubjects = (savedSubjects ?? [])
                        .map((item) =>
                            String(item.subject_name ?? "").trim()
                        )
                        .filter(Boolean)

                    const fallbackSubjects =
                        configuredSubjects.length > 0
                            ? configuredSubjects
                            : FALLBACK_SUBJECTS_BY_METHOD[methodKey]

                    if (!fallbackSubjects?.length) {
                        throw new Error(
                            "No subjects are configured for this project."
                        )
                    }

                    setProjectMethod(methodKey === "primary" ? "Primary" : "JHS")
                    setSubjectSteps(fallbackSubjects)
                    redirecting = true
                } catch (error) {
                    console.error("RESTORE SUBJECT CONFIGURATION ERROR:", error)
                    setFeedback({
                        type: "error",
                        message:
                            error instanceof Error
                                ? error.message
                                : "Could not restore the project subjects.",
                    })
                }

                return
            }

            const table = getSubjectTable()

            if (!table) {
                setFeedback({
                    type: "error",
                    message: `Invalid project method: "${String(projectMethod)}". Expected JHS or Primary.`
                })

                setIsRestoringProgress(false)
                return
            }

            try {
                // Fetch the saved project index.
                const { data: project, error: projectError } = await supabase
                    .from("projects")
                    .select("index, entryMethod, class_text")
                    .eq("id", projectId)
                    .maybeSingle()

                if (projectError) {
                    throw projectError
                }

                const savedEntryMethod = String(
                    project?.entryMethod ?? "automatic"
                ).trim().toLowerCase()

                setEntryMethod(savedEntryMethod)
                const hasClassText = project?.class_text === true
                setIncludeClassText(hasClassText)

                let activeStage: ScoreStage = "examination"
                let activeTable: string = table
                let needsScoreStageChoice = false

                if (hasClassText) {
                    const classTextTable = getClassTextTable()

                    if (!classTextTable) {
                        throw new Error(
                            `Invalid project method: "${String(projectMethod)}". Expected JHS or Primary.`
                        )
                    }

                    const { data: classTextData, error: classTextError } =
                        await supabase
                            .from(classTextTable)
                            .select("*")

                    if (classTextError) throw classTextError

                    const classTextRecords =
                        (classTextData ?? []) as unknown as SubjectStudentRecord[]

                    const classTextComplete = areAllStudentsComplete(classTextRecords)
                    if (!classTextComplete) {
                        activeStage = "class_text"
                        activeTable = classTextTable
                    }

                    const { data: examData, error: examError } =
                        await supabase.from(table).select("*")
                    if (examError) throw examError

                    const examRecords =
                        (examData ?? []) as unknown as SubjectStudentRecord[]
                    const examComplete = areAllStudentsComplete(examRecords)
                    const bothIncomplete =
                        !classTextComplete && !examComplete

                    if (bothIncomplete) {
                        const classTextHasProgress = hasAnyEnteredScore(
                            classTextRecords,
                            validSubjectSteps
                        )
                        const examHasProgress = hasAnyEnteredScore(
                            examRecords,
                            validSubjectSteps
                        )

                        if (classTextHasProgress && !examHasProgress) {
                            activeStage = "class_text"
                            activeTable = classTextTable
                        } else if (examHasProgress && !classTextHasProgress) {
                            activeStage = "examination"
                            activeTable = table
                        } else {
                            needsScoreStageChoice = true
                        }
                    } else if (!classTextComplete) {
                        activeStage = "class_text"
                        activeTable = classTextTable
                    } else if (!examComplete) {
                        activeStage = "examination"
                        activeTable = table
                    }
                }

                setScoreStage(activeStage)
                setShowScoreStageChoice(needsScoreStageChoice)

                const { data: activeData, error: activeError } =
                    await supabase
                        .from(activeTable)
                        .select("*")

                if (activeError) throw activeError

                const activeRecords =
                    (activeData ?? []) as unknown as SubjectStudentRecord[]

                if (savedEntryMethod === "manual") {
                    if (cancelled) return

                    setSavedSubjectRecords(activeRecords)

                    const completedSubjects = validSubjectSteps.filter(
                        (subject) => {
                            if (originalStudents.length === 0) return false

                            const subjectColumn = normalizeSubjectColumn(subject)

                            return originalStudents.every((student) => {
                                const record = activeRecords.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return isEnteredMark(record?.[subjectColumn])
                            })
                        }
                    )

                    setCompletedManualSubjects(
                        completedSubjects.map((subject) =>
                            normalizeSubjectColumn(subject)
                        )
                    )
                    setManualSubject(null)
                    setPositionCounter(0)
                    setAllStudents(originalStudents)

                    if (
                        originalStudents.length > 0 &&
                        completedSubjects.length === validSubjectSteps.length
                    ) {
                        if (hasClassText && activeStage === "examination") {
                            const switched = await transitionToClass()
                            if (switched) {
                                redirecting = false
                                return
                            }
                        }

                        if (hasClassText && (activeStage === "class_text" || activeStage === "examination")) {
                            await transitionToExamination()
                            redirecting = finishedRef.current
                            return
                        }

                        const { error: completeError } = await supabase
                            .from("projects")
                            .update({ index: validSubjectSteps.length })
                            .eq("id", projectId)

                        if (completeError) {
                            throw completeError
                        }

                        finishedRef.current = true
                        redirecting = true
                        router.replace(getFinalReportUrl(projectId))
                    }

                    return
                }

                if (hasClassText) {
                    if (cancelled) return

                    const nextPosition = validSubjectSteps.findIndex(
                        (subject) => {
                            const subjectColumn = String(subject)
                                .trim()
                                .toLowerCase()

                            return originalStudents.some((student) => {
                                const record = activeRecords.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return !isEnteredMark(record?.[subjectColumn])
                            })
                        }
                    )

                    if (nextPosition < 0) {
                        if (activeStage === "class_text") {
                            await transitionToExamination()
                            redirecting = finishedRef.current
                            return
                        }

                        const { error: completeError } = await supabase
                            .from("projects")
                            .update({ index: validSubjectSteps.length })
                            .eq("id", projectId)

                        if (completeError) throw completeError

                        finishedRef.current = true
                        redirecting = true
                        router.replace(getFinalReportUrl(projectId))
                        return
                    }

                    const nextSubjectColumn = String(
                        validSubjectSteps[nextPosition]
                    ).trim().toLowerCase()
                    const remainingStudents = originalStudents.filter(
                        (student) => {
                            const record = activeRecords.find(
                                (item) =>
                                    String(item.student_id) ===
                                    String(student.id)
                            )

                            return !isEnteredMark(record?.[nextSubjectColumn])
                        }
                    )

                    if (Number(project?.index ?? 0) !== nextPosition) {
                        const { error: updateError } = await supabase
                            .from("projects")
                            .update({ index: nextPosition })
                            .eq("id", projectId)

                        if (updateError) throw updateError
                    }

                    setPositionCounter(nextPosition)
                    setAllStudents(remainingStudents)
                    setManualSubject(null)
                    setFeedback(null)
                    return
                }

                if (cancelled) return

                const nextPosition = validSubjectSteps.findIndex((subject) => {
                    const subjectColumn = normalizeSubjectColumn(subject)

                    return originalStudents.some((student) => {
                        const record = activeRecords.find(
                            (item) =>
                                String(item.student_id) === String(student.id)
                        )

                        return !isEnteredMark(record?.[subjectColumn])
                    })
                })

                if (nextPosition < 0 && originalStudents.length > 0) {
                    finishedRef.current = true
                    redirecting = true
                    router.replace(getFinalReportUrl(projectId))
                    return
                }

                const nextSubject = String(
                    validSubjectSteps[Math.max(nextPosition, 0)] ?? ""
                ).trim()
                const nextSubjectColumn = normalizeSubjectColumn(nextSubject)
                const remainingStudents = originalStudents.filter((student) => {
                    const record = activeRecords.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return !isEnteredMark(record?.[nextSubjectColumn])
                })
                const savedIndex = Number(project?.index ?? 0)
                const restoredPosition = Math.max(nextPosition, 0)

                if (savedIndex !== restoredPosition) {
                    const { error: progressError } = await supabase
                        .from("projects")
                        .update({ index: restoredPosition })
                        .eq("id", projectId)

                    if (progressError) throw progressError
                }

                setPositionCounter(restoredPosition)
                setAllStudents(remainingStudents)

            } catch (error) {
                console.error("RESTORE PROJECT PROGRESS ERROR:", error)

                const actualError = error instanceof Error
                    ? error.message
                    : "Could not restore your previous progress."

                if (!cancelled) {
                    setFeedback({
                        type: "error",
                        message: actualError
                    })
                }

            } finally {
                if (!cancelled && !redirecting) {
                    setIsRestoringProgress(false)
                }
            }
        }

        void restoreProgress()

        return () => {
            cancelled = true
        }
    }, [
        projectId,
        projectMethod,
        setProjectMethod,
        subjectSteps,
        validSubjectSteps,
        originalStudents,
        setAllStudents,
        setSubjectSteps,
        router,
        getSubjectTable,
        getClassTextTable,
        areAllStudentsComplete,
        isMetadataSubject,
        moveToNextSubject,
        transitionToExamination,
        sharedProgressVersion
    ])

    useEffect(() => {
        if (!projectId) return

        let refreshTimeout: ReturnType<typeof setTimeout> | null = null
        const refreshSharedProgress = () => {
            if (refreshTimeout) clearTimeout(refreshTimeout)
            refreshTimeout = setTimeout(() => {
                setSharedProgressVersion((previous) => previous + 1)
            }, 120)
        }

        const channel = supabase
            .channel(`easeway-score-progress-${projectId}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "projects",
                    filter: `id=eq.${projectId}`
                },
                refreshSharedProgress
            )

        const projectScopedTables = [
            "jhs_students",
            "primary_students",
            "jhs_subjects",
            "primary_subjects",
            "jhs_classText",
            "primary_classText"
        ]

        for (const table of projectScopedTables) {
            channel.on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table,
                    filter: `project_id=eq.${projectId}`
                },
                refreshSharedProgress
            )
        }

        channel.subscribe()

        return () => {
            if (refreshTimeout) clearTimeout(refreshTimeout)
            void supabase.removeChannel(channel)
        }
    }, [projectId])

    const handleScoreStageChoice = async (stage: ScoreStage) => {
        const table =
            stage === "class_text" ? getClassTextTable() : getSubjectTable()

        if (!table) {
            setFeedback({
                type: "error",
                message: "The selected score table is unavailable."
            })
            return
        }

        try {
            if (stage === "class_text") {
                setIsSwitchingToClass(true)
            } else {
                setIsSwitchingToExamination(true)
            }

            await Promise.resolve()

            setIsSwitchingToClass(false)
            setIsSwitchingToExamination(false)

            const { data, error } = await supabase
                .from(table)
                .select("*")
            if (error) throw error

            const records = (data ?? []) as unknown as SubjectStudentRecord[]
            setSavedSubjectRecords(records)
            setScoreStage(stage)
            setShowScoreStageChoice(false)
            setManualSubject(null)
            setPositionCounter(0)

            const completedSubjects = validSubjectSteps.filter((subject) => {
                const subjectColumn = normalizeSubjectColumn(subject)
                return (
                    originalStudents.length > 0 &&
                    originalStudents.every((student) => {
                        const record = records.find(
                            (item) => String(item.student_id) === String(student.id)
                        )
                        return isEnteredMark(record?.[subjectColumn])
                    })
                )
            })
            setCompletedManualSubjects(
                completedSubjects.map((subject) =>
                    normalizeSubjectColumn(subject)
                )
            )
            setAllStudents(originalStudents)
            setStudentName("")
            setMarks("")
            setFeedback({
                type: "success",
                message:
                    stage === "class_text"
                        ? "Choose a subject to enter Class Scores."
                        : "Choose a subject to enter examination marks."
            })
        } catch (error) {
            setIsSwitchingToClass(false)
            setIsSwitchingToExamination(false)
            setFeedback({
                type: "error",
                message: getErrorMessage(error)
            })
        }
    }

    const handleManualSubjectSelect = (subject: string) => {
        const subjectIndex = validSubjectSteps.findIndex(
            (item) =>
                String(item).trim().toLowerCase() ===
                normalizeSubjectColumn(subject)
        )

        if (subjectIndex < 0) {
            setFeedback({
                type: "error",
                message: "That subject is not available for this project."
            })
            return
        }

        const subjectColumn = normalizeSubjectColumn(subject)
        const completedStudentIds = new Set(
            savedSubjectRecords
                .filter((record) => isEnteredMark(record[subjectColumn]))
                .map((record) => String(record.student_id))
        )
        const remainingStudents = originalStudents.filter(
            (student) =>
                !completedStudentIds.has(String(student.id))
        )

        if (
            originalStudents.length > 0 &&
            remainingStudents.length === 0
        ) {
            setCompletedManualSubjects((previous) =>
                previous.some(
                    (item) => item.toLowerCase() === subjectColumn
                )
                    ? previous
                    : [...previous, subjectColumn]
            )
            return
        }

        setManualSubject(String(validSubjectSteps[subjectIndex]))
        setPositionCounter(subjectIndex)
        setAllStudents(remainingStudents)
        setStudentName("")
        setMarks("")
        setFeedback(null)
    }

    // Clear timers when the component unmounts.
    useEffect(() => {
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current)
            }

            if (arithmeticHintTimeoutRef.current) {
                clearTimeout(arithmeticHintTimeoutRef.current)
            }

        }
    }, [])

    const transitionOverlay = (isSwitchingToExamination || isSwitchingToClass) ? (
        <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/30 px-4 backdrop-blur-sm"
        >
            <div className="w-full max-w-sm animate-in fade-in zoom-in-95 rounded-2xl border border-white/70 bg-white p-6 text-center shadow-2xl duration-300">
                <Loader2
                    size={30}
                    className="mx-auto animate-spin text-blue-700"
                />
                <p className="mt-4 text-base font-bold text-slate-900">
                    {isSwitchingToClass ? "Switching to Class Scores" : "Switching to exams"}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                    {isSwitchingToClass
                        ? "Examination Scores are complete. Preparing your class score entry..."
                        : "Preparing the examination score entry for this project..."}
                </p>
            </div>
        </div>
    ) : null

    useEffect(() => {
        if (
            isRestoringProgress ||
            !currentSubject ||
            studentsLeft === 0 ||
            arithmeticHintShownRef.current
        ) {
            return
        }

        arithmeticHintShownRef.current = true
        setShowArithmeticHint(true)
        arithmeticHintTimeoutRef.current = setTimeout(() => {
            setShowArithmeticHint(false)
            arithmeticHintTimeoutRef.current = null
        }, 8000)
    }, [isRestoringProgress, currentSubject, studentsLeft])

    const handleSelectStudent = (fullName: string) => {
        setStudentName(fullName)
        setMarks("")
        setFeedback(null)
        setShowStudents(false)
        requestAnimationFrame(() => marksInputRef.current?.focus())
    }

    // Add marks for a student.
    const handleAddStudent = async (
        e: React.FormEvent<HTMLFormElement>
    ) => {
        e.preventDefault()

        if (
            loading ||
            isRestoringProgress ||
            movingRef.current ||
            finishedRef.current ||
            studentsLeft === 0
        ) {
            return
        }

        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current)
            timeoutRef.current = null
        }

        setFeedback(null)

        const fullName = studentName.trim()
        const numericMarks = evaluateMarksExpression(marks)

        if (!fullName) {
            setFeedback({
                type: "error",
                message: "Please enter the student's full name."
            })
            return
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
                        : "Please enter a valid mark or arithmetic expression symbols."
            })
            return
        }

        if (
            !currentSubject ||
            isMetadataSubject(currentSubject)
        ) {
            setFeedback({
                type: "error",
                message: "No valid subject is currently available."
            })
            return
        }

        const subjectColumn = normalizeSubjectColumn(currentSubject)

        const matchedStudent = allStudents.find(
            (student) =>
                student.full_name.trim().toLowerCase() ===
                fullName.toLowerCase()
        )

        if (!matchedStudent) {
            setFeedback({
                type: "error",
                message: `Student "${fullName}" does not exist in this project.`
            })
            return
        }

        const table =
            includeClassText && scoreStage === "class_text"
                ? getClassTextTable()
                : getSubjectTable()

        if (!table) {
            setFeedback({
                type: "error",
                message: `Invalid project method: "${String(projectMethod)}". Expected JHS or Primary.`
            })
            return
        }

        setLoading(true)

        try {
            if (isManualEntry) {
                const { data: existingRecord, error: findError } =
                    await supabase
                        .from(table)
                        .select("id")
                        .eq("student_id", matchedStudent.id)
                        .maybeSingle()

                if (findError) {
                    throw findError
                }

                if (existingRecord) {
                    const { error } = await supabase
                        .from(table)
                        .update({
                            [subjectColumn]: numericMarks
                        })
                        .eq("student_id", matchedStudent.id)

                    if (error) throw error
                } else {
                    const insertData = {
                        ...(scoreStage === "class_text"
                            ? { id: matchedStudent.id }
                            : {}),
                        student_id: matchedStudent.id,
                        [subjectColumn]: numericMarks
                    }

                    const { error } = await supabase
                        .from(table)
                        .insert(insertData)

                    if (error) throw error
                }
            } else if (positionCounter === 0) {
                // First subject: create the student's subject record.
                const insertData = {
                    ...(scoreStage === "class_text"
                        ? { id: matchedStudent.id }
                        : {}),
                    student_id: matchedStudent.id,
                    [subjectColumn]: numericMarks
                }

                const { error } = await supabase
                    .from(table)
                    .insert(insertData)

                if (error) {
                    console.error("SUPABASE INSERT ERROR:", {
                        message: error.message,
                        details: error.details,
                        hint: error.hint,
                        code: error.code,
                        table,
                        insertData
                    })

                    throw new Error(
                        [
                            `Database error: ${error.message}`,
                            error.details ? `Details: ${error.details}` : "",
                            error.hint ? `Hint: ${error.hint}` : "",
                            error.code ? `Code: ${error.code}` : ""
                        ].filter(Boolean).join("\n")
                    )
                }

            } else {
                // Later subjects: update the existing student record.
                const { data, error } = await supabase
                    .from(table)
                    .update({
                        [subjectColumn]: numericMarks
                    })
                    .eq("student_id", matchedStudent.id)
                    .select("*")
                    .maybeSingle()

                if (error) {
                    console.error("SUPABASE UPDATE ERROR:", {
                        message: error.message,
                        details: error.details,
                        hint: error.hint,
                        code: error.code,
                        table,
                        studentId: matchedStudent.id
                    })

                    throw new Error(
                        [
                            `Database error: ${error.message}`,
                            error.details ? `Details: ${error.details}` : "",
                            error.hint ? `Hint: ${error.hint}` : "",
                            error.code ? `Code: ${error.code}` : ""
                        ].filter(Boolean).join("\n")
                    )
                }

                if (!data) {
                    throw new Error(
                        `No existing subject record was found for ${matchedStudent.full_name}. Please check the previous subject's saved record.`
                    )
                }
            }

            const remainingStudents = allStudents.filter(
                (student) => student.id !== matchedStudent.id
            )

            setAllStudents(remainingStudents)
            setStudentName("")
            setMarks("")

            const subjectCompleted = remainingStudents.length === 0

            setFeedback({
                type: "success",
                message: `${matchedStudent.full_name}'s ${currentSubject} mark was successfully saved!`
            })

            if (isManualEntry) {
                setSavedSubjectRecords((previousRecords) => {
                    const existingIndex = previousRecords.findIndex(
                        (record) =>
                            String(record.student_id) ===
                            String(matchedStudent.id)
                    )

                    if (existingIndex < 0) {
                        return [
                            ...previousRecords,
                            {
                                student_id: String(matchedStudent.id),
                                [subjectColumn]: numericMarks
                            }
                        ]
                    }

                    return previousRecords.map((record, index) =>
                        index === existingIndex
                            ? { ...record, [subjectColumn]: numericMarks }
                            : record
                    )
                })

                if (subjectCompleted) {
                    const normalizedSubject = normalizeSubjectColumn(currentSubject)

                    setCompletedManualSubjects((previous) =>
                        previous.some(
                            (subject) =>
                                normalizeSubjectColumn(subject) === normalizedSubject
                        )
                            ? previous
                            : [...previous, normalizedSubject]
                    )
                    setManualSubject(null)

                    const allSubjectsCompleted = validSubjectSteps.every(
                        (subject) =>
                            normalizeSubjectColumn(subject) ===
                                normalizedSubject ||
                            completedManualSubjects.some(
                                (completedSubject) =>
                                    normalizeSubjectColumn(completedSubject) ===
                                    normalizeSubjectColumn(subject)
                            )
                    )

                    if (allSubjectsCompleted) {
                        if (
                            includeClassText &&
                            scoreStage === "examination"
                        ) {
                            const switched = await transitionToClass()
                            if (switched) return
                        }

                        if (
                            includeClassText &&
                            scoreStage === "class_text"
                        ) {
                            await transitionToExamination()
                            return
                        }

                        const { data: finalRecords, error: finalRecordsError } =
                            await supabase
                                .from(table)
                                .select("*")

                        if (finalRecordsError) throw finalRecordsError

                        if (
                            !areAllStudentsComplete(
                                (finalRecords ?? []) as unknown as SubjectStudentRecord[]
                            )
                        ) {
                            throw new Error(
                                "Some student marks are still missing. Complete every subject before opening reports."
                            )
                        }

                        const { error: completeError } = await supabase
                            .from("projects")
                            .update({ index: validSubjectSteps.length })
                            .eq("id", projectId)

                        if (completeError) {
                            throw new Error(
                                `Marks were saved, but project progress could not be finalized: ${completeError.message}`
                            )
                        }

                        finishedRef.current = true
                        router.replace(getFinalReportUrl(projectId))
                    } else {
                        setFeedback({
                            type: "success",
                            message: `${currentSubject} is complete. Choose another subject.`
                        })
                    }
                }

                return
            }

            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current)
            }

            timeoutRef.current = setTimeout(() => {
                setFeedback(null)
                timeoutRef.current = null

                if (subjectCompleted) {
                    void moveToNextSubject(positionCounter)
                }
            }, 400)

        } catch (error) {
            console.error("ERROR SAVING STUDENT MARKS:", error)

            setFeedback({
                type: "error",
                message: getErrorMessage(error)
            })

        } finally {
            setLoading(false)
        }
    }

    // Loading screen while restoring saved progress.
     // Loading screen while restoring saved progress.
    const stageLabel = includeClassText
        ? scoreStage === "class_text" ? "Class Scores" : "Examination Scores"
        : "Student marks"
    const pretty = (value: unknown) => String(value).replace(/[_-]+/g, " ")

    if (isRestoringProgress) {
        return (
            <Screen>
                <div className="text-center">
                    <Loader2 size={32} className="mx-auto mb-3 animate-spin text-blue-700" />
                    <p className="text-sm font-semibold text-slate-600">Restoring your project progress...</p>
                </div>
                {transitionOverlay}
            </Screen>
        )
    }

    if (showScoreStageChoice) {
        return (
            <div className="fixed inset-0 z-[120] flex items-end justify-center overflow-y-auto bg-slate-950/60 p-3 sm:items-center">
                <div role="dialog" aria-modal="true" aria-labelledby="stage-title" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
                    <h2 id="stage-title" className="text-xl font-bold text-slate-900">Which scores should you enter first?</h2>
                    <p className="mt-1 text-sm text-slate-500">Both are unfinished. You can do the other one after.</p>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        {([
                            ["class_text", "Class Scores", "Tests, projects and exercises", Users, "border-blue-200 bg-blue-50 text-blue-900 hover:border-blue-500"],
                            ["examination", "Examination Scores", "Exam marks", Award, "border-violet-200 bg-violet-50 text-violet-900 hover:border-violet-500"],
                        ] as const).map(([stage, title, text, Icon, tone]) => (
                            <button key={stage} type="button" disabled={originalStudents.length === 0} onClick={() => void handleScoreStageChoice(stage)}
                                className={`rounded-2xl border-2 p-4 text-left disabled:opacity-50 ${tone}`}>
                                <Icon size={24} />
                                <span className="mt-3 block font-bold">{title}</span>
                                <span className="mt-1 block text-xs">{text}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        )
    }

    if (isManualEntry && !manualSubject) {
        const total = validSubjectSteps.length
        const done = completedManualSubjects.length
        return (
            <div className="mx-auto min-h-[65vh] w-full max-w-4xl space-y-4 px-3 py-6">
                <header className="rounded-3xl bg-blue-700 p-5 text-white shadow-lg shadow-blue-200 sm:p-6">
                    <p className="text-sm font-semibold text-blue-100">{stageLabel}</p>
                    <h2 className="text-2xl font-bold">Choose a subject</h2>
                    <p className="mt-1 text-sm text-blue-100">
                        {includeClassText && scoreStage === "class_text" ? "Enter each student's total for class tests, projects and exercises." : "Enter marks for every student."}
                    </p>
                    <Bar value={done} total={total} />
                    <p className="mt-2 text-xs font-semibold">{done} of {total} subjects completed</p>
                </header>
                <Notice value={feedback} />
                {total === 0 ? (
                    <Empty title="No subjects are configured" text="Return to project setup and check the school method." onBack={() => router.back()} />
                ) : manualSubjectsToEnter.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {manualSubjectsToEnter.map((subject) => {
                            const column = normalizeSubjectColumn(subject)
                            const marked = new Set(savedSubjectRecords.filter((r) => isEnteredMark(r[column])).map((r) => String(r.student_id)))
                            const left = originalStudents.filter((s) => !marked.has(String(s.id))).length
                            return (
                                <button key={String(subject)} type="button" disabled={left === 0} onClick={() => handleManualSubjectSelect(String(subject))}
                                    className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-blue-400 hover:shadow-lg disabled:opacity-50">
                                    <span className="flex items-center gap-3">
                                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><BookOpen size={20} /></span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-bold capitalize text-slate-900">{pretty(subject)}</span>
                                            <span className="text-xs text-slate-500">{left} students left</span>
                                        </span>
                                        <ArrowRight size={17} className="text-blue-600" />
                                    </span>
                                    <Bar value={originalStudents.length - left} total={originalStudents.length} light />
                                </button>
                            )
                        })}
                    </div>
                ) : (
                    <div className="rounded-3xl border border-green-100 bg-green-50 p-8 text-center text-green-800">
                        <CheckCircle2 size={32} className="mx-auto mb-2" />
                        <p className="font-bold">All subjects are complete</p>
                        <p className="text-sm">Every student has marks for each subject.</p>
                    </div>
                )}
                {transitionOverlay}
            </div>
        )
    }

    // Never display a metadata column as a subject.
    if (!currentSubject || isMetadataSubject(currentSubject)) {
        return (
            <Screen>
                <Empty title="No subject available" text={feedback?.message || "Please check your project subject configuration."} onBack={() => router.back()} />
                {transitionOverlay}
            </Screen>
        )
    }

    const query = studentName.trim().toLowerCase()
    const suggestions = query && !allStudents.some((s) => s.full_name.trim().toLowerCase() === query)
        ? allStudents.filter((s) => s.full_name.toLowerCase().includes(query)).slice(0, 4)
        : []
    let result: number | null = null
    try { result = evaluateMarksExpression(marks) } catch { result = null }
    const input = "h-14 w-full rounded-2xl border-2 border-slate-200 bg-white px-4 text-slate-900 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100 disabled:opacity-60"

    return (
        <>
            {transitionOverlay}
            {showArithmeticHint && (
                <div className="fixed left-1/2 top-5 z-[70] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-start gap-3 rounded-2xl border border-blue-100 bg-white p-4 shadow-xl">
                    <p className="flex-1 text-sm text-slate-600"><b className="block text-blue-900">Quick marks tip</b>You can type a calculation, such as 98/2 + 60/2.</p>
                    <button type="button" aria-label="Dismiss arithmetic tip" className="text-slate-400"
                        onClick={() => {
                            if (arithmeticHintTimeoutRef.current) {
                                clearTimeout(arithmeticHintTimeoutRef.current)
                                arithmeticHintTimeoutRef.current = null
                            }
                            setShowArithmeticHint(false)
                        }}>
                        <X size={18} />
                    </button>
                </div>
            )}

            <div className="mx-auto w-full max-w-lg space-y-3 px-3 py-3">
                <header className="rounded-3xl bg-blue-700 p-5 text-white shadow-lg shadow-blue-200">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-blue-100">{stageLabel}</p>
                            <h2 className="truncate text-3xl font-bold capitalize">{pretty(currentSubject)}</h2>
                            {!isManualEntry && <p className="text-xs text-blue-100">Subject {positionCounter + 1} of {validSubjectSteps.length}</p>}
                        </div>
                        {isManualEntry && (
                            <button
                                type="button"
                                onClick={() => {
                                    setManualSubject(null)
                                    setAllStudents(originalStudents)
                                    setStudentName("")
                                    setMarks("")
                                    setFeedback(null)
                                }}
                                className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25"
                            >
                                <ArrowLeft size={15} /> Subjects
                            </button>
                        )}
                    </div>
                    <Bar value={studentsAdded} total={totalStudents} />
                    <div className="mt-3 grid grid-cols-2 gap-3">
                        <div className="rounded-2xl bg-white p-3 text-red-600">
                            <p className="text-2xl font-bold tabular-nums">{studentsLeft}</p>
                            <p className="text-xs font-bold">Students Left</p>
                        </div>
                        <div className="rounded-2xl bg-white p-3 text-green-700">
                            <p className="text-2xl font-bold tabular-nums">{studentsAdded}</p>
                            <p className="text-xs font-bold">Students Added ({Math.round(progressPercentage)}%)</p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setShowStudents(true)} disabled={studentsLeft === 0 || loading}
                        className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-sm font-bold text-red-600 disabled:opacity-60">
                        <Users size={16} /> View Students Left ({studentsLeft})
                    </button>
                </header>

                <form onSubmit={handleAddStudent} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }}
                    className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div>
                        <label htmlFor="student" className="mb-2 block text-sm font-bold text-slate-700">Student Full Name</label>
                        <div className="relative">
                            <UserRound size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input id="student" autoComplete="off" value={studentName} disabled={loading} placeholder="Start typing a name"
                                onChange={(e) => { setStudentName(e.target.value); setFeedback(null) }} className={`${input} !pl-12`} />
                        </div>
                        {suggestions.length > 0 && (
                            <ul className="mt-2 overflow-hidden rounded-2xl border border-slate-200">
                                {suggestions.map((s) => (
                                    <li key={s.id}>
                                        <button type="button" onClick={() => handleSelectStudent(s.full_name)}
                                            className="w-full px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-blue-50">{s.full_name}</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div>
                        <label htmlFor="marks" className="mb-2 block text-sm font-bold capitalize text-slate-700">{pretty(currentSubject)} marks</label>
                        <div className="relative">
                            <input id="marks" ref={marksInputRef} inputMode="text" value={marks} disabled={loading} placeholder="Marks or calculation"
                                onChange={(e) => {
                                    setMarks(e.target.value.replace(/÷/g, "/").replace(/×/g, "*"))
                                    setFeedback(null)
                                }}
                                onBlur={() => {
                                    const value = evaluateMarksExpression(marks)
                                    if (value === null) return
                                    if (value > 100) return setFeedback({ type: "error", message: "Marks cannot be more than 100%." })
                                    if (value < 0) return setFeedback({ type: "error", message: "Please enter a valid mark or arithmetic expression between 0 and 100." })
                                    setMarks(String(value))
                                }}
                                className={`${input} !h-16 text-center text-2xl font-bold placeholder:text-base placeholder:font-normal`} />
                            {result !== null && /[+*/()-]/.test(marks) && (
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">= {result}</span>
                            )}
                        </div>
                    </div>

                    <Notice value={feedback} />

                    <button type="submit" disabled={loading || !currentSubject || studentsLeft === 0}
                        className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 font-bold text-white hover:bg-blue-800 disabled:opacity-60">
                        {loading ? <><Loader2 size={19} className="animate-spin" /> Saving Marks...</>
                            : studentsLeft === 0 ? <><CheckCircle2 size={19} /> All Students Completed</>
                            : <><Plus size={19} /> Add Student Marks</>}
                    </button>
                </form>
                <p className="text-center text-xs text-slate-400">Enter one student&apos;s marks at a time.</p>
            </div>

            {showStudents && (
                <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/60 sm:items-stretch sm:justify-end"
                    onClick={(e) => { if (e.target === e.currentTarget) setShowStudents(false) }}>
                    <div role="dialog" aria-modal="true" aria-label="Students left" className="flex max-h-[85vh] w-full max-w-md flex-col rounded-t-3xl bg-white sm:max-h-none sm:rounded-none">
                        <div className="flex items-center justify-between border-b border-slate-100 p-5">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900">Students Left: {studentsLeft}</h2>
                                <p className="text-xs text-slate-500">Tap a name to enter their marks.</p>
                            </div>
                            <button type="button" aria-label="Close students list" onClick={() => setShowStudents(false)}
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-600"><X size={20} /></button>
                        </div>
                        <div className="flex-1 space-y-2 overflow-y-auto p-4">
                            {allStudents.length === 0 && <p className="py-10 text-center text-sm font-semibold text-slate-500">All students have been completed.</p>}
                            {allStudents.map((student, index) => (
                                <button key={student.id} type="button" onClick={() => handleSelectStudent(student.full_name)}
                                    className="flex w-full items-center gap-3 rounded-2xl border border-slate-100 p-3 text-left hover:border-blue-300 hover:bg-blue-50">
                                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">{student.full_name.charAt(0).toUpperCase()}</span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-bold text-slate-800">{student.full_name}</span>
                                        <span className="text-xs text-slate-400">Student #{index + 1}</span>
                                    </span>
                                    <ArrowRight size={17} className="text-slate-400" />
                                </button>
                            ))}
                        </div>
                        <div className="border-t border-slate-100 p-4">
                            <button type="button" onClick={() => setShowStudents(false)}
                                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 text-sm font-bold text-white">
                                <ArrowLeft size={17} /> Back to Enter Marks
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}

function Screen({ children }: { children: React.ReactNode }) {
    return <div className="flex min-h-[70vh] items-center justify-center px-3">{children}</div>
}

function Bar({ value, total, light }: { value: number; total: number; light?: boolean }) {
    return (
        <span className={`mt-4 block h-2 overflow-hidden rounded-full ${light ? "bg-slate-100" : "bg-white/25"}`}>
            <span className="block h-full rounded-full bg-green-400" style={{ width: `${total > 0 ? (value / total) * 100 : 0}%` }} />
        </span>
    )
}

function Notice({ value }: { value: Feedback }) {
    if (!value) return null
    const ok = value.type === "success"
    const Icon = ok ? CheckCircle2 : AlertCircle
    return (
        <div role="status" className={`flex items-start gap-3 rounded-2xl border p-3 text-sm font-medium ${ok ? "border-green-100 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"}`}>
            <Icon size={19} className="shrink-0" />
            <p className="min-w-0 whitespace-pre-wrap break-words">{value.message}</p>
        </div>
    )
}

function Empty({ title, text, onBack }: { title: string; text: string; onBack: () => void }) {
    return (
        <div role="alert" className="text-center">
            <AlertCircle size={34} className="mx-auto mb-3 text-red-500" />
            <h2 className="text-lg font-bold text-slate-800">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{text}</p>
            <button type="button" onClick={onBack} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white">
                <ArrowLeft size={16} /> Go Back
            </button>
        </div>
    )
}