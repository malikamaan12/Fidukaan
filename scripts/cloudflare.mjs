import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { validateCloudflareDeployment } from "./cloudflare-config.mjs";
import { configureToolEnvironment } from "./tool-environment.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
configureToolEnvironment(root);
process.env.DUKAAN_DEPLOY_TARGET = "cloudflare";
const [command] = process.argv.slice(2);
const configPath = "dist/server/wrangler.json";
const manifestPath = "dist/cloudflare-build.json";
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const state = ".wrangler/cloudflare-state";
const digest = value => createHash("sha256").update(value).digest("hex");
function run(script, args = []) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: "inherit", env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
function builtConfig() {
  let raw, manifest;
  try {
    raw = readFileSync(configPath, "utf8");
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch { throw new Error("Run npm run build:cloudflare before this command."); }
  if (manifest.target !== "cloudflare" || manifest.configHash !== digest(raw)) {
    throw new Error("The output is not the verified Cloudflare build. Rebuild before deploying.");
  }
  return JSON.parse(raw);
}

switch (command) {
  case "build": {
    run("scripts/build-motion.mjs");
    // Build through the pinned Vite version directly, independent of the Sites
    // managed-runtime profile. This works on Windows and on Workers Builds.
    run("node_modules/vite/bin/vite.js", ["build"]);
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    for (const database of config.d1_databases ?? []) database.migrations_dir = resolve(root, "drizzle");
    const raw = JSON.stringify(config, null, 2) + "\n";
    writeFileSync(configPath, raw);
    writeFileSync(manifestPath, JSON.stringify({ target: "cloudflare", configHash: digest(raw) }) + "\n");
    break;
  }
  case "check":
    validateCloudflareDeployment(builtConfig());
    console.log("Cloudflare bindings and authentication settings are configured.");
    break;
  case "dry-run":
    builtConfig();
    run(wrangler, ["deploy", "--config", configPath, "--dry-run", "--outdir", "outputs/cloudflare-dry-run"]);
    break;
  case "migrate-local":
    builtConfig();
    run(wrangler, ["d1", "migrations", "apply", "DB", "--config", configPath, "--local", "--persist-to", state]);
    break;
  case "preview":
    builtConfig();
    run(wrangler, ["dev", "--config", configPath, "--local", "--persist-to", state, "--ip", "127.0.0.1", "--port", "8787", "--inspector-port", "0"]);
    break;
  case "deploy":
    validateCloudflareDeployment(builtConfig());
    run(wrangler, ["d1", "migrations", "apply", "DB", "--config", configPath, "--remote"]);
    run(wrangler, ["deploy", "--config", configPath]);
    break;
  default:
    throw new Error("Expected build, check, dry-run, migrate-local, preview, or deploy.");
}
