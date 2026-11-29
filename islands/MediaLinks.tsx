/** @jsx h */
/** @jsxFrag Fragment */
import { h } from "preact";
import { emit, goToTab, OPEN_UPLOAD, SHOW_MEDIA } from "../lib/bus.ts";

interface Props {
  type: "wod" | "event" | "result";
  id: string;
  /** Name of the WOD, event or result, shown as the gallery filter. */
  label: string;
}

/** Two small buttons for a card: see its photos, or add one to it. Both hand
 * over to the gallery, which owns the upload form and the filter. */
export default function MediaLinks({ type, id, label }: Props) {
  const target = { type, id, label };
  return (
    <div class="media-links">
      <button
        type="button"
        class="btn dark btn-sm"
        onClick={() => {
          goToTab("gallery");
          emit(SHOW_MEDIA, target);
        }}
      >
        Ver fotos
      </button>
      <button
        type="button"
        class="btn ghost btn-sm"
        onClick={() => {
          goToTab("gallery");
          emit(OPEN_UPLOAD, target);
        }}
      >
        Subir foto
      </button>
    </div>
  );
}
