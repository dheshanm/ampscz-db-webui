import { connection } from "next/server";
import { getAuth } from "@/lib/auth";

async function handler(request: Request) {
  // Request-time only: the build doesn't know whether sign-in is on.
  await connection();
  return getAuth()?.handler(request) ?? new Response(null, { status: 404 });
}

export { handler as GET, handler as POST };
