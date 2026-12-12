import { MiddlewareHandlerContext } from "$fresh/server.ts";
import {
  clearMemberSession,
  clearSession,
  revokeAllAdminSessions,
  revokeAllMemberSessions,
  verifyAdminSession,
  verifyMemberSession,
} from "../lib/session.ts";
import { rejectUntrustedApiMutation } from "../lib/requestSecurity.ts";
import { b2Origin } from "../lib/b2.ts";
import { adminService, ensureInitialAdmin } from "../services/adminService.ts";
import { memberService } from "../services/memberService.ts";
import { State } from "../types/State.ts";

function hasCookie(header: string, name: string): boolean {
  return header.split(";").some((part) => part.trim().startsWith(`${name}=`));
}

function appendVary(headers: Headers, value: string): void {
  const values = (headers.get("Vary") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (!values.some((entry) => entry.toLowerCase() === value.toLowerCase())) {
    values.push(value);
  }
  headers.set("Vary", values.join(", "));
}

function responseSetsCookie(response: Response, name: string): boolean {
  return (response.headers.get("Set-Cookie") ?? "")
    .toLowerCase()
    .includes(`${name.toLowerCase()}=`);
}

// Content-Security-Policy tuned for Fresh: the framework injects an inline
// hydration/state <script> and the app relies on inline style="..." attributes,
// so script-src/style-src must allow 'unsafe-inline'. The hardening value is in
// frame-ancestors/object-src/base-uri, which do not interfere with hydration.
// The gallery files live in a private bucket and are shown and uploaded
// through short-lived signed URLs, so that one origin is added when the
// bucket is configured.
function contentSecurityPolicy(): string {
  const bucket = b2Origin();
  const extra = bucket ? ` ${bucket}` : "";
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${extra}`,
    `media-src 'self'${extra}`,
    "font-src 'self' data:",
    `connect-src 'self'${extra}`,
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

// These are safe on every response, including static assets, and never conflict
// with what Fresh route handlers set.
const SECURITY_HEADERS: Record<string, string> = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), interest-cohort=()",
};

// Enforced (not Report-Only): verified with a headless browser that the home
// page hydrates and islands stay interactive (a login modal opens on click)
// with zero securitypolicyviolation events under this policy.
const CSP_HEADER_NAME = "Content-Security-Policy";

/** Local design-review shortcut: with DEV_PREVIEW=1 in .env.local, requests
 * that really originate from this machine are treated as the initial admin so
 * the whole site can be inspected without logging in. Three independent
 * guards keep it out of production: the variable must be set (it never is on
 * a deployment), the process must not be running on Deno Deploy, and the TCP
 * peer must be loopback (the Host header alone is client-controlled). */
function isLocalPreview(ctx: MiddlewareHandlerContext<State>): boolean {
  if (Deno.env.get("DEV_PREVIEW") !== "1") return false;
  if (Deno.env.get("DENO_DEPLOYMENT_ID")) return false;
  const peer = (ctx as { remoteAddr?: { hostname?: string } }).remoteAddr
    ?.hostname;
  return peer === "127.0.0.1" || peer === "::1" || peer === "localhost";
}

export async function handler(
  req: Request,
  ctx: MiddlewareHandlerContext<State>,
) {
  const rejected = rejectUntrustedApiMutation(req);
  if (rejected) return rejected;

  const cookieHeader = req.headers.get("cookie") ?? "";
  const hadAdminCookie = hasCookie(cookieHeader, "admin_session");
  const hadMemberCookie = hasCookie(cookieHeader, "member_session");

  const [adminId, memberId] = await Promise.all([
    verifyAdminSession(cookieHeader),
    verifyMemberSession(cookieHeader),
  ]);

  const [resolvedAdmin, resolvedMember] = await Promise.all([
    adminId ? adminService.getById(adminId) : null,
    memberId ? memberService.getById(memberId) : null,
  ]);

  let admin = resolvedAdmin;
  if (admin && !admin.active) {
    await revokeAllAdminSessions(admin.id);
    admin = null;
  } else if (adminId && !admin) {
    await revokeAllAdminSessions(adminId);
  }
  if (!admin && !adminId && !memberId && isLocalPreview(ctx)) {
    admin = await ensureInitialAdmin();
  }
  ctx.state.admin = admin;
  ctx.state.isAdmin = admin !== null;

  // The session only carries an id; the member is loaded fresh on every
  // request so an approval revoked (or an account deleted) takes effect
  // immediately rather than lingering until the cookie expires.
  let member = resolvedMember;
  if (member && (!member.approved || member.active === false)) {
    await revokeAllMemberSessions(member.id);
    member = null;
  } else if (memberId && !member) {
    await revokeAllMemberSessions(memberId);
  }
  ctx.state.member = member;

  // Login wall for the data API: without a session only the auth endpoints
  // (login, register, logout, me) and the admin login stay reachable.
  const { pathname } = new URL(req.url);
  if (
    pathname.startsWith("/api/") && !member && !admin &&
    !pathname.startsWith("/api/auth/") && pathname !== "/api/admin/login"
  ) {
    return Response.json(
      { error: "Inicia sesión para continuar" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = await ctx.next();

  // Baseline security headers on every response (safe on static assets too).
  // Only set when absent so a route handler can always override intentionally.
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(name)) {
      response.headers.set(name, value);
    }
  }
  if (!response.headers.has(CSP_HEADER_NAME)) {
    response.headers.set(CSP_HEADER_NAME, contentSecurityPolicy());
  }

  // Any representation may differ when a session cookie is present. This is
  // essential for the home page and endpoints such as event attendees, whose
  // public and admin projections contain different fields.
  if (req.method === "GET" || req.method === "HEAD") {
    appendVary(response.headers, "Cookie");
  }
  // Profile photos are private to logged-in members but safe to keep in the
  // browser cache for a few minutes, so rankings don't refetch them.
  const isAvatar = /^\/api\/(?:members\/[^/]+\/avatar|covers\/[0-9a-f-]+)$/.test(
    new URL(req.url).pathname,
  );
  if (
    !isAvatar && (
      req.method !== "GET" && req.method !== "HEAD" ||
      hadAdminCookie || hadMemberCookie || admin || member
    )
  ) {
    response.headers.set("Cache-Control", "private, no-store");
  }

  // Anonymous/public GETs (home page and read APIs) carry auth-varying
  // projections and rely on Vary: Cookie alone. Add an explicit no-store so a
  // shared cache can never serve one identity's projection to another. Scoped
  // to dynamic routes only: static assets and /_frsh/ bundles already carry a
  // Cache-Control from Fresh, so the has()-guard leaves them cacheable.
  if (req.method === "GET" || req.method === "HEAD") {
    const pathname = new URL(req.url).pathname;
    if (
      !response.headers.has("Cache-Control") &&
      (pathname === "/" || pathname.startsWith("/api/"))
    ) {
      response.headers.set("Cache-Control", "no-store");
    }
  }

  // Invalid, expired, revoked, or newly disabled sessions should not leave a
  // stale cookie that every subsequent request keeps replaying.
  if (
    hadAdminCookie && !admin &&
    !responseSetsCookie(response, "admin_session")
  ) {
    response.headers.append("Set-Cookie", clearSession());
  }
  if (
    hadMemberCookie && !member &&
    !responseSetsCookie(response, "member_session")
  ) {
    response.headers.append("Set-Cookie", clearMemberSession());
  }

  return response;
}
