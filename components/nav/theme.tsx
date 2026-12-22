"use client";

import { Moon, Sun } from "lucide-react";
import { useLayoutEffect } from "react";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { DARK_QUERY, isDark, parseTheme, type Theme, THEME_KEY } from "@/lib/theme";

function readTheme(): Theme | null {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return null; // storage blocked
  }
}

/** Switches to the opposite of what is showing now, and remembers it. */
function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  } catch {
    // Storage blocked: the switch still holds until the page is reloaded.
  }
}

/**
 * Keeps <html> in step with the saved choice, the operating system and other tabs.
 * Rendered by the layout, not the sidebar, which is unmounted on mobile while closed.
 */
export function ThemeSync() {
  // The inline script has already set the class; applying it again on mount is for
  // development, where React's Strict Mode remount clears it.
  useLayoutEffect(() => {
    const system = window.matchMedia(DARK_QUERY);
    const apply = () => document.documentElement.classList.toggle("dark", isDark(readTheme(), system.matches));
    apply();
    system.addEventListener("change", apply);
    window.addEventListener("storage", apply); // another tab switched
    return () => {
      system.removeEventListener("change", apply);
      window.removeEventListener("storage", apply);
    };
  }, []);

  return null;
}

/** Name of the theme showing now. Chosen by CSS: the server doesn't know it, so state would be wrong until hydration. */
function ThemeName() {
  return (
    <span>
      <span className="sr-only">Theme: </span>
      <span className="dark:hidden">Light</span>
      <span className="hidden dark:inline">Dark</span>
    </span>
  );
}

/** Sidebar row that shows the current theme and switches to the other one. */
export function ThemeToggle() {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip={{ children: <ThemeName /> }} onClick={toggleTheme}>
        <Sun className="dark:hidden" />
        <Moon className="hidden dark:block" />
        <ThemeName />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
