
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

function getRecordMark(
    record: SubjectStudentRecord | undefined,
    subject: string
) {
    if (!record) return undefined
    const normalized = normalizeSubjectColumn(subject)
    if (normalized in record) return record[normalized]
    if (subject in record) return record[subject]

    const matchingKey = Object.keys(record).find(
        (key) => normalizeSubjectColumn(key) === normalized
    )
    return matchingKey ? record[matchingKey] : undefined
}

function hasAnyEnteredScore(
    records: SubjectStudentRecord[],
    subjects: string[]
) {
    return records.some((record) =>
        subjects.some((subject) =>
            isEnteredMark(getRecordMark(record, subject))
        )
    )
}

function getErrorMessage(error: unknown) {
    return getSupabaseErrorMessage(
        error,
        "We couldn't save or load your marks right now. Please check your internet connection and try again."
    )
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
    const [transitionReason, setTransitionReason] = useState<"auto" | "choice">("auto")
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
    const userSelectedStageRef = useRef<ScoreStage | null>(null)
    const activeStageRef = useRef<ScoreStage>("examination")
    const hasRestoredOnceRef = useRef(false)
    const transitionTokenRef = useRef(0)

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
            validSubjectSteps.length > 0 &&
            validSubjectSteps.every((subject) =>
                originalStudents.every((student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return isEnteredMark(getRecordMark(record, subject))
                })
            )
        )
    }, [originalStudents, validSubjectSteps])

    const transitionToClass = useCallback(async () => {
        const table = getClassTextTable()
        if (!table || !projectId) {
            throw new Error("Class Scores are temporarily unavailable. Please refresh the page and try again.")
        }

        const { data, error } = await supabase
            .from(table)
            .select("*")
        if (error) throw error

        const records = (data ?? []) as unknown as SubjectStudentRecord[]
        if (areAllStudentsComplete(records)) {
            return false
        }

        const nextPosition = validSubjectSteps.findIndex((subject) =>
            originalStudents.some((student) => {
                const record = records.find(
                    (item) =>
                        String(item.student_id) === String(student.id)
                )
                return !isEnteredMark(getRecordMark(record, subject))
            })
        )
        const targetPosition = nextPosition >= 0 ? nextPosition : 0
        const targetSubject = validSubjectSteps[targetPosition]
        const remainingStudents = targetSubject
            ? originalStudents.filter((student) => {
                  const record = records.find(
                      (item) =>
                          String(item.student_id) === String(student.id)
                  )
                  return !isEnteredMark(getRecordMark(record, targetSubject))
              })
            : originalStudents

        const completedSubjects = validSubjectSteps.filter((subject) =>
            originalStudents.length > 0 &&
            originalStudents.every((student) => {
                const record = records.find(
                    (item) =>
                        String(item.student_id) === String(student.id)
                )
                return isEnteredMark(getRecordMark(record, subject))
            })
        )

        const { error: resetError } = await supabase
            .from("projects")
            .update({ index: targetPosition })
            .eq("id", projectId)

        if (resetError) throw resetError

        const transitionToken = ++transitionTokenRef.current
        setTransitionReason("auto")
        setIsSwitchingToClass(true)
        await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 3000)
        })
        if (transitionToken === transitionTokenRef.current) {
            setIsSwitchingToClass(false)
        }
        userSelectedStageRef.current = null
        activeStageRef.current = "class_text"
        setScoreStage("class_text")
        setSavedSubjectRecords(records)
        setManualSubject(null)
        setCompletedManualSubjects(
            completedSubjects.map((subject) => normalizeSubjectColumn(subject))
        )
        setPositionCounter(targetPosition)
        setAllStudents(isManualEntry ? originalStudents : remainingStudents)
        setStudentName("")
        setMarks("")
        setShowStudents(false)
        setFeedback({
            type: "success",
            message: "Examination Scores are complete. Continue with Class Scores."
        })
        return true
    }, [
        getClassTextTable,
        isManualEntry,
        originalStudents,
        projectId,
        setAllStudents,
        areAllStudentsComplete,
        validSubjectSteps,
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

        const transitionToken = ++transitionTokenRef.current
        setTransitionReason("auto")
        setIsSwitchingToExamination(true)
        await new Promise<void>((resolve) => {
            window.setTimeout(resolve, 3000)
        })
        if (transitionToken === transitionTokenRef.current) {
            setIsSwitchingToExamination(false)
        }

        const completedSubjects = validSubjectSteps.filter((subject) =>
            originalStudents.length > 0 &&
            originalStudents.every((student) => {
                const record = records.find(
                    (item) =>
                        String(item.student_id) === String(student.id)
                )

                return isEnteredMark(getRecordMark(record, subject))
            })
        )

        const nextPosition = validSubjectSteps.findIndex((subject) =>
            originalStudents.some((student) => {
                const record = records.find(
                    (item) =>
                        String(item.student_id) === String(student.id)
                )
                return !isEnteredMark(getRecordMark(record, subject))
            })
        )
        const targetPosition = nextPosition >= 0 ? nextPosition : 0
        const targetSubject = validSubjectSteps[targetPosition]
        const remainingStudents = targetSubject
            ? originalStudents.filter((student) => {
                  const record = records.find(
                      (item) =>
                          String(item.student_id) === String(student.id)
                  )
                  return !isEnteredMark(getRecordMark(record, targetSubject))
              })
            : originalStudents

        userSelectedStageRef.current = null
        activeStageRef.current = "examination"
        setScoreStage("examination")
        setPositionCounter(targetPosition)
        setManualSubject(null)
        setSavedSubjectRecords(records)
        setCompletedManualSubjects(
            completedSubjects.map((subject) =>
                normalizeSubjectColumn(subject)
            )
        )
        setAllStudents(isManualEntry ? originalStudents : remainingStudents)
        setStudentName("")
        setMarks("")
        setShowStudents(false)
        setFeedback({
            type: "success",
            message: "Class Scores are complete. Continue with examination marks."
        })
    }, [
        areAllStudentsComplete,
        getSubjectTable,
        isManualEntry,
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
                    "We couldn't identify this project's class level. Please go back and open the project from your dashboard."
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
            ).trim()
            const studentsMissingCurrentSubject = originalStudents.filter(
                (student) => {
                    const record = records.find(
                        (item) =>
                            String(item.student_id) === String(student.id)
                    )

                    return !isEnteredMark(getRecordMark(record, currentSubject))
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
                        ).trim()
                        const remainingStudents = originalStudents.filter(
                            (student) => {
                                const record = records.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return !isEnteredMark(
                                    getRecordMark(record, firstIncompleteSubject)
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

            setFeedback({
                type: "error",
                message: getErrorMessage(error)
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
        transitionToClass,
        transitionToExamination,
        router
    ])

    // Restore saved project progress.
    useEffect(() => {
        let cancelled = false
        let redirecting = false

        const restoreProgress = async () => {
            if (!projectId) {
                setShowScoreStageChoice(false)
                setIsRestoringProgress(false)
                return
            }

            if (String(projectMethod).trim().toLowerCase() === "custom") {
                redirecting = true
                router.replace(`/home/project/${encodeURIComponent(String(projectId))}`)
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

                    if (method.includes("custom")) {
                        redirecting = true
                        router.replace(`/home/project/${encodeURIComponent(String(projectId))}`)
                        return
                    }

                    if (!methodKey) {
                        throw new Error(
                            "We couldn't load this project's subject setup. Please go back and open the project from your dashboard."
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
                        message: getErrorMessage(error),
                    })
                }

                return
            }

            const table = getSubjectTable()

            if (!table) {
                setFeedback({
                    type: "error",
                    message: "We couldn't identify this project's class level. Please go back and open the project from your dashboard."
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
                let classTextComplete = false
                let examComplete = false
                const previousStage = activeStageRef.current

                if (hasClassText) {
                    const classTextTable = getClassTextTable()

                    if (!classTextTable) {
                        throw new Error(
                            "We couldn't load Class Scores for this project. Please go back and open the project from your dashboard."
                        )
                    }

                    const { data: classTextData, error: classTextError } =
                        await supabase
                            .from(classTextTable)
                            .select("*")

                    if (classTextError) throw classTextError

                    const classTextRecords =
                        (classTextData ?? []) as unknown as SubjectStudentRecord[]

                    classTextComplete = areAllStudentsComplete(classTextRecords)
                    if (!classTextComplete) {
                        activeStage = "class_text"
                        activeTable = classTextTable
                    }

                    const { data: examData, error: examError } =
                        await supabase.from(table).select("*")
                    if (examError) throw examError

                    const examRecords =
                        (examData ?? []) as unknown as SubjectStudentRecord[]
                    examComplete = areAllStudentsComplete(examRecords)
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
                        const chosenStage = userSelectedStageRef.current

                        if (chosenStage) {
                            activeStage = chosenStage
                            activeTable =
                                chosenStage === "class_text"
                                    ? classTextTable
                                    : table
                            needsScoreStageChoice = false
                        } else if (classTextHasProgress && !examHasProgress) {
                            activeStage = "class_text"
                            activeTable = classTextTable
                        } else if (examHasProgress && !classTextHasProgress) {
                            activeStage = "examination"
                            activeTable = table
                        } else {
                            needsScoreStageChoice = true
                        }
                    } else if (!classTextComplete) {
                        userSelectedStageRef.current = null
                        activeStage = "class_text"
                        activeTable = classTextTable
                    } else if (!examComplete) {
                        userSelectedStageRef.current = null
                        activeStage = "examination"
                        activeTable = table
                    } else {
                        userSelectedStageRef.current = null
                    }
                }

                const stageJustSwitched =
                    hasClassText &&
                    !needsScoreStageChoice &&
                    ((classTextComplete && !examComplete) ||
                        (examComplete && !classTextComplete)) &&
                    (!hasRestoredOnceRef.current || previousStage !== activeStage)

                if (cancelled) return

                hasRestoredOnceRef.current = true

                if (stageJustSwitched) {
                    const transitionToken = ++transitionTokenRef.current
                    setTransitionReason("auto")
                    if (activeStage === "class_text") {
                        setIsSwitchingToClass(true)
                        setIsSwitchingToExamination(false)
                    } else {
                        setIsSwitchingToExamination(true)
                        setIsSwitchingToClass(false)
                    }

                    await new Promise<void>((resolve) => {
                        window.setTimeout(resolve, 3000)
                    })

                    if (transitionToken === transitionTokenRef.current) {
                        setIsSwitchingToClass(false)
                        setIsSwitchingToExamination(false)
                    }

                    if (cancelled) return

                    setFeedback({
                        type: "success",
                        message:
                            activeStage === "examination"
                                ? "Class Scores are complete. Continue with Examination Scores."
                                : "Examination Scores are complete. Continue with Class Scores."
                    })
                }

                activeStageRef.current = activeStage
                setScoreStage(activeStage)
                setShowScoreStageChoice(needsScoreStageChoice)

                if (needsScoreStageChoice) {
                    return
                }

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

                            return originalStudents.every((student) => {
                                const record = activeRecords.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return isEnteredMark(getRecordMark(record, subject))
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
                        (subject) =>
                            originalStudents.some((student) => {
                                const record = activeRecords.find(
                                    (item) =>
                                        String(item.student_id) ===
                                        String(student.id)
                                )

                                return !isEnteredMark(getRecordMark(record, subject))
                            })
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

                    const nextSubject = validSubjectSteps[nextPosition]
                    const remainingStudents = originalStudents.filter(
                        (student) => {
                            const record = activeRecords.find(
                                (item) =>
                                    String(item.student_id) ===
                                    String(student.id)
                            )

                            return !isEnteredMark(getRecordMark(record, nextSubject))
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

                if (!cancelled) {
                    setFeedback({
                        type: "error",
                        message: getErrorMessage(error)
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
        if (isSwitchingToClass || isSwitchingToExamination) return

        const table =
            stage === "class_text" ? getClassTextTable() : getSubjectTable()

        if (!table) {
            setFeedback({
                type: "error",
                message: "The selected score table is unavailable."
            })
            return
        }

        const transitionToken = ++transitionTokenRef.current

        try {
            setTransitionReason("choice")
            if (stage === "class_text") {
                setIsSwitchingToClass(true)
                setIsSwitchingToExamination(false)
            } else {
                setIsSwitchingToExamination(true)
                setIsSwitchingToClass(false)
            }

            const [{ data, error }] = await Promise.all([
                supabase.from(table).select("*"),
                new Promise<void>((resolve) => {
                    window.setTimeout(resolve, 3000)
                })
            ])
            if (error) throw error

            if (transitionToken === transitionTokenRef.current) {
                setIsSwitchingToClass(false)
                setIsSwitchingToExamination(false)
            }

            const records = (data ?? []) as unknown as SubjectStudentRecord[]
            userSelectedStageRef.current = stage
            activeStageRef.current = stage
            setSavedSubjectRecords(records)
            setScoreStage(stage)
            setShowScoreStageChoice(false)
            setManualSubject(null)

            const completedSubjects = validSubjectSteps.filter((subject) =>
                originalStudents.length > 0 &&
                originalStudents.every((student) => {
                    const record = records.find(
                        (item) => String(item.student_id) === String(student.id)
                    )
                    return isEnteredMark(getRecordMark(record, subject))
                })
            )
            setCompletedManualSubjects(
                completedSubjects.map((subject) =>
                    normalizeSubjectColumn(subject)
                )
            )

            if (isManualEntry) {
                setPositionCounter(0)
                setAllStudents(originalStudents)
                setFeedback({
                    type: "success",
                    message:
                        stage === "class_text"
                            ? "Choose a subject to enter Class Scores."
                            : "Choose a subject to enter examination marks."
                })
            } else {
                const firstIncompleteIndex = validSubjectSteps.findIndex((subject) =>
                    originalStudents.some((student) => {
                        const record = records.find(
                            (item) => String(item.student_id) === String(student.id)
                        )
                        return !isEnteredMark(getRecordMark(record, subject))
                    })
                )
                const targetIndex = firstIncompleteIndex >= 0 ? firstIncompleteIndex : 0
                const targetSubject = validSubjectSteps[targetIndex]
                const remainingStudents = targetSubject
                    ? originalStudents.filter((student) => {
                          const record = records.find(
                              (item) => String(item.student_id) === String(student.id)
                          )
                          return !isEnteredMark(getRecordMark(record, targetSubject))
                      })
                    : []

                setPositionCounter(targetIndex)
                setAllStudents(remainingStudents)
                setFeedback({
                    type: "success",
                    message:
                        stage === "class_text"
                            ? "Continuing with Class Scores."
                            : "Continuing with Examination Scores."
                })
            }

            setStudentName("")
            setMarks("")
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
        const subjectColumn = normalizeSubjectColumn(subject)
        const subjectIndex = validSubjectSteps.findIndex(
            (item) =>
                normalizeSubjectColumn(item) === subjectColumn
        )

        if (subjectIndex < 0) {
            setFeedback({
                type: "error",
                message: "That subject is not available for this project."
            })
            return
        }

        const completedStudentIds = new Set(
            savedSubjectRecords
                .filter((record) => isEnteredMark(getRecordMark(record, subject)))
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
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/30 px-4 backdrop-blur-sm"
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
                        ? transitionReason === "choice"
                            ? "Preparing the class score entry for this project..."
                            : "Examination Scores are complete. Preparing your class score entry..."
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
                message: "We couldn't identify this project's class level. Please go back and open the project from your dashboard."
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

                    throw new Error(getErrorMessage(error))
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

                    throw new Error(getErrorMessage(error))
                }

                if (!data) {
                    throw new Error(
                        `We couldn't update ${matchedStudent.full_name}'s score right now. Please refresh the page and check that the previous subject was saved.`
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
                            console.error("Project finalize error:", completeError)
                            throw new Error(
                                "Marks were saved, but we couldn't finish updating your project. Please refresh the page and try again."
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
    if (isRestoringProgress) {
        return (
            <div className="min-h-[70vh] flex items-center justify-center px-2 sm:px-3 md:px-4">
                <div className="text-center">
                    <Loader2
                        size={32}
                        className="mx-auto text-blue-700 animate-spin mb-3"
                    />

                    <p className="text-sm font-medium text-slate-600">
                        Restoring your project progress...
                    </p>
                </div>
                {transitionOverlay}
            </div>
        )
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
                                onClick={() => void handleScoreStageChoice("class_text")}
                                disabled={originalStudents.length === 0 || isSwitchingToClass || isSwitchingToExamination}
                                className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-left transition hover:border-blue-400 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <span className="block text-sm font-bold text-blue-900">Class Scores</span>
                                <span className="mt-1 block text-xs text-blue-700">Enter class assessments first</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleScoreStageChoice("examination")}
                                disabled={originalStudents.length === 0 || isSwitchingToClass || isSwitchingToExamination}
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
        )
    }

    if (isManualEntry && !manualSubject) {
        return (
            <div className="min-h-[65vh] flex items-center justify-center px-2 py-8 sm:px-3 md:px-4">
                <div className="w-full max-w-4xl">
                    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                                {includeClassText
                                    ? scoreStage === "class_text"
                                        ? "Class Scores entry"
                                        : "Examination entry"
                                    : "Manual subject entry"}
                            </p>
                            <h2 className="mt-1 text-2xl font-bold text-slate-900">
                                Choose a subject
                            </h2>
                            <p className="mt-2 text-sm text-slate-500">
                                {includeClassText
                                    ? scoreStage === "class_text"
                                        ? "Enter each student's class assessment score, including class tests, projects, and exercises."
                                        : "Select a subject to enter examination marks for every student."
                                    : "Select a subject to enter marks for every student."}
                            </p>
                        </div>
                        <p className="text-sm font-medium text-slate-500">
                            {completedManualSubjects.length} of {validSubjectSteps.length} subjects completed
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

                    {validSubjectSteps.length === 0 ? (
                        <div
                            role="alert"
                            className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center"
                        >
                            <AlertCircle
                                size={26}
                                className="mx-auto text-red-600"
                            />
                            <p className="mt-2 font-semibold text-red-800">
                                No subjects are configured
                            </p>
                            <p className="mt-1 text-sm text-red-700">
                                Return to project setup and check the selected
                                school method.
                            </p>
                            <button
                                type="button"
                                onClick={() => router.back()}
                                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
                            >
                                <ArrowLeft size={16} />
                                Go Back
                            </button>
                        </div>
                    ) : manualSubjectsToEnter.length > 0 ? (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {manualSubjectsToEnter.map((subject) => {
                                const completedStudentIds = new Set(
                                    savedSubjectRecords
                                        .filter((record) => isEnteredMark(getRecordMark(record, subject)))
                                        .map((record) => String(record.student_id))
                                )
                                const studentsRemaining = originalStudents.filter(
                                    (student) =>
                                        !completedStudentIds.has(String(student.id))
                                ).length

                                return (
                                    <button
                                        key={String(subject)}
                                        type="button"
                                        disabled={studentsRemaining === 0}
                                        onClick={() =>
                                            handleManualSubjectSelect(String(subject))
                                        }
                                        className="group flex min-h-24 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                                            <BookOpen size={21} />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block truncate font-semibold capitalize text-slate-800">
                                                {String(subject).replace(/[_-]+/g, " ")}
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
                                )
                            })}
                        </div>
                    ) : (
                        <div className="rounded-2xl border border-green-100 bg-green-50 p-6 text-center">
                            <CheckCircle2 size={26} className="mx-auto text-green-600" />
                            <p className="mt-2 font-semibold text-green-800">
                                All subjects are complete
                            </p>
                            <p className="mt-1 text-sm text-green-700">
                                Every student has marks for each subject.
                            </p>
                        </div>
                    )}
                </div>
                {transitionOverlay}
            </div>
        )
    }

    // Never display a metadata column as a subject.
    if (
        !currentSubject ||
        isMetadataSubject(currentSubject)
    ) {
        return (
            <div className="min-h-[70vh] flex items-center justify-center px-2 sm:px-3 md:px-4">
                <div className="text-center">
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
                    <button
                        type="button"
                        onClick={() => router.back()}
                        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                    >
                        <ArrowLeft size={16} />
                        Go Back
                    </button>
                </div>
                {transitionOverlay}
            </div>
        )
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
                                You can enter a calculation, such as 98/2 + 60/2.
                                We&apos;ll calculate and save the result.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (arithmeticHintTimeoutRef.current) {
                                    clearTimeout(arithmeticHintTimeoutRef.current)
                                    arithmeticHintTimeoutRef.current = null
                                }
                                setShowArithmeticHint(false)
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
                            {includeClassText
                                ? scoreStage === "class_text"
                                    ? "Enter Class Scores"
                                    : "Enter Examination Marks"
                                : "Enter Student Marks"}
                        </h2>

                        <p className="text-sm text-slate-500 mt-2">
                            {includeClassText
                                ? scoreStage === "class_text"
                                    ? "Enter the class assessment total (class tests, projects, exercises, and other class work)."
                                    : "Record each student's examination marks."
                                : "Record each student's marks for the selected subject."}
                        </p>
                    </div>

                    {/* Main Card */}
                    <div className="bg-white border border-slate-200 rounded-3xl shadow-sm p-5 sm:p-6">

                        {/* Student Progress */}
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
                                        width: `${progressPercentage}%`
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

                        {/* Current Subject */}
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

                        {/* Form */}
                        <form
                            onSubmit={handleAddStudent}
                            onKeyDown={(event) => {
                                if (event.key === "Enter") event.preventDefault()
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
                                            setStudentName(e.target.value)
                                            setFeedback(null)
                                        }}
                                        placeholder="Enter student's full name"
                                        disabled={loading}
                                        className="w-full h-12 pl-11 pr-4 rounded-xl border border-slate-200 bg-white text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition disabled:opacity-60"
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
                                        const trimmedMarks = marks.trim()
                                        const hasArithmeticOperator = /[+\-*/×÷()]/.test(trimmedMarks)
                                        const previewResult = hasArithmeticOperator
                                            ? evaluateMarksExpression(trimmedMarks)
                                            : null
                                        const formattedPreview =
                                            previewResult === null
                                                ? null
                                                : Number.isInteger(previewResult)
                                                    ? String(previewResult)
                                                    : String(Number(previewResult.toFixed(2)))
                                        const isOutOfRange =
                                            previewResult !== null &&
                                            (previewResult < 0 || previewResult > 100)

                                        return (
                                            <>
                                                <input
                                                    type="text"
                                                    inputMode="text"
                                                    ref={marksInputRef}
                                                    value={marks}
                                                    onKeyDown={(event) => {
                                                        if (event.key === "Enter") event.preventDefault()
                                                    }}
                                                    onChange={(e) => {
                                                        setMarks(e.target.value.replace(/÷/g, "/").replace(/×/g, "*"))
                                                        setFeedback(null)
                                                    }}
                                                    onBlur={() => {
                                                        const result = evaluateMarksExpression(marks)

                                                        if (result === null) return
                                                        if (result > 100) {
                                                            setFeedback({
                                                                type: "error",
                                                                message: "Marks cannot be more than 100%."
                                                            })
                                                            return
                                                        }
                                                        if (result < 0) {
                                                            setFeedback({
                                                                type: "error",
                                                                message: "Please enter a valid mark or arithmetic expression between 0 and 100."
                                                            })
                                                            return
                                                        }

                                                        setMarks(String(result))
                                                    }}
                                                    placeholder="Enter marks or a calculation"
                                                    disabled={loading}
                                                    className={`w-full h-12 pl-11 ${
                                                        hasArithmeticOperator ? "pr-24" : "pr-4"
                                                    } rounded-xl border border-slate-200 bg-white text-slate-800 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition disabled:opacity-60`}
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
                                        )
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
                                        <Loader2
                                            size={19}
                                            className="animate-spin"
                                        />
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
                        Enter one student&apos;s marks at a time.
                    </p>
                </div>
            </div>

            {/* Students Left Popup */}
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
                                            {student.full_name.charAt(0).toUpperCase()}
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
    )
}
