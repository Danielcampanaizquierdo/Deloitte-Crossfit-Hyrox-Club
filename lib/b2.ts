// Backblaze B2 through its S3-compatible API. The bucket stays private: the
// browser only ever gets short-lived signed URLs minted here, so nothing is
// reachable without a session on this site.
//
// Environment: B2_KEY_ID, B2_APP_KEY, B2_BUCKET, B2_ENDPOINT
// (for example s3.eu-central-003.backblazeb2.com). B2_REGION is optional and
// defaults to the region embedded in the endpoint.

import { AwsClient } from "aws4fetch";

export interface B2Config {
  keyId: string;
  appKey: string;
  bucket: string;
  endpoint: string;
  region: string;
}

export function b2Config(): B2Config | null {
  const keyId = Deno.env.get("B2_KEY_ID")?.trim();
  const appKey = Deno.env.get("B2_APP_KEY")?.trim();
  const bucket = Deno.env.get("B2_BUCKET")?.trim();
  const endpoint = Deno.env.get("B2_ENDPOINT")?.trim()
    .replace(/^https?:\/\//, "").replace(/\/+$/, "");
  if (!keyId || !appKey || !bucket || !endpoint) return null;
  const region = Deno.env.get("B2_REGION")?.trim() ||
    endpoint.split(".")[1] || "us-west-004";
  return { keyId, appKey, bucket, endpoint, region };
}

/** Origin of the bucket endpoint, used to extend the Content-Security-Policy. */
export function b2Origin(): string | null {
  const config = b2Config();
  return config ? `https://${config.endpoint}` : null;
}

function client(config: B2Config): AwsClient {
  return new AwsClient({
    accessKeyId: config.keyId,
    secretAccessKey: config.appKey,
    service: "s3",
    region: config.region,
  });
}

function objectUrl(config: B2Config, key: string): URL {
  const path = key.split("/").map(encodeURIComponent).join("/");
  return new URL(`https://${config.endpoint}/${config.bucket}/${path}`);
}

function requireConfig(): B2Config {
  const config = b2Config();
  if (!config) throw new Error("El almacén de archivos no está configurado");
  return config;
}

/** Signed URL that lets the holder do one thing to one object for a while. */
export async function presignUrl(
  method: "GET" | "PUT",
  key: string,
  options: { expiresIn?: number; downloadName?: string } = {},
): Promise<string> {
  const config = requireConfig();
  const url = objectUrl(config, key);
  url.searchParams.set("X-Amz-Expires", String(options.expiresIn ?? 900));
  if (options.downloadName) {
    const safe = options.downloadName.replace(/[^\w.\- ]+/g, "_");
    url.searchParams.set(
      "response-content-disposition",
      `attachment; filename="${safe}"`,
    );
  }
  const signed = await client(config).sign(new Request(url, { method }), {
    aws: { signQuery: true },
  });
  return signed.url;
}

/** Size in bytes of an object, or null when it does not exist. */
export async function objectSize(key: string): Promise<number | null> {
  const config = requireConfig();
  const res = await client(config).fetch(objectUrl(config, key), {
    method: "HEAD",
  });
  if (!res.ok) return null;
  const length = Number(res.headers.get("content-length"));
  return Number.isFinite(length) ? length : null;
}

export async function deleteObject(key: string): Promise<void> {
  const config = requireConfig();
  await client(config).fetch(objectUrl(config, key), { method: "DELETE" });
}
