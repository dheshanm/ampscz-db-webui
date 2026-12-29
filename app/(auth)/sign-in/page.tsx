import { Database } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Version } from "@/components/nav/version";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { readAuthConfig, safeNextPath } from "@/lib/auth-config";
import { getViewer } from "@/lib/session";
import { SignInButton } from "./sign-in-button";

export const metadata: Metadata = { title: "Sign in" };

type Props = Pick<PageProps<"/sign-in">, "searchParams">;

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Database className="size-4" aria-hidden />
          </div>
          <CardTitle>
            <h1>AMPSCZ Forms</h1>
          </CardTitle>
          <CardDescription>Sign in to view the forms data.</CardDescription>
        </CardHeader>
        <CardContent className="min-h-8">
          <Suspense>
            <SignIn searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
      <Version />
    </main>
  );
}

async function SignIn({ searchParams }: Props) {
  const params = await searchParams;
  const one = (key: string) => [params[key]].flat()[0];
  const next = safeNextPath(one("next"));

  const { signInRequired, user } = await getViewer();
  if (!signInRequired || user) redirect(next);

  return (
    <SignInButton next={next} providerName={readAuthConfig(process.env)?.providerName ?? ""} errorCode={one("error") ?? null} />
  );
}
