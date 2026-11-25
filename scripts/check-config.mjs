import { loadEnv } from "vite";
import { pathToFileURL } from "node:url";
export function validateClientConfig(config) {
  const url = config.VITE_SUPABASE_URL || "",
    key = config.VITE_SUPABASE_PUBLISHABLE_KEY || "";
  if (Boolean(url) !== Boolean(key))
    throw Error(
      "Supabase URL and publishable key must be configured together.",
    );
  if (key && !key.startsWith("sb_publishable_"))
    throw Error(
      "Only modern Supabase publishable keys are allowed in this client build. Never use service_role or secret keys.",
    );
  if (url) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password)
      throw Error("A credential-free HTTPS Supabase URL is required.");
  }
  console.log(
    url
      ? "Client configuration validated; server mode."
      : "No server configuration; isolated demo mode.",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  validateClientConfig({
    ...loadEnv("production", process.cwd(), "VITE_"),
    ...process.env,
  });
}
