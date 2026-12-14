
"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  QrCode,
  School,
  Users,
  GraduationCap,
  Link2,
  Copy,
  Check,
  Loader2,
  Sparkles,
} from "lucide-react";

export type ProjectData = {
  id: string | number;
  header?: string | null;
  description?: string | null;
  method?: string | null;
  passMark?: number | string | null;
  class_text?: boolean | null;
  created_at?: string | null;
  deleted?: string | null;
  school_data?: {
    school_name?: string | null;
    logo_image?: string | null;
  } | null;
  students?: unknown[] | null;
};

const SHARE_BASE_URL =
  "https://easeway-chi.vercel.app/home/share";

function getProjectShareUrl(projectId: string | number) {
  return `${SHARE_BASE_URL}/${encodeURIComponent(String(projectId))}`;
}

async function copyToClipboard(value: string): Promise<void> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    window.isSecureContext
  ) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const textarea = document.createElement("textarea");

  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";

  document.body.appendChild(textarea);
  textarea.select();

  const successful = document.execCommand("copy");

  document.body.removeChild(textarea);

  if (!successful) {
    throw new Error("Unable to copy the link.");
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Unable to load QR image."));

    image.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("Unable to create the poster image."));
      }
    }, "image/png");
  });
}

export default function QRCodePage({
  project,
  onBack,
}: {
  project: ProjectData;
  onBack: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const shareUrl = getProjectShareUrl(project.id);

  const studentCount = Array.isArray(project.students)
    ? project.students.length
    : 0;
  const method = project.method?.trim().toLowerCase();
  const theme =
    method === "custom"
      ? {
          text: "text-amber-800",
          soft: "bg-yellow-50 border-yellow-100",
          pass: "bg-yellow-50 border-yellow-200 text-amber-900",
          gradient: "from-amber-700 via-yellow-700 to-yellow-900",
          glow: "bg-yellow-400/10",
          linkButton: "bg-amber-700 hover:bg-amber-800",
          hoverText: "hover:text-amber-800",
          focus: "group-hover:border-yellow-200 group-hover:bg-yellow-50",
        }
      : method === "primary"
        ? {
            text: "text-green-700",
            soft: "bg-green-50 border-green-100",
            pass: "bg-green-50 border-green-200 text-green-900",
            gradient: "from-green-700 via-green-800 to-green-950",
            glow: "bg-green-400/10",
            linkButton: "bg-green-700 hover:bg-green-800",
            hoverText: "hover:text-green-700",
            focus: "group-hover:border-green-200 group-hover:bg-green-50",
          }
        : {
            text: "text-blue-700",
            soft: "bg-blue-50 border-blue-100",
            pass: "bg-blue-50 border-blue-200 text-blue-900",
            gradient: "from-blue-700 via-blue-800 to-blue-950",
            glow: "bg-blue-400/10",
            linkButton: "bg-blue-600 hover:bg-blue-700",
            hoverText: "hover:text-blue-700",
            focus: "group-hover:border-blue-200 group-hover:bg-blue-50",
          };

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        clearTimeout(copyTimer.current);
      }

      if (downloadTimer.current) {
        clearTimeout(downloadTimer.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await copyToClipboard(shareUrl);

      setCopied(true);
      setCopyError("");

      if (copyTimer.current) {
        clearTimeout(copyTimer.current);
      }

      copyTimer.current = setTimeout(() => {
        setCopied(false);
        copyTimer.current = null;
      }, 2500);
    } catch (error) {
      console.error("Copy link error:", error);

      setCopied(false);
      setCopyError("Unable to copy the link. Please try again.");
    }
  };

  const handleDownload = async () => {
    if (downloading) return;

    setDownloading(true);
    setDownloadError("");

    let qrObjectUrl: string | null = null;
    let posterObjectUrl: string | null = null;

    try {
      // Find the QR element.
      // getElementById returns HTMLElement, so verify its actual type.
      const qrElement = document.getElementById(
        `project-qr-${project.id}`
      );

      if (!(qrElement instanceof SVGSVGElement)) {
        throw new Error("The QR code could not be found.");
      }

      // Clone the verified SVG element.
      const clonedElement = qrElement.cloneNode(true);

      // Verify the cloned element before using SVG methods.
      if (!(clonedElement instanceof SVGSVGElement)) {
        throw new Error("Unable to prepare the QR code.");
      }

      const svgClone = clonedElement;

      svgClone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      svgClone.setAttribute("width", "620");
      svgClone.setAttribute("height", "620");

      const svgString = new XMLSerializer().serializeToString(svgClone);

      const qrBlob = new Blob([svgString], {
        type: "image/svg+xml;charset=utf-8",
      });

      qrObjectUrl = URL.createObjectURL(qrBlob);

      const qrImage = await loadImage(qrObjectUrl);

      // A4-style portrait poster.
      const canvas = document.createElement("canvas");

      canvas.width = 794;
      canvas.height = 1123;

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("Unable to create the poster.");
      }

      // Plain white paper.
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Heading at the top.
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#172554";
      ctx.font = "bold 38px Arial, sans-serif";

      ctx.fillText("SCAN TO DOWNLOAD", 397, 125);
      ctx.fillText("REPORT CARD", 397, 180);

      // Large QR code centered on the page.
      const qrSize = 620;
      const qrX = (canvas.width - qrSize) / 2;
      const qrY = 300;

      ctx.drawImage(qrImage, qrX, qrY, qrSize, qrSize);

      const posterBlob = await canvasToBlob(canvas);

      posterObjectUrl = URL.createObjectURL(posterBlob);

      const link = document.createElement("a");

      link.href = posterObjectUrl;
      link.download = `easeway-report-card-qr-${project.id}.png`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const urlToRevoke = posterObjectUrl;

      posterObjectUrl = null;

      downloadTimer.current = setTimeout(() => {
        URL.revokeObjectURL(urlToRevoke);
        downloadTimer.current = null;
      }, 3000);
    } catch (error) {
      console.error("QR poster download failed:", error);

      setDownloadError(
        error instanceof Error
          ? error.message
          : "Unable to download the QR poster. Please try again."
      );
    } finally {
      if (qrObjectUrl) {
        URL.revokeObjectURL(qrObjectUrl);
      }

      if (posterObjectUrl) {
        URL.revokeObjectURL(posterObjectUrl);
      }

      setDownloading(false);
    }
  };

  return (
    <div className="w-full space-y-7">
      <div className="flex flex-col gap-5">
        <button
          type="button"
          onClick={onBack}
          className={`group inline-flex w-fit items-center gap-2 text-sm font-semibold text-gray-500 transition-colors ${theme.hoverText} cursor-pointer`}
        >
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white transition-colors ${theme.focus}`}>
            <ArrowLeft size={17} />
          </span>
          Back to project selection
        </button>

        <div>
          <div className={`mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${theme.text} ${theme.soft}`}>
            <QrCode size={14} />
            PROJECT QR GENERATOR
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
            Share your project
          </h1>

          <p className="text-sm sm:text-base text-gray-500 mt-2 max-w-2xl leading-relaxed">
            Anyone with this QR code or sharing link can open your
            project&apos;s sharing page.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-6 items-stretch">
        {/* QR CODE PREVIEW */}
        <div className={`relative flex min-h-[430px] flex-col items-center justify-center overflow-hidden rounded-3xl bg-gradient-to-br p-6 sm:p-8 ${theme.gradient}`}>
          <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/5 pointer-events-none" />
          <div className={`pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full ${theme.glow}`} />

          <div className="relative z-10 text-center">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-100 bg-white/10 border border-white/10 rounded-full px-3 py-1.5 mb-6">
              <QrCode size={14} />
              Ready to scan
            </div>

            <div className="mx-auto w-fit bg-white rounded-3xl p-4 sm:p-5 shadow-2xl shadow-black/20">
              <QRCodeSVG
                id={`project-qr-${project.id}`}
                value={shareUrl}
                size={280}
                level="H"
                includeMargin
                bgColor="#ffffff"
                fgColor="#111827"
              />
            </div>

            <h2 className="text-white text-lg font-bold mt-6">
              Scan to open project
            </h2>

            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-white/80">
              Open your phone camera and point it at this QR code.
            </p>
          </div>
        </div>

        {/* PROJECT INFORMATION */}
        <div className={`flex flex-col rounded-3xl border bg-white p-5 sm:p-7 ${theme.soft}`}>
          <div className="flex items-start gap-4">
            {project.school_data?.logo_image ? (
              <img
                src={project.school_data.logo_image}
                alt="School logo"
                className="w-14 h-14 rounded-2xl object-cover border border-gray-200 bg-gray-50 shrink-0"
              />
            ) : (
              <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${theme.soft}`}>
                <School size={25} className={theme.text} />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Selected project
              </p>

              <h2 className="text-lg sm:text-xl font-bold text-gray-900 mt-1 break-words">
                {project.header || "Untitled Project"}
              </h2>

              <p className="text-sm text-gray-500 mt-1">
                {project.school_data?.school_name || "School not specified"}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-gray-100 bg-gray-50/80 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
              Class
            </p>
            <p className="mt-1 break-words text-sm font-semibold text-gray-800">
              {project.description || "Class not specified"}
            </p>
            {project.class_text === true && (
              <span className="mt-2 inline-flex rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-gray-600 ring-1 ring-gray-200">
                Class-text marks included
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-gray-400">
                <Users size={16} />
                <span className="text-xs font-medium">Students</span>
              </div>

              <p className="text-xl font-bold text-gray-900 mt-2">
                {studentCount}
              </p>
            </div>

            <div className="bg-gray-50 border border-gray-100 rounded-2xl p-4">
              <div className="flex items-center gap-2 text-gray-400">
                <GraduationCap size={17} />
                <span className="text-xs font-medium">Method</span>
              </div>

              <p className="text-base font-bold text-gray-900 mt-2">
                {project.method || "Unknown"}
              </p>
            </div>

            <div className={`rounded-2xl border p-4 ${theme.pass}`}>
              <div className="flex items-center gap-2 opacity-70">
                <GraduationCap size={17} />
                <span className="text-xs font-semibold">Pass mark</span>
              </div>
              <p className="mt-2 text-2xl font-extrabold tabular-nums">
                {project.passMark ?? 0}
              </p>
            </div>
          </div>

          <div className="border-t border-gray-100 my-7" />

          <div>
            <div className="flex items-center gap-2 mb-3">
              <Link2 size={17} className={theme.text} />

              <h3 className="text-sm font-bold text-gray-900">
                Project sharing link
              </h3>
            </div>

            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Copy this link and share it with anyone who needs to access
              this project.
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 min-w-0 flex items-center px-3 bg-gray-50 border border-gray-200 rounded-xl">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(event) => event.target.select()}
                  aria-label="Project sharing link"
                  className="w-full min-w-0 py-3 bg-transparent outline-none text-xs text-gray-600"
                />
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className={`shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  copied
                    ? "bg-green-600 text-white"
                    : `${theme.linkButton} text-white`
                }`}
              >
                {copied ? (
                  <>
                    <Check size={16} />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={16} />
                    Copy link
                  </>
                )}
              </button>
            </div>

            {copyError && (
              <p role="alert" className="text-xs text-red-600 mt-2">
                {copyError}
              </p>
            )}
          </div>

          <div className="mt-auto pt-7">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl border border-gray-200 bg-white text-gray-700 text-sm font-semibold hover:bg-gray-50 hover:border-gray-300 disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {downloading ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Preparing download...
                </>
              ) : (
                <>
                  <QrCode size={17} />
                  Download QR Poster
                </>
              )}
            </button>

            {downloadError && (
              <p role="alert" className="text-xs text-red-600 text-center mt-3">
                {downloadError}
              </p>
            )}

            <p className="text-[11px] text-gray-400 text-center mt-3">
              Downloads a printable poster with a large QR code.
            </p>
          </div>
        </div>
      </div>

      <div className={`flex items-start gap-3 rounded-2xl border p-4 sm:p-5 ${theme.soft}`}>
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white ${theme.text}`}>
          <Sparkles size={18} />
        </div>

        <div>
          <h3 className={`text-sm font-bold ${theme.text}`}>
            Easy project sharing
          </h3>

          <p className="mt-1 text-xs leading-relaxed text-gray-600 sm:text-sm">
            You can download it, print it, or share the link.
          </p>
        </div>
      </div>
    </div>
  );
}