"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { signInPath } from "@/lib/auth-config";

/** Error codes from the provider and better-auth that have a better explanation than "try again". */
function errorMessage(code: string): string {
  switch (code.toLowerCase()) {
    case "access_denied":
      return "Your account doesn't have access to this app.";
    case "provider_not_found":
    case "oauth_provider_not_found":
      return "The sign-in service can't be reached. Try again in a few minutes.";
    case "state_mismatch":
    case "state_not_found":
    case "please_restart_the_process":
      return "That sign-in attempt expired. Please try again.";
    default:
      return `Sign-in failed (${code}). Please try again.`;
  }
}

/**
 * Starts the sign-in on click. Not automatic: the provider usually still has a
 * session, so signing out would sign you straight back in.
 */
export function SignInButton({
  next,
  providerName,
  errorCode,
}: {
  next: string;
  providerName: string;
  errorCode: string | null;
}) {
  const [error, setError] = useState(errorCode);
  const [pending, setPending] = useState(false);

  async function signIn() {
    setPending(true);
    setError(null);
    // On success the browser leaves for the provider.
    const result = await authClient.signIn.social({
      provider: "oidc",
      callbackURL: next,
      errorCallbackURL: signInPath(next),
    });
    if (result.error) {
      setError(result.error.code ?? String(result.error.status || "network error"));
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(error)}
        </p>
      )}
      <Button className="w-full" onClick={signIn} disabled={pending}>
        {pending ? "Redirecting…" : `Sign in with ${providerName}`}
      </Button>
    </div>
  );
}
