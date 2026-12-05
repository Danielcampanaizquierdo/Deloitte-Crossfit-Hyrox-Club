/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { toast } from "../lib/toast.ts";

interface Props {
  /** Used for the initial shown while there is no photo. */
  name: string;
  /** Current photo as a data URI, or "" for none. */
  value: string;
  onChange: (dataUri: string) => void;
}

/** Side of the circular frame on screen, in CSS pixels. */
const FRAME = 240;
/** Largest zoom on top of "just covers the frame". */
const MAX_ZOOM = 3;
/** Stored photos stay well under the 60 KB the API accepts. */
const BUDGET = 52_000;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo procesar la imagen."));
    img.src = src;
  });
}

/** Round photo slot with an adjuster: after choosing a picture the person can
 * drag it and zoom until the face sits right inside the circle. The result is
 * cropped to a small square JPEG in the browser. A data: URI is used for the
 * source because the site's CSP blocks blob: images. */
export default function AvatarPicker({ name, value, onChange }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(
    null,
  );

  // Size of the image on screen for a given zoom: it always covers the frame.
  const drawSize = (img: HTMLImageElement, z: number) => {
    const base = Math.max(FRAME / img.width, FRAME / img.height);
    return { w: img.width * base * z, h: img.height * base * z };
  };

  const clamp = (
    img: HTMLImageElement,
    z: number,
    o: { x: number; y: number },
  ) => {
    const { w, h } = drawSize(img, z);
    const mx = Math.max(0, (w - FRAME) / 2);
    const my = Math.max(0, (h - FRAME) / 2);
    return {
      x: Math.min(mx, Math.max(-mx, o.x)),
      y: Math.min(my, Math.max(-my, o.y)),
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = FRAME * ratio;
    canvas.height = FRAME * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { w, h } = drawSize(image, zoom);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      (FRAME / 2 - w / 2 + offset.x) * ratio,
      (FRAME / 2 - h / 2 + offset.y) * ratio,
      w * ratio,
      h * ratio,
    );
  }, [image, zoom, offset]);

  const pick = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Selecciona un archivo de imagen.", "error");
      input.value = "";
      return;
    }
    setBusy(true);
    try {
      const img = await loadImage(await readAsDataUrl(file));
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setImage(img);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "No se pudo cargar la foto.",
        "error",
      );
    } finally {
      setBusy(false);
      input.value = "";
    }
  };

  const apply = () => {
    if (!image) return;
    const { w, h } = drawSize(image, zoom);
    for (const size of [320, 256, 192]) {
      const k = size / FRAME;
      const out = document.createElement("canvas");
      out.width = size;
      out.height = size;
      const ctx = out.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#0b0b0b";
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(
        image,
        (FRAME / 2 - w / 2 + offset.x) * k,
        (FRAME / 2 - h / 2 + offset.y) * k,
        w * k,
        h * k,
      );
      for (const q of [0.85, 0.75, 0.65, 0.5]) {
        const uri = out.toDataURL("image/jpeg", q);
        if (uri.length <= BUDGET) {
          onChange(uri);
          setImage(null);
          return;
        }
      }
    }
    toast("La foto es demasiado pesada, prueba con otra.", "error");
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!image) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !image) return;
    setOffset(
      clamp(image, zoom, {
        x: d.ox + (e.clientX - d.x),
        y: d.oy + (e.clientY - d.y),
      }),
    );
  };
  const endDrag = () => {
    drag.current = null;
  };

  const onZoom = (e: Event) => {
    if (!image) return;
    const z = Number((e.target as HTMLInputElement).value);
    setZoom(z);
    setOffset((o) => clamp(image, z, o));
  };

  // Adjusting: the circle with the picture, a zoom slider and two buttons.
  if (image) {
    return (
      <div class="avatar-crop" role="group" aria-label="Ajustar foto">
        <p class="avatar-crop-hint">Arrastra y haz zoom hasta encajar tu cara</p>
        <div
          class="avatar-crop-frame"
          style={`width:${FRAME}px;height:${FRAME}px`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <canvas
            ref={canvasRef}
            style={`width:${FRAME}px;height:${FRAME}px`}
            aria-hidden="true"
          />
        </div>
        <label class="avatar-crop-zoom">
          <span>Zoom</span>
          <input
            type="range"
            min="1"
            max={MAX_ZOOM}
            step="0.01"
            value={zoom}
            onInput={onZoom}
            aria-label="Zoom de la foto"
          />
        </label>
        <div class="avatar-crop-actions">
          <button
            type="button"
            class="btn dark"
            onClick={() => setImage(null)}
          >
            Cancelar
          </button>
          <button type="button" class="btn green" onClick={apply}>
            Usar foto
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="avatar-picker">
      <label class="avatar-slot">
        <span class="pic pic-xl" aria-hidden="true">
          {value
            ? <img src={value} alt="" />
            : <span>{name.trim().charAt(0).toUpperCase() || "+"}</span>}
        </span>
        <span class="avatar-cam" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />
          </svg>
        </span>
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={pick}
          aria-label="Elegir foto de perfil"
        />
      </label>
      <div class="avatar-copy">
        <b>
          Foto de perfil <em>(opcional)</em>
        </b>
        <small>
          {busy
            ? "Cargando imagen…"
            : value
            ? "Así te verá el club en los rankings."
            : "Para que el club te reconozca en los rankings."}
        </small>
        {value && (
          <button type="button" class="linkbtn" onClick={() => onChange("")}>
            Quitar foto
          </button>
        )}
      </div>
    </div>
  );
}
