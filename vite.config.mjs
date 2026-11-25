import { defineConfig, loadEnv } from "vite";
import { validateClientConfig } from "./scripts/check-config.mjs";

// Validate the same mode Vite will bundle, including custom validation/staging builds.
export default defineConfig(({ mode }) => {
  validateClientConfig({
    ...loadEnv(mode, process.cwd(), "VITE_"),
    ...process.env,
  });
  return {};
});
