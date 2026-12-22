import { type NextRequest, NextResponse } from "next/server";
import { readViewer } from "@/lib/auth";
import { isPublicPath, readAuthConfig, signInPath } from "@/lib/auth-config";

/** Turns away requests without a valid session. Does nothing when sign-in is off. */
export async function proxy(request: NextRequest) {
  const config = readAuthConfig(process.env);
  const { pathname, search } = request.nextUrl;
  if (!config || isPublicPath(pathname)) return NextResponse.next();

  const { user } = await readViewer(request.headers);
  if (user) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  // Not request.url: behind a reverse proxy that is the container's own address.
  return NextResponse.redirect(new URL(signInPath(pathname + search), config.baseURL));
}

export const config = {
  // Only the app's own scripts and styles are exempt. Don't exempt file
  // extensions: "/subjects/x.png" is a page.
  matcher: ["/((?!_next/static/).*)"],
};
