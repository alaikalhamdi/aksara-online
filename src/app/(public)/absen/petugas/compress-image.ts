"use client";

import {
  ALLOWED_IMAGE_TYPES,
  MAX_UPLOAD_BYTES,
  isAllowedImageType,
  type AllowedImageType,
} from "@/lib/shifts";

const MAX_EDGE_PX = 1600;
const QUALITY_HIGH = 0.78;
const QUALITY_MED = 0.62;
const QUALITY_LOW = 0.48;
const SOFT_LIMIT_MED = 450 * 1024;
const SOFT_LIMIT_LOW = 700 * 1024;

export type CompressedPhoto = {
  id: string;
  blob: Blob;
  contentType: AllowedImageType;
  previewUrl: string;
  sizeBytes: number;
  originalName: string;
};

function makeLocalId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

type DecodedImage = {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
};

async function decodeImage(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement fallback.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl;
    });

    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal mengompres gambar."));
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Resize and compress a shift photo in the browser so uploads stay fast over
 * mobile data and well below the private Storage bucket's 5 MB limit.
 */
export async function compressShiftPhoto(file: File): Promise<CompressedPhoto> {
  let decoded: DecodedImage | null = null;

  try {
    decoded = await decodeImage(file);
  } catch {
    if (isAllowedImageType(file.type) && file.size <= MAX_UPLOAD_BYTES) {
      return {
        id: makeLocalId(),
        blob: file,
        contentType: file.type,
        previewUrl: URL.createObjectURL(file),
        sizeBytes: file.size,
        originalName: file.name,
      };
    }
    throw new Error(
      `Format foto "${file.name}" tidak didukung di browser ini. Gunakan foto JPG, PNG, atau WebP (maks. 5 MB).`,
    );
  }

  try {
    const longest = Math.max(decoded.width, decoded.height);
    if (!longest) {
      throw new Error(`Foto "${file.name}" tidak bisa dibaca.`);
    }

    const scale = longest > MAX_EDGE_PX ? MAX_EDGE_PX / longest : 1;
    const targetWidth = Math.max(1, Math.round(decoded.width * scale));
    const targetHeight = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Browser tidak mendukung pemrosesan gambar.");
    }

    // Fill white before drawing in case a PNG/WebP has transparent pixels.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    decoded.draw(ctx, targetWidth, targetHeight);

    let blob = await canvasToJpegBlob(canvas, QUALITY_HIGH);
    if (blob.size > SOFT_LIMIT_MED) {
      blob = await canvasToJpegBlob(canvas, QUALITY_MED);
    }
    if (blob.size > SOFT_LIMIT_LOW) {
      blob = await canvasToJpegBlob(canvas, QUALITY_LOW);
    }

    if (blob.size > MAX_UPLOAD_BYTES) {
      throw new Error(
        `Ukuran foto "${file.name}" masih terlalu besar setelah dikompres (maks. 5 MB).`,
      );
    }

    // Ensure contentType stays aligned with ALLOWED_IMAGE_TYPES.
    const contentType: AllowedImageType = ALLOWED_IMAGE_TYPES[0];
    return {
      id: makeLocalId(),
      blob,
      contentType,
      previewUrl: URL.createObjectURL(blob),
      sizeBytes: blob.size,
      originalName: file.name,
    };
  } finally {
    decoded.cleanup();
  }
}
