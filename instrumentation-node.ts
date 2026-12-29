import { annotationsReady } from "@/lib/annotations/migrate";
import { readAuthConfig } from "@/lib/auth-config";
import { appVersion } from "@/lib/version";

console.log(`AMPSCZ Forms ${appVersion()}`);

/** Checks the settings at server start. If this only threw, Next.js would keep running and answer every request with a 500. */
try {
  readAuthConfig(process.env);
} catch (error) {
  console.error(`\n${(error as Error).message}\n`);
  process.exit(1);
}

/** Not awaited, and no reason to stop: without its own tables, the app still shows the forms. Later uses try again. */
annotationsReady().catch((error) => console.error("Flags and notes are unavailable:", error));
