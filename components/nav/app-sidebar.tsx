"use client";

import { ChartColumn, ClipboardList, Database, LayoutDashboard, Scale, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import Link from "@/components/nav/app-link";
import { ThemeToggle } from "@/components/nav/theme";
import { Kbd } from "@/components/ui/kbd";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

/**
 * Top-level sections. Future modules (e.g. medications) add an entry here and,
 * if subject-scoped, a tab in lib/subject-views.ts.
 */
const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/subjects", label: "Subjects", icon: Users },
  { href: "/forms", label: "Forms", icon: ClipboardList },
  { href: "/explore", label: "Explore", icon: ChartColumn },
  { href: "/equivalents", label: "Dose equivalents", icon: Scale },
];

function NavItems({ active }: { active: (href: string) => boolean }) {
  return (
    <SidebarMenu>
      {NAV.map((item) => (
        <SidebarMenuItem key={item.href}>
          <SidebarMenuButton asChild isActive={active(item.href)} tooltip={item.label}>
            <Link href={item.href}>
              <item.icon />
              <span>{item.label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

function ActiveNavItems() {
  const pathname = usePathname();
  return <NavItems active={(href) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`))} />;
}

/** `userCard` and `version` come from the layout, because only the server can read the session and the settings. */
export function AppSidebar({ userCard, version }: { userCard: ReactNode; version: ReactNode }) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/">
                <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Database className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">AMPSCZ Forms</span>
                  <span className="truncate text-xs text-muted-foreground">Forms data viewer</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {/* usePathname suspends on dynamic routes under Cache Components */}
            <Suspense fallback={<NavItems active={() => false} />}>
              <ActiveNavItems />
            </Suspense>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <span className="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Press <Kbd>⌘K</Kbd> to jump
        </span>
        <SidebarMenu>
          <ThemeToggle />
          <SidebarMenuItem>{userCard}</SidebarMenuItem>
        </SidebarMenu>
        <div className="flex px-2 group-data-[collapsible=icon]:hidden">{version}</div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
