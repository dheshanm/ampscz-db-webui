import { readAuthConfig } from "../auth-config";

/**
 * Postgres schema for what users write. `webui` is the real one: only a production server with
 * sign-in uses it, so every entry in it has an author. Anything else (development, and a local
 * `pnpm start` without a login) shares `webui_dev` in the same database.
 */
export function annotationSchema(env: Record<string, string | undefined>): "webui" | "webui_dev" {
  return env.NODE_ENV === "production" && readAuthConfig(env) ? "webui" : "webui_dev";
}
