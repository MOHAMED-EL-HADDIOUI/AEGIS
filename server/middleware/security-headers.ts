/**
 * Security headers middleware (Nitro global middleware).
 *
 * Enforces transport-level security headers on all HTTP responses:
 * - X-Content-Type-Options: nosniff
 * - X-Frame-Options: SAMEORIGIN
 * - Referrer-Policy: strict-origin-when-cross-origin
 * - Permissions-Policy: camera=(), microphone=(), geolocation=()
 */

interface ServerEvent {
  url: URL;
  req: { method: string; headers: Headers };
}

export default async function securityHeadersMiddleware(
  _event: ServerEvent,
  next: () => unknown | Promise<unknown>,
): Promise<unknown> {
  const result = await next();
  if (result instanceof Response) {
    result.headers.set("x-content-type-options", "nosniff");
    result.headers.set("x-frame-options", "SAMEORIGIN");
    result.headers.set("referrer-policy", "strict-origin-when-cross-origin");
    result.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  }
  return result;
}
