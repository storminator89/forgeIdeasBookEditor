import path from "node:path";

export const images = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
} as const;

// Uploads live in writable runtime storage, outside the standalone bundle.
export function uploadsDir() {
  return process.env.UPLOAD_DIR || path.join(process.cwd(), "public", "uploads");
}

export function imageExtension(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return ".png";
  if (bytes.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return ".jpg";
  if (/^GIF8[79]a$/.test(bytes.toString("latin1", 0, 6))) return ".gif";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return ".webp";
  return null;
}
