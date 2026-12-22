import { User } from "lucide-react";
import { SignOutButton } from "@/components/nav/sign-out-button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

/**
 * Who is using the app. A guest when sign-in is off, and in the static shell
 * until the session has been read.
 */
export function UserCard({ user = null }: { user?: { name: string; email: string | null } | null }) {
  const name = user?.name ?? "Guest";
  const detail = user ? (user.email ?? "Signed in") : "Not signed in";
  return (
    <div
      title={`${name} · ${detail}`}
      className="flex h-12 items-center gap-2 overflow-hidden p-2 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0"
    >
      <Avatar>
        <AvatarFallback>
          <User className="size-4" aria-hidden />
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </div>
      {user && <SignOutButton />}
    </div>
  );
}
