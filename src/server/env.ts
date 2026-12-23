import "server-only";

function need(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}

/** Read lazily, so that a build needs none of these. */
export const env = {
  get supabaseUrl() {
    return need("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get publishableKey() {
    return need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  },
  get secretKey() {
    return need("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
  },
  get databaseUrl() {
    return need("DATABASE_URL", process.env.DATABASE_URL);
  },
  get appUrl() {
    const url = need("APP_URL", process.env.APP_URL).replace(/\/+$/, "");
    if (!/^https?:\/\//.test(url)) throw new Error("APP_URL must start with https:// (http:// on your own machine).");
    return url;
  },
  get tokenSecret() {
    const secret = need("TOKEN_SECRET", process.env.TOKEN_SECRET);
    if (secret.length < 32) throw new Error("TOKEN_SECRET must be at least 32 characters.");
    return secret;
  },
  /** Digits only; empty when not set, which hides the gift button. */
  get ownerWhatsapp() {
    return (process.env.OWNER_WHATSAPP ?? "").replace(/\D/g, "");
  },
  /** The gift button shows only when switched on and there is someone to message (B6). */
  get giftsAvailable() {
    return process.env.GIFT_REQUEST_ENABLED === "true" && this.ownerWhatsapp !== "";
  },
};
