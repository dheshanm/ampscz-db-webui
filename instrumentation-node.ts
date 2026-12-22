import { readAuthConfig } from "@/lib/auth-config";

/** Checks the settings at server start. If this only threw, Next.js would keep running and answer every request with a 500. */
try {
  readAuthConfig(process.env);
} catch (error) {
  console.error(`\n${(error as Error).message}\n`);
  process.exit(1);
}
