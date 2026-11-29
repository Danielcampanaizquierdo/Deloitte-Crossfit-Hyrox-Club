/** A photo or video of a training session or club event, stored in the
 * object bucket (Backblaze B2). Only this record lives in Deno KV; the file
 * itself never does. */
/** What a file is attached to: a WOD, an event or a competition result. */
export interface MediaTarget {
  type: "wod" | "event" | "result";
  id: string;
  /** Name shown on the file, copied when it is uploaded. */
  label: string;
}

export interface Media {
  id: string;
  kind: "photo" | "video";
  /** Object key inside the bucket. */
  key: string;
  contentType: string;
  /** Size in bytes, confirmed against the bucket after the upload. */
  size: number;
  caption: string;
  /** Optional link to the WOD, event or result it belongs to. */
  target?: MediaTarget;
  /** Always taken from the session, never from the request body. */
  uploaderId: string;
  uploaderName: string;
  /** The uploader confirmed everyone identifiable in it agreed to be shared. */
  consent: boolean;
  /** True once the file is confirmed to exist in the bucket. */
  uploaded: boolean;
  /** Visible to the club only after an administrator approves it. */
  approved: boolean;
  createdAt: string;
}

export const MEDIA_LIMITS = {
  photoBytes: 8 * 1024 * 1024,
  videoBytes: 50 * 1024 * 1024,
  captionLength: 140,
};

export const MEDIA_TYPES: Record<string, { kind: Media["kind"]; ext: string }> =
  {
    "image/jpeg": { kind: "photo", ext: "jpg" },
    "image/png": { kind: "photo", ext: "png" },
    "image/webp": { kind: "photo", ext: "webp" },
    "video/mp4": { kind: "video", ext: "mp4" },
    "video/quicktime": { kind: "video", ext: "mov" },
  };
