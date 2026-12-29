import { v2 as cloudinary } from "cloudinary";
import { supabase } from "@/lib/supabase-client";
import { getSupabaseErrorMessage } from "@/lib/supabaseErrors";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_SIZE_BYTES = MAX_FILE_SIZE_BYTES + 64 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

type ImageCategory = "school-logo" | "student-profile";

function configureCloudinary() {
  const currentConfig = cloudinary.config();

  if (
    currentConfig.cloud_name &&
    currentConfig.api_key &&
    currentConfig.api_secret
  ) {
    return;
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  const configured = cloudinary.config();

  if (
    !configured.cloud_name ||
    !configured.api_key ||
    !configured.api_secret
  ) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_URL or the Cloudinary credentials."
    );
  }
}

function uploadImage(
  buffer: Buffer,
  category: ImageCategory,
  userId: string
) {
  const folderName =
    category === "school-logo" ? "school-logos" : "student-profiles";
  const folder = `easeway/${userId}/${folderName}`;

  return new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        allowed_formats: ["png", "jpg", "jpeg", "webp", "gif"],
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }

        if (!result?.public_id) {
          reject(new Error("Cloudinary did not return an image public ID."));
          return;
        }

        resolve(
          cloudinary.url(result.public_id, {
            secure: true,
            fetch_format: "auto",
            quality: "auto",
          })
        );
      }
    );

    stream.end(buffer);
  });
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!accessToken) {
    return Response.json({ error: "Please log in before uploading an image." }, {
      status: 401,
    });
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser(accessToken);

  if (authError || !authData.user) {
    return Response.json({ error: "Your session is invalid or has expired." }, {
      status: 401,
    });
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_REQUEST_SIZE_BYTES
  ) {
    return Response.json({ error: "Image size must not exceed 5MB." }, {
      status: 413,
    });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "The image upload form is invalid." }, {
      status: 400,
    });
  }

  const file = formData.get("file");
  const category = formData.get("category");

  if (!(file instanceof File)) {
    return Response.json({ error: "Select an image to upload." }, {
      status: 400,
    });
  }

  if (category !== "school-logo" && category !== "student-profile") {
    return Response.json({ error: "The image category is invalid." }, {
      status: 400,
    });
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
    return Response.json(
      { error: "Upload a PNG, JPEG, WEBP, or GIF image." },
      { status: 415 }
    );
  }

  if (file.size === 0 || file.size > MAX_FILE_SIZE_BYTES) {
    return Response.json({ error: "Image size must not exceed 5MB." }, {
      status: 413,
    });
  }

  try {
    configureCloudinary();
    const imageUrl = await uploadImage(
      Buffer.from(await file.arrayBuffer()),
      category,
      authData.user.id
    );

    return Response.json({ url: imageUrl });
  } catch (error) {
    console.error("Cloudinary image upload failed:", error);

    return Response.json(
      {
        error: getSupabaseErrorMessage(
          error,
          "We couldn't upload the image right now. Please check your internet connection and try again."
        ),
      },
      { status: 500 }
    );
  }
}