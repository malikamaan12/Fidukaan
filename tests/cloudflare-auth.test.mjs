import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { accessSettings, cloudflareRequest, safeAuthReturn, verifiedRequest, verifyAccessIdentity } from "../lib/cloudflare-auth.mjs";
import { validateCloudflareDeployment } from "../scripts/cloudflare-config.mjs";
import { isStudioFilm, serveStudioFilm } from "../lib/launch-video.mjs";
import { storeRedirect } from "../lib/public-origin.mjs";
import { indexNowProof } from "../lib/indexnow.mjs";

test("IndexNow only verifies the configured key at the production root", async () => {
  const key = "0123456789abcdef".repeat(2);
  const digest = createHash("sha256").update(key).digest("hex");
  const domain = "https://fidukaan.com";
  const path = "/" + key + ".txt";
  const get = await indexNowProof(new Request(domain + path), digest);
  assert.equal(get.status, 200);
  assert.equal(get.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(get.headers.get("x-robots-tag"), "noindex");
  assert.equal(await get.text(), key);
  const head = await indexNowProof(new Request(domain + path, { method: "HEAD" }), digest);
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  const wrong = await indexNowProof(new Request(domain + "/" + "a".repeat(32) + ".txt"), digest);
  assert.equal(wrong.status, 404);
  assert.equal(await wrong.text(), "");
  assert.equal((await indexNowProof(new Request(domain + path))).status, 404);
  for (const url of [domain + "/robots.txt", domain + "/llms.txt", domain + "/en" + path, "https://example.org" + path]) {
    assert.equal(await indexNowProof(new Request(url), digest), null);
  }
  assert.equal(await indexNowProof(new Request(domain + path, { method: "POST" }), digest), null);
});

test("public links use the production origin without relocating team and quote sessions", () => {
  const domain="https://fidukaan.com", workers="https://fidukaan.fidukaan.workers.dev";
  for(const host of [workers,"https://www.fidukaan.com","http://fidukaan.com"]){
    for(const path of ["/","/en","/en/contact","/ar/products/spiral-vase?ref=abc","/p/spiral-vase?lang=ar","/sitemap.xml","/llms.txt"]){
      const result=storeRedirect(new Request(host+path));
      assert.equal(result.status,301);
      assert.equal(result.headers.get("location"),domain+path);
      assert.equal(storeRedirect(new Request(domain+path)),null);
    }
  }
  for(const path of ["/site/","/site/quote.html","/api/admin","/signin-with-chatgpt","/callback","/api/offers"]){
    assert.equal(storeRedirect(new Request(workers+path)),null);
  }
  assert.equal(storeRedirect(new Request(workers+"/en/shop",{method:"POST"})),null);
  assert.equal(storeRedirect(new Request("http://localhost:8787/en/shop")),null);
});

test("the launch video serves full downloads, media probes, seek ranges and invalid offsets", async () => {
  const url = "https://fidukaan.com/site/first-print.mp4";
  const assets = {
    fetch(target, {method}) {
      assert.equal(target, url);
      return new Response(method === "HEAD" ? null : "0123456789", {
        headers: {"Content-Type":"video/mp4", "Content-Length":"10", ETag:'"film"'}
      });
    }
  };
  const get = (headers, method = "GET") => serveStudioFilm(new Request(url + "?play", {method, headers}), assets);
  const head = await get({}, "HEAD");
  assert.equal(head.headers.get("Accept-Ranges"), "bytes");
  assert.equal(await head.text(), "");
  assert.equal(await (await get({})).text(), "0123456789");
  assert.equal((await get({Range:"bytes=0-1", "If-Range":'"old"'})).status, 200);
  for (const [range, body, offsets] of [["0-1","01","0-1"], ["5-","56789","5-9"], ["-3","789","7-9"], ["8-30","89","8-9"]]) {
    const result = await get({Range:"bytes=" + range});
    assert.equal(result.status, 206);
    assert.equal(result.headers.get("Content-Range"), "bytes " + offsets + "/10");
    assert.equal(result.headers.get("Content-Length"), String(body.length));
    assert.equal(await result.text(), body);
  }
  const outside = await get({Range:"bytes=10-"});
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get("Content-Range"), "bytes */10");
});

test("gallery films answer mobile probes for the requested SKU and leave photos and models alone", async () => {
  for (const dir of ["turn", "in-use"]) {
    const path = "/site/shop-media/" + dir + "/hoodie-name-pen-cup.mp4";
    const url = "https://fidukaan.com" + path;
    assert.ok(isStudioFilm(path));
    const request = new Request(url + "?view=1", {headers:{Range:"bytes=0-1"}});
    const result = await serveStudioFilm(request, {fetch(target) {
      assert.equal(target, url);
      return new Response("abcdef", {headers:{"Content-Type":"video/mp4"}});
    }});
    assert.equal(result.status, 206);
    assert.equal(result.headers.get("Content-Range"), "bytes 0-1/6");
    assert.equal(await result.text(), "ab");
  }
  for (const path of ["/site/shop-media/turn/clock.webp","/site/shop-media/models/clock.bin","/private/clip.mp4"]) {
    assert.equal(isStudioFilm(path), false);
  }
});

const settings = { issuer: "https://fidukaan-test.cloudflareaccess.com", audience: "a".repeat(64) };
const pair = await generateKeyPair("RS256");
const jwk = { ...await exportJWK(pair.publicKey), kid: "test-key", alg: "RS256" };
const keys = createLocalJWKSet({ keys: [jwk] });
async function token(overrides = {}, signingKey = pair.privateKey) {
  return new SignJWT({ type: "app", email: "Owner@example.com", ...overrides })
    .setProtectedHeader({ alg: "RS256", kid: "test-key" })
    .setIssuer(overrides.iss ?? settings.issuer).setAudience(overrides.aud ?? settings.audience)
    .setSubject("verified-user").setIssuedAt().setExpirationTime(overrides.exp ?? "1h").sign(signingKey);
}

test("accepts a signed Access app identity and normalizes its email", async () => {
  assert.deepEqual(await verifyAccessIdentity(await token(), settings, keys), {
    userId: "cloudflare:verified-user", email: "owner@example.com",
  });
});

test("rejects a wrong issuer, audience, expired/future token, or missing email", async () => {
  for (const claims of [
    { iss: "https://attacker.cloudflareaccess.com" }, { aud: "another-application" },
    { exp: 1 }, { nbf: Math.floor(Date.now() / 1000) + 3600 },
    { email: undefined }, { type: "service" },
  ]) assert.equal(await verifyAccessIdentity(await token(claims), settings, keys), null);
});

test("rejects a forged signature and unsigned input", async () => {
  const other = await generateKeyPair("RS256");
  assert.equal(await verifyAccessIdentity(await token({}, other.privateKey), settings, keys), null);
  assert.equal(await verifyAccessIdentity("not.a.jwt", settings, keys), null);
  assert.equal(await verifyAccessIdentity(await token(), null, keys), null);
});

test("strips all caller-supplied identity headers before the app sees a request", async () => {
  const request = new Request("https://shop.example/api/admin", { headers: {
    "oai-authenticated-user-id": "forged", "oai-authenticated-user-email": "owner@example.com",
    "oai-authenticated-user-full-name": "Forged Owner", "cf-access-authenticated-user-email": "owner@example.com",
  } });
  const anonymous = await cloudflareRequest(request, {});
  assert.equal(anonymous.headers.get("oai-authenticated-user-id"), null);
  assert.equal(anonymous.headers.get("oai-authenticated-user-email"), null);
  assert.equal(anonymous.headers.get("cf-access-authenticated-user-email"), null);
  const verified = verifiedRequest(request, { userId: "verified", email: "reader@example.com" });
  assert.equal(verified.headers.get("oai-authenticated-user-email"), "reader@example.com");
  assert.equal(verified.headers.get("oai-authenticated-user-full-name"), null);
});

test("public requests retain method and body while sign-in fails closed without configuration", async () => {
  const request = new Request("https://shop.example/api/enquiries", { method: "POST", body: "a=1" });
  const cleaned = await cloudflareRequest(request, {});
  assert.equal(cleaned.method, "POST");
  assert.equal(await cleaned.text(), "a=1");
  const login = await cloudflareRequest(new Request("https://shop.example/signin-with-chatgpt"), {});
  assert.equal(login.status, 503);
  const configured = await cloudflareRequest(new Request("https://shop.example/signin-with-chatgpt"), {
    CF_ACCESS_TEAM_DOMAIN: settings.issuer, CF_ACCESS_AUD: settings.audience,
  });
  assert.equal(configured.status, 401);
});

test("return paths cannot redirect to a different origin or an auth loop", async () => {
  for (const value of ["https://evil.example", "//evil.example", "/\\evil.example", "/signin-with-chatgpt", "/signout-with-chatgpt", "/callback"]) {
    assert.equal(safeAuthReturn(value, "https://shop.example"), "/");
  }
  assert.equal(safeAuthReturn("/site/?lang=ar#/admin", "https://shop.example"), "/site/?lang=ar#/admin");
  const logout = await cloudflareRequest(new Request("https://shop.example/signout-with-chatgpt?return_to=//evil.example"), {});
  assert.equal(new URL(logout.headers.get("location")).searchParams.get("returnTo"), "https://shop.example/");
});

test("deployment rejects placeholder storage IDs and incomplete authentication", () => {
  assert.equal(accessSettings({ CF_ACCESS_TEAM_DOMAIN: "https://evil.example", CF_ACCESS_AUD: settings.audience }), null);
  assert.throws(() => validateCloudflareDeployment({}), /DATABASE_ID/);
  const config = { d1_databases: [{ binding: "DB", database_id: "11111111-1111-4111-8111-111111111111" }], r2_buckets: [{ binding: "BUCKET", bucket_name: "test" }] };
  assert.throws(() => validateCloudflareDeployment(config), /TEAM_DOMAIN/);
  assert.doesNotThrow(() => validateCloudflareDeployment({ ...config, vars: {
    CF_ACCESS_TEAM_DOMAIN: settings.issuer, CF_ACCESS_AUD: settings.audience, ADMIN_EMAIL: "owner@example.com",
  } }));
});

test('partner sign-in preserves only approved routes and language on the Access host', async () => {
  const env={CF_ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com',CF_ACCESS_AUD:'a'.repeat(64)};
  const login=(path,host='fidukaan.com')=>cloudflareRequest(
    new Request('https://'+host+'/signin-with-chatgpt?return_to='+encodeURIComponent(path)),env);
  for(const [target,expected] of [['/site/#/partners','/partners'],['/partners?lang=ar&extra=private#/partners/payouts','/partners?lang=ar#/partners/payouts'],['/partners#/admin','/partners']]){
    const response=await login(target);
    assert.equal(response.status,302);
    const redirect=new URL(response.headers.get('location'));
    assert.equal(redirect.origin,'https://fidukaan.fidukaan.workers.dev');
    assert.equal(redirect.pathname,'/signin-with-chatgpt');
    assert.equal(redirect.searchParams.get('return_to'),expected);
    assert.equal((await login(expected,redirect.hostname)).status,401);
  }
  assert.equal((await login('//other.example/partners')).status,401);
});
