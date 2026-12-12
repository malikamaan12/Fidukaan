import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const placeholderDatabaseId = "00000000-0000-4000-8000-000000000000";
export const cloudflareConfigPath = fileURLToPath(new URL("../wrangler.cloudflare.json", import.meta.url));

// Only deployment metadata belongs here. API tokens and mail credentials stay
// in the Cloudflare / CI secret stores and are never written into build output.
export function cloudflareConfig() {
  const config = JSON.parse(readFileSync(cloudflareConfigPath, "utf8"));
  if (process.env.CLOUDFLARE_D1_DATABASE_ID) {
    config.d1_databases[0].database_id = process.env.CLOUDFLARE_D1_DATABASE_ID;
  }
  if (process.env.CLOUDFLARE_ACCOUNT_ID) config.account_id = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (process.env.CLOUDFLARE_R2_BUCKET) config.r2_buckets[0].bucket_name = process.env.CLOUDFLARE_R2_BUCKET;
  config.vars = { ...config.vars };
  for (const key of ["CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD", "ADMIN_EMAIL"]) {
    if (process.env[key]) config.vars[key] = process.env[key];
  }
  return config;
}

export function validateCloudflareDeployment(config) {
  const database = config.d1_databases?.find(item => item.binding === "DB");
  if (!database?.database_id || database.database_id === placeholderDatabaseId) {
    throw new Error("Set CLOUDFLARE_D1_DATABASE_ID to the fidukaan-db database UUID before deploying.");
  }
  if (!config.r2_buckets?.some(item => item.binding === "BUCKET" && item.bucket_name)) {
    throw new Error("The BUCKET R2 binding is required.");
  }
  const vars = config.vars ?? {};
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\/?$/i.test(vars.CF_ACCESS_TEAM_DOMAIN ?? "")) {
    throw new Error("Set CF_ACCESS_TEAM_DOMAIN to your https://team.cloudflareaccess.com address.");
  }
  if (!/^[a-f0-9]{64}$/i.test(vars.CF_ACCESS_AUD ?? "")) {
    throw new Error("Set CF_ACCESS_AUD to the Access application's audience tag.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vars.ADMIN_EMAIL ?? "")) {
    throw new Error("Set ADMIN_EMAIL to the verified email allowed to manage the shop.");
  }
}
