/** @jsx h */
/** @jsxFrag Fragment */
import { h } from "preact";

interface Props {
  name: string;
  /** Member id whose photo to show. Omit when the member has no photo: the
   * initial is drawn instead, without a request that would only 404. */
  photoId?: string;
  size?: "sm" | "md" | "lg";
}

/** Round profile photo with an initial as the fallback. */
export default function Avatar({ name, photoId, size = "md" }: Props) {
  return (
    <span class={`pic pic-${size}`} aria-hidden="true">
      {photoId
        ? (
          <img
            src={`/api/members/${encodeURIComponent(photoId)}/avatar`}
            alt=""
            loading="lazy"
            decoding="async"
          />
        )
        : <span>{name.trim().charAt(0).toUpperCase() || "?"}</span>}
    </span>
  );
}
