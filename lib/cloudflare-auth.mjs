import { createRemoteJWKSet, jwtVerify } from "jose";

const keySets = new Map();
const signInPath = "/signin-with-chatgpt";
const signOutPath = "/signout-with-chatgpt";
const reservedPaths = new Set([signInPath, signOutPath, "/callback", "/cdn-cgi/access/logout"]);

export function safeAuthReturn(value, origin) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || reservedPaths.has(url.pathname)) return "/";
    return url.pathname + url.search + url.hash;
  } catch { return "/"; }
}

export function accessSettings(env) {
  const issuer = (env.CF_ACCESS_TEAM_DOMAIN ?? "").replace(/\/$/, "");
  const audience = env.CF_ACCESS_AUD;
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(issuer) ||
      typeof audience !== "string" || !/^[a-f0-9]{64}$/i.test(audience)) return null;
  return { issuer, audience };
}

export async function verifyAccessIdentity(token, settings, keys) {
  if (!token || !settings) return null;
  try {
    if (!keys) {
      if (!keySets.has(settings.issuer)) {
        keySets.set(settings.issuer, createRemoteJWKSet(new URL(settings.issuer + "/cdn-cgi/access/certs")));
      }
      keys = keySets.get(settings.issuer);
    }
    const { payload } = await jwtVerify(token, keys, {
      issuer: settings.issuer, audience: settings.audience,
      algorithms: ["RS256"], requiredClaims: ["sub", "email", "exp", "iat"],
    });
    if (payload.type !== "app" || typeof payload.sub !== "string" || !payload.sub ||
        typeof payload.email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) return null;
    return { userId: "cloudflare:" + payload.sub, email: payload.email.trim().toLowerCase() };
  } catch { return null; }
}

function accessToken(request) {
  const assertion = request.headers.get("cf-access-jwt-assertion");
  if (assertion) return assertion;
  return (request.headers.get("cookie") ?? "").split(";")
    .map(part => part.trim()).find(part => part.startsWith("CF_Authorization="))?.slice(17) ?? null;
}

// The Sites deployment has a trusted authentication gateway. An independently
// hosted Worker must strip those headers and establish identity itself.
export function verifiedRequest(request, identity) {
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) {
    if (name.startsWith("oai-authenticated-user-") || name.startsWith("cf-access-")) headers.delete(name);
  }
  if (identity) {
    headers.set("oai-authenticated-user-id", identity.userId);
    headers.set("oai-authenticated-user-email", identity.email);
  }
  return new Request(request, { headers });
}

export async function cloudflareRequest(request, env) {
  const settings = accessSettings(env);
  const identity = await verifyAccessIdentity(accessToken(request), settings);
  const url = new URL(request.url);
  const headers = { "Cache-Control": "private, no-store" };
  if (url.pathname === signOutPath) {
    const destination = new URL(safeAuthReturn(url.searchParams.get("return_to"), url.origin), url.origin);
    const logout = new URL("/cdn-cgi/access/logout", url.origin);
    logout.searchParams.set("returnTo", destination.href);
    return new Response(null, { status: 302, headers: { ...headers, Location: logout.href } });
  }
  if (url.pathname === signInPath) {
    // Existing team bookmarks now use the shop's own password login.
    const target = new URL(safeAuthReturn(url.searchParams.get("return_to"), url.origin), url.origin);
    const orders = target.pathname === "/site/approvals" && target.searchParams.has("admin");
    if (orders || (target.pathname === "/site/" && target.hash.startsWith("#/admin")) ||
        target.pathname === "/dashboard") {
      const login = new URL("/dashboard", url.hostname === "fidukaan.fidukaan.workers.dev" ? "https://fidukaan.com" : url.origin);
      if (target.searchParams.get("lang") === "ar") login.searchParams.set("lang", "ar");
      if (orders) login.searchParams.set("next", "orders");
      return new Response(null, { status: 302, headers: { ...headers, Location: login.href } });
    }
    // Partner Access is currently configured on the original hostname. Never
    // forward credentials, query strings or arbitrary return targets across hosts.
    if (settings && !identity && url.hostname === "fidukaan.com" &&
        (target.pathname === "/partners" || (target.pathname === "/site/" && /^#\/partners(?:\/|$)/.test(target.hash)))) {
      const login = new URL(signInPath, "https://fidukaan.fidukaan.workers.dev");
      const path = target.searchParams.get("lang") === "ar" ? "/partners?lang=ar" : "/partners";
      const section = /^#\/partners\/(payouts|store)$/.test(target.hash) ? target.hash : "";
      login.searchParams.set("return_to", path + section);
      return new Response(null, {status:302,headers:{...headers,Location:login.href,"Referrer-Policy":"no-referrer"}});
    }
    if (!settings) return new Response("Sign-in is not configured yet. Please contact the shop.", { status: 503, headers });
    // Access must protect this exact path. Failing closed also makes a missing
    // Access policy harmless rather than accepting an unverified identity.
    if (!identity) return new Response("A verified sign-in is required. Please use the shop's Cloudflare Access login.", { status: 401, headers });
    const destination = new URL(safeAuthReturn(url.searchParams.get("return_to"), url.origin), url.origin);
    return new Response(null, { status: 302, headers: { ...headers, Location: destination.href } });
  }
  return verifiedRequest(request, identity);
}
