"use client";

import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { authClient } from "@/lib/auth-client";
import { SIGN_IN_PATH } from "@/lib/auth-config";

/** Ends the session in this app only; the provider's own session stays open. */
export function SignOutButton() {
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    const { error } = await authClient.signOut();
    // A full page load, so pages kept in the router's memory are dropped too.
    if (error) setPending(false);
    else window.location.assign(SIGN_IN_PATH);
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Sign out"
          disabled={pending}
          onClick={signOut}
          className="group-data-[collapsible=icon]:hidden"
        >
          <LogOut />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Sign out</TooltipContent>
    </Tooltip>
  );
}
