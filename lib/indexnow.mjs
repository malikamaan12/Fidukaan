// Only the hash belongs in the public repository. IndexNow checks ownership
// by fetching /<key>.txt and matching its body against the submitted key.
const proofHash = "75b617d890e033f9b4476cc0896ab175b1662cbcfc5c9fc5d22278f14c6907a4";

export async function indexNowProof(request, expectedHash = proofHash) {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const url = new URL(request.url);
  const match = /^\/([0-9a-f]{32})\.txt$/.exec(url.pathname);
  if (!match || url.origin !== "https://fidukaan.com") return null;

  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(match[1]));
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== expectedHash) return new Response(null, { status: 404 });
  return new Response(request.method === "HEAD" ? null : match[1], {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
