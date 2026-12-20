import { supabase } from "@/lib/supabase-client";

export type CloudinaryImageCategory = "school-logo" | "student-profile";

type UploadResponse = {
  url?: unknown;
  error?: unknown;
};

function isUploadResponse(value: unknown): value is UploadResponse {
  return typeof value === "object" && value !== null;
}

export async function uploadImageToCloudinary(
  file: File,
  category: CloudinaryImageCategory
) {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;
  if (!session?.access_token) {
    throw new Error("Please log in before uploading an image.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("category", category);

  const response = await fetch("/api/upload-image", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
    body: formData,
  });
  const payload: unknown = await response.json();

  if (!isUploadResponse(payload)) {
    throw new Error("The image upload service returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      typeof payload.error === "string"
        ? payload.error
        : "Unable to upload the image. Please try again."
    );
  }

  if (typeof payload.url !== "string" || !payload.url.trim()) {
    throw new Error("The image upload completed without returning a URL.");
  }

  return payload.url;
}
