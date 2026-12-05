/** @jsx h */
/** @jsxFrag Fragment */
import { Fragment, h } from "preact";
import { useEffect, useState } from "preact/hooks";
import Modal from "../components/Modal.tsx";
import { toast } from "../lib/toast.ts";
import { compressToBlob } from "../lib/imageCompress.ts";
import { on, OPEN_UPLOAD, SHOW_MEDIA } from "../lib/bus.ts";

interface Target {
  type: "wod" | "event" | "result";
  id: string;
  label: string;
}

const TARGET_LABEL: Record<Target["type"], string> = {
  wod: "WOD",
  event: "Evento",
  result: "Resultado",
};

interface Item {
  target: Target | null;
  id: string;
  kind: "photo" | "video";
  caption: string;
  uploaderName: string;
  createdAt: string;
  approved: boolean;
  mine: boolean;
  url: string;
}

interface Props {
  isAdmin: boolean;
  member: { id: string; name: string } | null;
}

const VIDEO_TYPES = ["video/mp4", "video/quicktime"];

/** Photo and video gallery of trainings and events. Files live in the bucket;
 * this island only talks to /api/media. */
export default function GallerySection({ isAdmin, member }: Props) {
  const [items, setItems] = useState<Item[]>([]);
  const [pending, setPending] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  // Upload preset and gallery filter set from a WOD, event or result card.
  const [uploadTarget, setUploadTarget] = useState<Target | null>(null);
  const [filter, setFilter] = useState<Target | null>(null);
  // Photo being previewed full screen, with the list it can move through.
  const [viewer, setViewer] = useState<{ list: Item[]; index: number } | null>(
    null,
  );

  const canUpload = isAdmin || member !== null;

  const load = async () => {
    try {
      const [list, queue] = await Promise.all([
        fetch("/api/media").then((r) => r.ok ? r.json() : []),
        isAdmin
          ? fetch("/api/media/pending").then((r) => r.ok ? r.json() : [])
          : Promise.resolve([]),
      ]);
      setItems(list);
      setPending(queue);
    } catch {
      toast("No se pudo cargar la galería.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() =>
    on<Target>(OPEN_UPLOAD, (target) => {
      if (!canUpload) {
        toast("Inicia sesión para subir fotos.", "info");
        return;
      }
      setUploadTarget(target);
      setUploading(true);
    }), [canUpload]);
  useEffect(() => on<Target>(SHOW_MEDIA, (target) => setFilter(target)), []);

  const shown = filter
    ? items.filter((i) =>
      i.target?.type === filter.type && i.target.id === filter.id
    )
    : items;

  const approve = async (item: Item) => {
    const res = await fetch(`/api/media/${item.id}/approve`, { method: "POST" });
    if (res.ok) {
      toast("Publicado en la galería.", "success");
      load();
    } else toast("No se pudo aprobar.", "error");
  };

  const remove = async (item: Item) => {
    if (!globalThis.confirm("¿Eliminar este archivo para siempre?")) return;
    const res = await fetch(`/api/media/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Archivo eliminado.", "success");
      load();
    } else toast("No se pudo eliminar.", "error");
  };

  const openPhoto = (item: Item, review: boolean) => {
    const list = (review ? pending : shown).filter((i) => i.kind === "photo");
    setViewer({ list, index: Math.max(0, list.findIndex((i) => i.id === item.id)) });
  };

  const tile = (item: Item, review = false) => (
    <article key={item.id} class="media-card">
      <div class="media-frame">
        {item.kind === "photo"
          ? (
            <button
              type="button"
              class="media-open"
              aria-label="Ver foto a pantalla completa"
              onClick={() => openPhoto(item, review)}
            >
              <img
                src={item.url}
                alt={item.caption || "Foto del club"}
                loading="lazy"
              />
            </button>
          )
          : <video src={item.url} controls preload="metadata" playsInline />}
        {!item.approved && !review && (
          <span class="media-flag">Pendiente de aprobación</span>
        )}
      </div>
      <div class="media-meta">
        <div>
          {item.caption && <p class="media-caption">{item.caption}</p>}
          {item.target && (
            <span class="media-target">
              {TARGET_LABEL[item.target.type]} · {item.target.label}
            </span>
          )}
          <small>{item.uploaderName}</small>
        </div>
        <div class="media-actions">
          {review
            ? (
              <button
                type="button"
                class="btn green btn-sm"
                onClick={() => approve(item)}
              >
                Aprobar
              </button>
            )
            : item.approved && (
              <a class="btn dark btn-sm" href={`/api/media/${item.id}`}>
                Descargar
              </a>
            )}
          {(isAdmin || item.mine) && (
            <button
              type="button"
              class="btn ghost btn-sm"
              onClick={() => remove(item)}
            >
              {review ? "Rechazar" : "Eliminar"}
            </button>
          )}
        </div>
      </div>
    </article>
  );

  return (
    <Fragment>
      <div class="section-head">
        <div>
          <span class="kicker">Entrenos y eventos</span>
          <h2>Galería</h2>
          <p class="section-sub">
            Fotos y vídeos del club. Descárgalos o comparte los tuyos.
          </p>
        </div>
        {canUpload && (
          <button
            type="button"
            class="btn green"
            onClick={() => setUploading(true)}
          >
            Subir
          </button>
        )}
      </div>

      {isAdmin && pending.length > 0 && (
        <div class="media-review">
          <span class="kicker">Pendientes de revisar · {pending.length}</span>
          <div class="media-grid">{pending.map((i) => tile(i, true))}</div>
        </div>
      )}

      {filter && (
        <div class="media-filter">
          <span>
            {TARGET_LABEL[filter.type]} · {filter.label}
          </span>
          <button type="button" class="linkbtn" onClick={() => setFilter(null)}>
            Ver toda la galería
          </button>
        </div>
      )}

      {loading
        ? <p class="section-sub">Cargando…</p>
        : shown.length === 0
        ? (
          <div class="empty-state">
            <h3>Todavía no hay fotos</h3>
            <p class="muted">
              {canUpload
                ? filter
                  ? "Todavía no hay fotos de esto. Sube la primera."
                  : "Sube la primera foto o vídeo de un entreno."
                : "Cuando el club suba fotos, aparecerán aquí."}
            </p>
            {canUpload && (
              <button
                type="button"
                class="btn green"
                onClick={() => setUploading(true)}
              >
                Subir la primera
              </button>
            )}
          </div>
        )
        : <div class="media-grid">{shown.map((i) => tile(i))}</div>}

      {viewer && viewer.list.length > 0 && (
        <Lightbox
          list={viewer.list}
          index={viewer.index}
          onMove={(index) => setViewer({ list: viewer.list, index })}
          onClose={() => setViewer(null)}
        />
      )}

      {uploading && (
        <UploadModal
          isAdmin={isAdmin}
          target={uploadTarget}
          onClose={() => {
            setUploading(false);
            setUploadTarget(null);
          }}
          onDone={() => {
            setUploading(false);
            setUploadTarget(null);
            load();
          }}
        />
      )}
    </Fragment>
  );
}

function UploadModal(
  { isAdmin, target, onClose, onDone }: {
    isAdmin: boolean;
    target: Target | null;
    onClose: () => void;
    onDone: () => void;
  },
) {
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  const uploadOne = async (file: File) => {
    const isVideo = VIDEO_TYPES.includes(file.type);
    const body: Blob = isVideo ? file : await compressToBlob(file);
    const contentType = isVideo ? file.type : "image/jpeg";

    const start = await fetch("/api/media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contentType,
        size: body.size,
        caption: caption.trim(),
        consent: true,
        ...(target ? { targetType: target.type, targetId: target.id } : {}),
      }),
    });
    const data = await start.json().catch(() => ({}));
    if (!start.ok) throw new Error(data.error ?? "No se pudo iniciar la subida.");

    const put = await fetch(data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": contentType },
      body,
    });
    if (!put.ok) throw new Error("No se pudo enviar el archivo al almacén.");

    const done = await fetch(`/api/media/${data.id}/confirm`, { method: "POST" });
    if (!done.ok) {
      const err = await done.json().catch(() => ({}));
      throw new Error(err.error ?? "No se pudo confirmar el archivo.");
    }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (files.length === 0) {
      toast("Elige al menos una foto o vídeo.", "error");
      return;
    }
    if (!consent) {
      toast("Confirma el consentimiento para continuar.", "error");
      return;
    }
    setBusy(true);
    let ok = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress(`Subiendo ${i + 1} de ${files.length}…`);
        await uploadOne(files[i]);
        ok++;
      }
      toast(
        isAdmin
          ? "Publicado en la galería."
          : "Subido. Aparecerá cuando un administrador lo apruebe.",
        "success",
      );
      onDone();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error al subir.", "error");
      if (ok > 0) onDone();
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <Modal
      open
      title="Subir a la galería"
      subtitle={target
        ? `Para: ${TARGET_LABEL[target.type]} · ${target.label}`
        : "Fotos (JPG, PNG, WebP) o vídeos de hasta 50 MB"}
      onClose={onClose}
    >
      <form class="form" onSubmit={submit}>
        <label class="field">
          <span>Archivos</span>
          <input
            class="input"
            type="file"
            multiple
            accept="image/*,video/mp4,video/quicktime"
            onChange={(e) =>
              setFiles(Array.from((e.target as HTMLInputElement).files ?? []))}
          />
        </label>
        <label class="field">
          <span>Descripción (opcional)</span>
          <input
            class="input"
            type="text"
            maxLength={140}
            placeholder="Ej: WOD del sábado"
            value={caption}
            onInput={(e) => setCaption((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent((e.target as HTMLInputElement).checked)}
          />
          <span>
            Confirmo que las personas que se reconocen en estos archivos han
            dado su consentimiento para compartirlos con el club.
          </span>
        </label>
        <button class="btn green" type="submit" disabled={busy}>
          {busy ? progress || "Subiendo…" : "Subir"}
        </button>
      </form>
    </Modal>
  );
}

/** Full-screen photo preview. Esc closes, arrow keys or a swipe move between
 * photos, and tapping outside the picture closes it. */
function Lightbox(
  { list, index, onMove, onClose }: {
    list: Item[];
    index: number;
    onMove: (index: number) => void;
    onClose: () => void;
  },
) {
  const item = list[index];
  const go = (step: number) =>
    onMove((index + step + list.length) % list.length);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && list.length > 1) go(-1);
      else if (e.key === "ArrowRight" && list.length > 1) go(1);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [index, list.length]);

  let startX = 0;

  return (
    <div
      class="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa de la foto"
      onClick={onClose}
      onTouchStart={(e) => {
        startX = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) > 50 && list.length > 1) go(dx < 0 ? 1 : -1);
      }}
    >
      <button
        type="button"
        class="lightbox-btn lightbox-close"
        aria-label="Cerrar"
        onClick={onClose}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {list.length > 1 && (
        <button
          type="button"
          class="lightbox-btn lightbox-prev"
          aria-label="Foto anterior"
          onClick={(e) => {
            e.stopPropagation();
            go(-1);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      {list.length > 1 && (
        <button
          type="button"
          class="lightbox-btn lightbox-next"
          aria-label="Foto siguiente"
          onClick={(e) => {
            e.stopPropagation();
            go(1);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}
      <figure class="lightbox-figure" onClick={(e) => e.stopPropagation()}>
        <img src={item.url} alt={item.caption || "Foto del club"} />
        <figcaption>
          <div>
            {item.target && (
              <span class="media-target">
                {TARGET_LABEL[item.target.type]} · {item.target.label}
              </span>
            )}
            {item.caption && <p class="media-caption">{item.caption}</p>}
            <small>
              {item.uploaderName}
              {list.length > 1 ? ` · ${index + 1} / ${list.length}` : ""}
            </small>
          </div>
          {item.approved && (
            <a class="btn green btn-sm" href={`/api/media/${item.id}`}>
              Descargar
            </a>
          )}
        </figcaption>
      </figure>
    </div>
  );
}
