declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    AI?: Ai;
    BUCKET?: R2Bucket;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    ADMIN_EMAIL?: string;
    PAYOUT_DELIVERY_ENABLED?: string;
    DUKAAN_BENEFICIARY?: string;
    DUKAAN_FAWRAN?: string;
    DUKAAN_IBAN?: string;
    DUKAAN_QR_PATH?: string;
    TAP_SECRET_KEY?: string;
    TAP_MERCHANT_ID?: string;
    TAP_RETURN_ORIGIN?: string;
    RESEND_API_KEY?: string;
    ENQUIRY_MAIL_LIMIT?: RateLimit;
    ASSETS?: Fetcher;
  }
}
