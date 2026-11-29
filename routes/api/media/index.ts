import { Handlers } from "$fresh/server.ts";
import { kv } from "../../../lib/kv.ts";
import { b2Config, presignUrl } from "../../../lib/b2.ts";
import { toView } from "../../../lib/mediaView.ts";
import {
  consumeRateLimit,
  rateLimitedResponse,
} from "../../../lib/rateLimit.ts";
import { mediaService } from "../../../services/mediaService.ts";
import { wodService } from "../../../services/wodService.ts";
import { eventService } from "../../../services/eventService.ts";
import { resultService } from "../../../services/resultService.ts";
import {
  MEDIA_LIMITS,
  MEDIA_TYPES,
  type Media,
  type MediaTarget,
} from "../../../types/Media.ts";
import { State } from "../../../types/State.ts";

async function resolveTarget(
  type: unknown,
  id: unknown,
  isAdmin: boolean,
): Promise<MediaTarget | null> {
  if (typeof id !== "string" || !id) return null;
  if (type === "wod") {
    const wod = await wodService.getById(id);
    return wod ? { type, id, label: wod.name } : null;
  }
  if (type === "event") {
    const event = await eventService.getById(id);
    return event && (event.approved || isAdmin)
      ? { type, id, label: event.title }
      : null;
  }
  if (type === "result") {
    const result = await resultService.getById(id);
    return result && (result.approved || isAdmin)
      ? { type, id, label: result.name }
      : null;
  }
  return null;
}

export const handler: Handlers<unknown, State> = {
  // Approved files for any logged-in person (the middleware already refuses
  // anonymous API calls). Each member also sees their own pending uploads.
  async GET(_req, ctx) {
    if (!b2Config()) return Response.json([]);
    const viewerId = ctx.state.member?.id ?? null;
    const approved = await mediaService.listApproved();
    const mine = viewerId
      ? (await mediaService.listPending()).filter((m) =>
        m.uploaderId === viewerId
      )
      : [];
    const all = [...mine, ...approved];
    return Response.json(await Promise.all(all.map((m) => toView(m, viewerId))));
  },

  // Step 1 of an upload: register the file and hand back a signed upload URL.
  async POST(req, ctx) {
    const member = ctx.state.member;
    if (!member && !ctx.state.isAdmin) {
      return Response.json({ error: "Inicia sesión para subir archivos" }, {
        status: 401,
      });
    }
    if (!b2Config()) {
      return Response.json(
        { error: "El almacén de archivos todavía no está configurado" },
        { status: 503 },
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return Response.json({ error: "JSON inválido" }, { status: 400 });
    }

    const type = typeof body.contentType === "string"
      ? MEDIA_TYPES[body.contentType]
      : undefined;
    const size = Number(body.size);
    const caption = typeof body.caption === "string"
      ? body.caption.trim().slice(0, MEDIA_LIMITS.captionLength)
      : "";

    if (!type) {
      return Response.json(
        { error: "Formato no admitido (JPG, PNG, WebP, MP4 o MOV)" },
        { status: 400 },
      );
    }
    const limit = type.kind === "photo"
      ? MEDIA_LIMITS.photoBytes
      : MEDIA_LIMITS.videoBytes;
    if (!Number.isFinite(size) || size <= 0 || size > limit) {
      return Response.json(
        {
          error: `El archivo supera el máximo de ${
            Math.round(limit / 1024 / 1024)
          } MB`,
        },
        { status: 400 },
      );
    }
    if (body.consent !== true) {
      return Response.json(
        { error: "Debes confirmar el consentimiento de las personas que salen" },
        { status: 400 },
      );
    }

    // Optional link to a WOD, event or result. The name shown on the file is
    // read here from the record, never trusted from the browser.
    let target: MediaTarget | undefined;
    if (body.targetType !== undefined || body.targetId !== undefined) {
      const found = await resolveTarget(
        body.targetType,
        body.targetId,
        ctx.state.isAdmin,
      );
      if (!found) {
        return Response.json({ error: "El destino de la foto no existe" }, {
          status: 404,
        });
      }
      target = found;
    }

    const uploaderId = member?.id ?? ctx.state.admin?.id ?? "admin";
    const limited = await consumeRateLimit(await kv, {
      scope: "media_upload",
      identifier: uploaderId,
      limit: 30,
      windowMs: 60 * 60 * 1000,
    });
    if (!limited.allowed) return rateLimitedResponse(limited.retryAfterSeconds);

    const id = `med-${crypto.randomUUID()}`;
    const year = new Date().getUTCFullYear();
    const media: Media = {
      id,
      kind: type.kind,
      key: `media/${year}/${id}.${type.ext}`,
      contentType: body.contentType as string,
      size,
      caption,
      target,
      uploaderId,
      uploaderName: member?.name ?? "Administración",
      consent: true,
      uploaded: false,
      // The administrator's own uploads need no review.
      approved: ctx.state.isAdmin,
      createdAt: new Date().toISOString(),
    };
    await mediaService.create(media);

    return Response.json({
      id,
      uploadUrl: await presignUrl("PUT", media.key, { expiresIn: 900 }),
    }, { status: 201 });
  },
};
