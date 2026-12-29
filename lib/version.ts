/**
 * Which commit is running: its date and hash, like "2026.12.29-7916ce2". Set in the image by deploy/build.sh, so
 * only read it when a request comes in: pages made during the build would keep "development".
 */
export const appVersion = (): string => process.env.APP_VERSION || "development";
