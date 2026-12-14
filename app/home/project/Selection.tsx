
"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import  useApp  from "@/lib/useApp";
import { supabase } from "@/lib/supabase-client";

import {
  BookOpen,
  GraduationCap,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";

import ProjectDetails from "./ProjectDetails";

gsap.registerPlugin(useGSAP);

type ProjectMethod = "JHS" | "Primary" | "custom";
const CUSTOM_FEATURE_EMAIL = "petersam6636@gmail.com";

export default function SchoolDatas() {
  const router = useRouter();

  const {
    subjectSteps,
    setSubjectSteps,
    page,
    setPage,
  } = useApp();

  const [selectedMethod, setSelectedMethod] =
    useState<ProjectMethod | null>(null);
  const [isCheckingCustomAccess, setIsCheckingCustomAccess] =
    useState(false);
  const [customNotice, setCustomNotice] = useState("");
  const isCustomNoticeOpen = customNotice.length > 0;

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isCustomNoticeOpen) return;

    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    const bodyOverscrollBehavior = document.body.style.overscrollBehavior;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
      document.body.style.overscrollBehavior = bodyOverscrollBehavior;
    };
  }, [isCustomNoticeOpen]);

  const jhsSubjects = [
    "English",
    "Mathematics",
    "Science",
    "History",
    "Computing",
    "Creative Arts",
    "Career Technology",
    "RME",
    "Fante/Twi",
  ];

  const primarySubjects = [
    "English",
    "Mathematics",
    "Science",
    "Computing",
    "Creative Arts",
    "RME",
    "PEH",
    "HIstory",
    "Fante/Twi",
  ];

  // Keep subjectSteps available from the global context.
  void subjectSteps;

  // Animate the page whenever the selected page changes.
  useGSAP(
    () => {
      const element = containerRef.current;

      if (!element) return;

      gsap.fromTo(
        element,
        {
          opacity: 0,
          y: 100,
        },
        {
          opacity: 1,
          y: 0,
          duration: 0.2,
          ease: "power1.out",
          clearProps: "opacity",
        }
      );
    },
    {
      scope: containerRef,
      dependencies: [page],
      revertOnUpdate: true,
    }
  );

  const handleSelect = (method: ProjectMethod) => {
    setSelectedMethod(method);

    if (method === "custom") {
      setSubjectSteps([]);
      setPage("details");
      return;
    }

    // Save all subjects belonging to the selected academic method.
    setSubjectSteps(
      method === "JHS" ? [
    "English",
    "Mathematics",
    "Science",
    "Social Studies",
    "Computing",
    "Creative Arts",
    "Career Technology",
    "RME",
    "Fante/twi",
  ] : [
    "English",
    "Mathematics",
    "Science",
    "Computing",
    "Creative_arts",
    "RME",
    "PEH",
    "HIstory",
    "Fante/twi",
  ]
    );

    setPage("details");
  };

  const handleCustomSelect = async () => {
    if (isCheckingCustomAccess) return;

    setIsCheckingCustomAccess(true);
    setCustomNotice("");

    try {
      const { data, error } = await supabase.auth.getUser();

      if (error) throw error;

      if (data.user?.email === CUSTOM_FEATURE_EMAIL) {
        handleSelect("custom");
      } else {
        setCustomNotice(
          "Custom subjects are being prepared and will be available soon."
        );
      }
    } catch (error) {
      console.error("CUSTOM FEATURE ACCESS CHECK ERROR:", error);
      setCustomNotice(
        "We couldn't verify your account right now. Please try again."
      );
    } finally {
      setIsCheckingCustomAccess(false);
    }
  };

  const handleBack = () => {
    setPage("select");
  };

  return (
    <div ref={containerRef} className="w-full">
      {/* PROJECT DETAILS PAGE */}
      {page === "details" && (
        <div className="w-full">
          <button
            type="button"
            onClick={handleBack}
            className="mb-4 flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-500 hover:text-blue-700 transition-colors duration-200 cursor-pointer"
          >
            <ArrowLeft size={15} />
            Back to selection
          </button>

          <ProjectDetails setPage={setPage} method={selectedMethod} />
        </div>
      )}

      {/* ACADEMIC METHOD SELECTION PAGE */}
      {page === "select" && (
        <div className="w-full max-w-4xl mx-auto py-1">
          {/* Back to Dashboard */}
          <button
            type="button"
            onClick={() => router.push("/home")}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 hover:text-blue-700 transition-colors duration-200 cursor-pointer"
          >
            <ArrowLeft size={14} />
            Back to Dashboard
          </button>

          {/* Heading */}
          <div className="mb-5">
            <h2 className="text-xl sm:text-2xl font-bold text-gray-900">
              Select your academic level
            </h2>
          </div>

          {/* Selection Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* JHS CARD */}
            <button
              type="button"
              onClick={() => handleSelect("JHS")}
              aria-label="Select Junior High School"
              className="group relative text-left w-full bg-white border border-gray-200 border-l-4 border-l-blue-600 rounded-xl p-4 shadow-sm hover:shadow-md hover:border-blue-300 hover:border-l-blue-600 hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <GraduationCap size={22} />
                </div>

                <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full">
                  JHS LEVEL
                </span>
              </div>

              <div className="mt-4">
                <h3 className="text-lg font-bold text-gray-900 group-hover:text-blue-700 transition-colors">
                  Junior High School
                </h3>

                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Set up your JHS academic records with all nine subjects,
                  including Career Technology and History.
                </p>
              </div>

              {/* Subjects */}
              <div className="mt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 mb-2.5">
                  <BookOpen size={14} className="text-blue-600" />
                  Available Subjects

                  <span className="text-[10px] text-gray-400 font-normal">
                    ({jhsSubjects.length})
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {jhsSubjects.map((subject) => (
                    <span
                      key={subject}
                      className="text-[10px] sm:text-[11px] text-gray-600 bg-gray-50 border border-gray-100 rounded-md px-2 py-1"
                    >
                      {subject}
                    </span>
                  ))}
                </div>
              </div>

              {/* Hover Action */}
              <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-700">
                  Select JHS
                </span>

                <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white group-hover:translate-x-0.5 transition-all duration-300">
                  <ArrowRight size={15} />
                </div>
              </div>
            </button>

            {/* PRIMARY CARD */}
            <button
              type="button"
              onClick={() => handleSelect("Primary")}
              aria-label="Select Primary School"
              className="group relative text-left w-full bg-white border border-gray-200 border-l-4 border-l-green-600 rounded-xl p-4 shadow-sm hover:shadow-md hover:border-green-300 hover:border-l-green-600 hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-500/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-50 text-green-700 flex items-center justify-center">
                  <BookOpen size={21} />
                </div>

                <span className="text-[10px] font-semibold text-green-700 bg-green-50 px-2.5 py-1 rounded-full">
                  PRIMARY LEVEL
                </span>
              </div>

              <div className="mt-4">
                <h3 className="text-lg font-bold text-gray-900 group-hover:text-green-700 transition-colors">
                  Primary School
                </h3>

                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Set up your Primary academic records with seven
                  subjects designed for primary-level assessment.
                </p>
              </div>

              {/* Subjects */}
              <div className="mt-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 mb-2.5">
                  <BookOpen size={14} className="text-green-600" />
                  Available Subjects

                  <span className="text-[10px] text-gray-400 font-normal">
                    ({primarySubjects.length})
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {primarySubjects.map((subject) => (
                    <span
                      key={subject}
                      className="text-[10px] sm:text-[11px] text-gray-600 bg-gray-50 border border-gray-100 rounded-md px-2 py-1"
                    >
                      {subject}
                    </span>
                  ))}
                </div>
              </div>

              {/* Hover Action */}
              <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-green-700">
                  Select Primary
                </span>

                <div className="w-8 h-8 rounded-full bg-green-50 text-green-700 flex items-center justify-center group-hover:bg-green-600 group-hover:text-white group-hover:translate-x-0.5 transition-all duration-300">
                  <ArrowRight size={15} />
                </div>
              </div>
            </button>

            {/* CUSTOM SUBJECTS CARD */}
            <button
              type="button"
              onClick={handleCustomSelect}
              disabled={isCheckingCustomAccess}
              aria-label="Select custom subjects"
              className="group relative text-left w-full bg-white border border-amber-200 border-l-4 border-l-yellow-400 rounded-xl p-4 shadow-sm hover:shadow-md hover:border-yellow-300 hover:border-l-yellow-500 hover:-translate-y-0.5 transition-all duration-300 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-500/20 disabled:cursor-wait disabled:opacity-70"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-lg bg-yellow-50 text-amber-700 flex items-center justify-center">
                  <Sparkles size={21} />
                </div>

                <span className="text-[10px] font-semibold text-amber-800 bg-yellow-50 px-2.5 py-1 rounded-full">
                  {isCheckingCustomAccess ? "CHECKING ACCESS" : "YOUR SUBJECTS"}
                </span>
              </div>

              <div className="mt-4">
                <h3 className="text-lg font-bold text-gray-900 group-hover:text-amber-800 transition-colors">
                  Custom Subjects
                </h3>

                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
                  Choose from common subjects or add the subjects that fit
                  your school.
                </p>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {["Browse subject lists", "Add your own", "Any school level"].map(
                  (label) => (
                    <span
                      key={label}
                      className="text-[10px] sm:text-[11px] text-amber-800 bg-yellow-50 border border-yellow-100 rounded-md px-2 py-1"
                    >
                      {label}
                    </span>
                  )
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-yellow-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-800">
                  {isCheckingCustomAccess ? "Checking account..." : "Customize subjects"}
                </span>

                <div className="w-8 h-8 rounded-full bg-yellow-50 text-amber-800 flex items-center justify-center group-hover:bg-yellow-400 group-hover:text-amber-950 group-hover:translate-x-0.5 transition-all duration-300">
                  {isCheckingCustomAccess ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <ArrowRight size={15} />
                  )}
                </div>
              </div>
            </button>
          </div>

          {/* Footer Information */}
          <div className="mt-4 flex items-start gap-2 text-[11px] text-gray-400">
            <CheckCircle2 size={14} className="shrink-0 mt-0.5" />

            <p>
              You can configure the school information and student
              assessment details in the next step.
            </p>
          </div>
        </div>
      )}

      {customNotice &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] grid h-[100dvh] w-screen place-items-center overflow-hidden overscroll-none bg-slate-950/60 p-4 backdrop-blur-sm"
            role="presentation"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setCustomNotice("");
            }}
          >
            <section
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="custom-feature-notice-title"
              aria-describedby="custom-feature-notice-description"
              className="w-full max-w-sm rounded-2xl border border-yellow-100 bg-white p-6 text-center shadow-2xl"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-yellow-50 text-amber-700">
                <AlertCircle size={24} />
              </div>
              <h2
                id="custom-feature-notice-title"
                className="mt-4 text-lg font-bold text-slate-900"
              >
                Custom subjects
              </h2>
              <p
                id="custom-feature-notice-description"
                className="mt-2 text-sm leading-6 text-slate-600"
              >
                {customNotice}
              </p>
              <button
                type="button"
                onClick={() => setCustomNotice("")}
                className="mt-5 min-h-11 w-full rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
              >
                Got it
              </button>
            </section>
          </div>,
          document.body
        )}
    </div>
  );
}
