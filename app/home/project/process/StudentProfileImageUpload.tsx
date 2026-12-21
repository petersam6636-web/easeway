"use client";

import { useEffect, useRef, useState } from "react";
import type { DragEvent, PointerEvent } from "react";
import { createPortal } from "react-dom";
import { ImagePlus, LoaderCircle, RefreshCw, X } from "lucide-react";

interface StudentProfileImageUploadProps {
  value: string;
  onUpload: (file: File) => Promise<void>;
  onRemove: () => void;
  isUploading: boolean;
  uploadError: string;
  imageLabel?: string;
}

const CROP_SIZE = 288;
const OUTPUT_SIZE = 512;

export default function StudentProfileImageUpload({
  value,
  onUpload,
  onRemove,
  isUploading,
  uploadError,
  imageLabel = "Student Profile Image",
}: StudentProfileImageUploadProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [error, setError] = useState("");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  const closeEditor = () => {
    setSourceUrl("");
    setSourceFile(null);
    setImageSize({ width: 0, height: 0 });
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setError("");
  };

  const openEditor = (file?: File) => {
    if (!file || isUploading || isSaving) return;

    setError("");

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Image size must not exceed 5MB.");
      return;
    }

    setSourceFile(file);
    setSourceUrl(URL.createObjectURL(file));
    setImageSize({ width: 0, height: 0 });
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    openEditor(event.dataTransfer.files?.[0]);
  };

  const angleRadians = (rotation * Math.PI) / 180;
  const rotatedWidth =
    Math.abs(imageSize.width * Math.cos(angleRadians)) +
    Math.abs(imageSize.height * Math.sin(angleRadians));
  const rotatedHeight =
    Math.abs(imageSize.width * Math.sin(angleRadians)) +
    Math.abs(imageSize.height * Math.cos(angleRadians));
  const baseScale =
    rotatedWidth && rotatedHeight
      ? CROP_SIZE / Math.max(rotatedWidth, rotatedHeight)
      : 0;
  const renderedWidth = imageSize.width * baseScale * zoom;
  const renderedHeight = imageSize.height * baseScale * zoom;

  const clampOffset = (
    x: number,
    y: number,
    currentZoom = zoom,
    currentRotation = rotation
  ) => {
    const radians = (currentRotation * Math.PI) / 180;
    const currentRotatedWidth =
      Math.abs(imageSize.width * Math.cos(radians)) +
      Math.abs(imageSize.height * Math.sin(radians));
    const currentRotatedHeight =
      Math.abs(imageSize.width * Math.sin(radians)) +
      Math.abs(imageSize.height * Math.cos(radians));
    const scale =
      currentRotatedWidth && currentRotatedHeight
        ? (CROP_SIZE / Math.max(currentRotatedWidth, currentRotatedHeight)) *
          currentZoom
        : 0;
    const maxX = Math.max(0, (currentRotatedWidth * scale - CROP_SIZE) / 2);
    const maxY = Math.max(0, (currentRotatedHeight * scale - CROP_SIZE) / 2);

    return {
      x: Math.max(-maxX, Math.min(x, maxX)),
      y: Math.max(-maxY, Math.min(y, maxY)),
    };
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!imageSize.width || isSaving || isUploading) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    setOffset(
      clampOffset(
        start.offsetX + event.clientX - start.x,
        start.offsetY + event.clientY - start.y
      )
    );
  };

  const finishCrop = async () => {
    const image = imageRef.current;
    if (!image || !sourceFile || !imageSize.width || !imageSize.height) {
      setError("The selected image could not be loaded. Please choose another image.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Unable to prepare the cropped image.");

      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      const outputScale = OUTPUT_SIZE / CROP_SIZE;
      context.translate(
        OUTPUT_SIZE / 2 + offset.x * outputScale,
        OUTPUT_SIZE / 2 + offset.y * outputScale
      );
      context.rotate(angleRadians);
      context.scale(baseScale * zoom * outputScale, baseScale * zoom * outputScale);
      context.drawImage(
        image,
        -imageSize.width / 2,
        -imageSize.height / 2,
        imageSize.width,
        imageSize.height
      );

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) =>
            result
              ? resolve(result)
              : reject(new Error("Unable to create the cropped image.")),
          "image/jpeg",
          0.92
        );
      });

      const croppedFile = new File(
        [blob],
        `${sourceFile.name.replace(/\.[^.]+$/, "")}-cropped.jpg`,
        { type: "image/jpeg", lastModified: Date.now() }
      );
      await onUpload(croppedFile);
      closeEditor();
    } catch (cropError: unknown) {
      console.error("Student profile image crop error:", cropError);
      setError(
        cropError instanceof Error
          ? cropError.message
          : "Unable to crop the student image. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-sm font-semibold text-slate-700">
          {imageLabel}
          <span className="ml-1 font-normal text-slate-400">(Optional)</span>
        </label>

        {value && (
          <button
            type="button"
            onClick={onRemove}
            disabled={isUploading}
            className="flex cursor-pointer items-center gap-1 text-xs font-medium text-red-500 transition-colors hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X size={14} />
            Remove
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(event) => {
          openEditor(event.target.files?.[0]);
          event.target.value = "";
        }}
        disabled={isUploading || isSaving}
        className="hidden"
      />

      {value ? (
        <div className="group relative flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition-all duration-300 hover:border-blue-300 hover:shadow-md">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-100 bg-slate-50">
            <img
              src={value}
              alt={`${imageLabel} preview`}
              className="h-full w-full rounded-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-800">{imageLabel}</p>
            <p className="mt-1 text-xs text-slate-500">
              Your {imageLabel.toLowerCase()} is ready to use.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || isSaving}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-700 transition-colors hover:text-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={13} />
              Change image
            </button>
          </div>
        </div>
      ) : (
        <div
          onDragEnter={(event) => {
            event.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={(event) => {
            event.preventDefault();
            if (!event.currentTarget.contains(event.relatedTarget as Node)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={handleDrop}
          onClick={() => {
            if (!isUploading && !isSaving) fileInputRef.current?.click();
          }}
          onKeyDown={(event) => {
            if (
              !isUploading &&
              !isSaving &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={isUploading || isSaving ? -1 : 0}
          aria-label={`Upload ${imageLabel.toLowerCase()} by clicking or dragging an image here`}
          className={`group flex min-h-40 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-7 text-center outline-none transition-all duration-300 ease-out ${
            isUploading || isSaving
              ? "cursor-wait border-blue-300 bg-blue-50/50"
              : isDraggingFile
                ? "scale-[1.01] cursor-pointer border-blue-500 bg-blue-50 shadow-md"
                : "cursor-pointer border-slate-200 bg-slate-50/50 hover:-translate-y-0.5 hover:border-blue-400 hover:bg-blue-50/50 hover:shadow-sm focus-visible:border-blue-500"
          }`}
        >
          <div
            className={`mb-3 flex h-12 w-12 items-center justify-center rounded-xl transition-all duration-300 ${
              isUploading || isSaving || isDraggingFile
                ? "bg-blue-600 text-white"
                : "bg-blue-100 text-blue-700 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white"
            }`}
          >
            {isUploading || isSaving ? (
              <LoaderCircle size={23} className="animate-spin" />
            ) : (
              <ImagePlus size={23} strokeWidth={1.8} />
            )}
          </div>

          <p className="text-sm font-semibold text-slate-800">
            {isUploading
              ? `Uploading your ${imageLabel.toLowerCase()}...`
              : isSaving
                ? "Preparing your cropped image..."
                : isDraggingFile
                  ? `Drop your ${imageLabel.toLowerCase()} here`
                  : `Drag and drop your ${imageLabel.toLowerCase()}`}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {isUploading || isSaving
              ? "Please wait while we prepare your image."
              : isDraggingFile
                ? "Release to crop your image"
                : "or click anywhere here to browse and crop"}
          </p>
          {!isUploading && !isSaving && (
            <p className="mt-3 text-[11px] text-slate-400">
              PNG, JPG, JPEG, WEBP or GIF · Maximum 5MB
            </p>
          )}
        </div>
      )}

      {(error || uploadError) && (
        <p role="alert" className="text-xs font-medium text-red-500">
          {error || uploadError}
        </p>
      )}

      {sourceUrl &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex min-h-[100dvh] flex-col bg-white">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="student-image-crop-title"
              className="flex min-h-0 flex-1 flex-col"
            >
              <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-8">
                <div>
                  <h2
                    id="student-image-crop-title"
                    className="text-lg font-bold text-slate-900"
                  >
                    Adjust student photo
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    Drag to position, zoom, and rotate your photo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={isSaving}
                  aria-label="Close photo editor"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                >
                  <X size={20} />
                </button>
              </header>

              <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-4 py-5 sm:gap-7 sm:px-8">
                <div
                  className="relative h-72 w-72 shrink-0 touch-none cursor-grab overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 active:cursor-grabbing"
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => {
                    dragStartRef.current = null;
                  }}
                  onPointerCancel={() => {
                    dragStartRef.current = null;
                  }}
                  aria-label="Drag image to adjust crop"
                >
                  <img
                    ref={imageRef}
                    src={sourceUrl}
                    alt="Selected student photo"
                    draggable={false}
                    onLoad={(event) => {
                      setImageSize({
                        width: event.currentTarget.naturalWidth,
                        height: event.currentTarget.naturalHeight,
                      });
                      setError("");
                    }}
                    onError={() =>
                      setError("The selected image could not be loaded.")
                    }
                    className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
                    style={{
                      width: renderedWidth || CROP_SIZE,
                      height: renderedHeight || CROP_SIZE,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg)`,
                    }}
                  />
                </div>

                <div className="w-full max-w-xl space-y-4">
                  <div>
                    <label
                      htmlFor="student-profile-zoom"
                      className="flex items-center justify-between text-sm font-semibold text-slate-700"
                    >
                      Zoom
                      <span className="font-normal text-slate-500">
                        {zoom.toFixed(1)}x
                      </span>
                    </label>
                    <input
                      id="student-profile-zoom"
                      type="range"
                      min="1"
                      max="3"
                      step="0.01"
                      value={zoom}
                      onChange={(event) => {
                        const nextZoom = Number(event.target.value);
                        setZoom(nextZoom);
                        setOffset((current) =>
                          clampOffset(current.x, current.y, nextZoom)
                        );
                      }}
                      disabled={!imageSize.width || isSaving}
                      className="mt-2 w-full accent-blue-700"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-profile-rotation"
                      className="flex items-center justify-between text-sm font-semibold text-slate-700"
                    >
                      Angle
                      <span className="font-normal text-slate-500">
                        {rotation}&deg;
                      </span>
                    </label>
                    <input
                      id="student-profile-rotation"
                      type="range"
                      min="-180"
                      max="180"
                      step="1"
                      value={rotation}
                      onChange={(event) => {
                        const nextRotation = Number(event.target.value);
                        setRotation(nextRotation);
                        setOffset((current) =>
                          clampOffset(
                            current.x,
                            current.y,
                            zoom,
                            nextRotation
                          )
                        );
                      }}
                      disabled={!imageSize.width || isSaving}
                      className="mt-2 w-full accent-blue-700"
                    />
                  </div>

                  {error && (
                    <p role="alert" className="text-sm text-red-600">
                      {error}
                    </p>
                  )}
                </div>
              </main>

              <footer className="grid shrink-0 grid-cols-2 gap-3 border-t border-slate-200 bg-white px-4 py-3 sm:px-8">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={isSaving}
                  className="h-11 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={finishCrop}
                  disabled={!imageSize.width || isSaving || isUploading}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isSaving || isUploading ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    "Use photo"
                  )}
                </button>
              </footer>
            </section>
          </div>,
          document.body
        )}
    </div>
  );
}
