import { User } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

/**
 * Who is using the app. A placeholder until there is a sign-in: then read the
 * session in a server component behind <Suspense>, with this guest card as the
 * fallback, so pages still prerender.
 */
export function UserCard({ name = "Guest", detail = "Not signed in" }: { name?: string; detail?: string }) {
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
      <div className="grid flex-1 text-left text-sm leading-tight">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </div>
    </div>
  );
}
