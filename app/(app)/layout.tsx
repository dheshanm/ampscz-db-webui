import { Suspense } from "react";
import { CommentsPanel } from "@/components/annotations/comments-panel";
import { CommentsProvider } from "@/components/annotations/comments-provider";
import { AppSidebar } from "@/components/nav/app-sidebar";
import { CommandMenu } from "@/components/nav/command-menu";
import { UserCard } from "@/components/nav/user-card";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { getViewer } from "@/lib/session";

export default function AppLayout({ children, header }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <AppSidebar
        userCard={
          <Suspense fallback={<UserCard />}>
            <CurrentUserCard />
          </Suspense>
        }
      />
      <CommentsProvider>
        <SidebarInset className="min-w-0">
          <header className="@container/header sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur">
            <SidebarTrigger />
            {/* The page's title or subject: every route has its own page in @header. */}
            <div className="min-w-0 flex-1">{header}</div>
            <CommandMenu />
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        </SidebarInset>
        {/* Reads the URL, which isn't known while the shell is prerendered. */}
        <Suspense fallback={null}>
          <CommentsPanel />
        </Suspense>
      </CommentsProvider>
      <Toaster />
    </SidebarProvider>
  );
}

async function CurrentUserCard() {
  const { user } = await getViewer();
  return <UserCard user={user} />;
}
