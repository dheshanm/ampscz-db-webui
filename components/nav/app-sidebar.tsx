"use client";

import { ChartColumn, ClipboardList, Database, LayoutDashboard, Users } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import Link from "@/components/nav/app-link";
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
  return (
    <NavItems
      active={(href) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`))}
    />
  );
}

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/">
                <div className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <Database className="size-4" />
                </div>
                <div className="grid leading-tight">
                  <span className="font-semibold">AMPSCZ Forms</span>
                  <span className="text-xs text-muted-foreground">Read-only viewer</span>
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
      <SidebarFooter className="px-3 pb-3 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
        <span>
          Press <Kbd>⌘K</Kbd> to jump
        </span>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
