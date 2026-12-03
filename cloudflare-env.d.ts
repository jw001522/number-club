declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    GUEST_RELEASE_KEY?: string;
    GUEST_KEEP_NICKNAME?: string;
  }
}
