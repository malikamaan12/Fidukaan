declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    AI?: Ai;
    BUCKET?: R2Bucket;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    ADMIN_EMAIL?: string;
    RESEND_API_KEY?: string;
    ENQUIRY_MAIL_LIMIT?: RateLimit;
    ASSETS?: Fetcher;
  }
}
