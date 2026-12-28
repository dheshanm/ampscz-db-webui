"use client";

import type { Editor } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { exitSuggestion, type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { type ReactNode, useSyncExternalStore } from "react";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { matchSuggestions, type RefKey, refId, type Suggestion } from "@/lib/annotations/refs";
import { cn } from "@/lib/utils";

/** What the editor keeps of a mention (see RefMention in ./composer). */
export interface MentionAttrs {
  ref: RefKey | null;
  label: string;
}

interface MenuState {
  items: Suggestion[];
  index: number;
  /** Shown instead of a list. */
  message: string | null;
  pick: ((item: Suggestion) => void) | null;
}

const CLOSED: MenuState = { items: [], index: 0, message: null, pick: null };

/** A form can have thousands of variables. */
const MAX_ITEMS = 40;

/** Lists loaded so far, by URL. */
const lists = new Map<string, Promise<Suggestion[]>>();

function load(url: string): Promise<Suggestion[]> {
  const known = lists.get(url);
  if (known) return known;
  const list = fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${r.status}`);
    return r.json() as Promise<Suggestion[]>;
  });
  lists.set(url, list);
  list.catch(() => lists.delete(url));
  return list;
}

/**
 * State of the list that opens after `@`. Outside React, because the editor calls it: its
 * extensions are set up once and would keep the functions of the first render.
 */
export class MentionMenu {
  private url = "";
  private state = CLOSED;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  /** Where the list comes from: depends on the page, which can change while the editor is open. */
  setUrl = (url: string) => {
    this.url = url;
  };
  get = () => this.state;
  isOpen = () => this.state.items.length > 0 || this.state.message !== null;
  close = () => this.set(CLOSED);
  /** For Escape. Also tells the editor, or the next letter would open the list again. */
  dismiss = () => {
    if (this.editor) exitSuggestion(this.editor.view, this.pluginKey);
    this.close();
  };
  private pluginKey = new PluginKey("mention");
  private editor: Editor | null = null;

  private set(state: MenuState) {
    this.state = state;
    this.listeners.forEach((l) => l());
  }

  private show = (props: SuggestionProps<Suggestion, MentionAttrs>) => {
    // The last list stays until the next one is there, or it would flicker with every letter.
    if (props.loading) return;
    this.editor = props.editor;
    const message = props.items.length > 0 ? null : this.failed ? "The list can't be loaded right now." : null;
    this.set({
      items: props.items,
      index: 0,
      message: message ?? this.emptyText(props),
      pick: ({ key, label }) => props.command({ ref: key, label }),
    });
  };
  private failed = false;
  private emptyText = ({ items, query }: SuggestionProps<Suggestion>) =>
    items.length === 0 && query === "" ? "This subject has no medications to mention." : null;

  suggestion = {
    pluginKey: this.pluginKey,
    // Names have spaces. Without a match the list closes, so an @ in a sentence is just that.
    allowSpaces: true,
    allowedPrefixes: [" ", "("],
    items: async ({ query }: { query: string }) => {
      try {
        const all = await load(this.url);
        this.failed = false;
        return matchSuggestions(all, query, MAX_ITEMS);
      } catch {
        this.failed = true;
        return [];
      }
    },
    render: () => ({
      onStart: this.show,
      onUpdate: this.show,
      onExit: this.close,
      onKeyDown: ({ event }: SuggestionKeyDownProps) => this.onKey(event.key),
    }),
  };

  /** True if the key was for the list. */
  private onKey(key: string): boolean {
    const { items, index, pick } = this.state;
    if (items.length === 0) return false;
    if (key === "ArrowDown" || key === "ArrowUp") {
      const step = key === "ArrowDown" ? 1 : -1;
      this.set({ ...this.state, index: (index + step + items.length) % items.length });
      return true;
    }
    if (key === "Enter" || key === "Tab") {
      pick?.(items[index]);
      return true;
    }
    return false;
  }
}

/** The list, next to `children` (the text box). The focus stays in the text box. */
export function MentionList({ menu, children }: { menu: MentionMenu; children: ReactNode }) {
  const { items, index, message, pick } = useSyncExternalStore(menu.subscribe, menu.get, menu.get);
  const groups = [
    { heading: "Medications", items: items.filter((s) => s.key.kind !== "variable") },
    { heading: "Variables in this form", items: items.filter((s) => s.key.kind === "variable") },
  ].filter((g) => g.items.length > 0);
  return (
    <Popover open={items.length > 0 || message !== null}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent
        side="top"
        align="start"
        className="w-(--radix-popover-trigger-width) gap-0 p-0"
        aria-label="Mention"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        // Comes here first, and counts as handled for the editor.
        onEscapeKeyDown={menu.dismiss}
        // Would take the focus from the text box
        onMouseDown={(e) => e.preventDefault()}
      >
        {message ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">{message}</p>
        ) : (
          <Command shouldFilter={false} value={items[index] && refId(items[index].key)}>
            <CommandList>
              {groups.map((g) => (
                <CommandGroup key={g.heading} heading={g.heading}>
                  {g.items.map((s) => (
                    <CommandItem key={refId(s.key)} value={refId(s.key)} onSelect={() => pick?.(s)}>
                      <SuggestionText suggestion={s} nested={isNested(s, items)} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** An entry listed below its drug. */
const isNested = ({ key }: Suggestion, items: Suggestion[]) =>
  key.kind === "entry" && items.some((s) => s.key.kind === "drug" && s.key.medId === key.medId);

function SuggestionText({ suggestion: { key, label, detail }, nested }: { suggestion: Suggestion; nested: boolean }) {
  // The label of an entry ends with its detail.
  const name = key.kind === "variable" ? key.field : key.kind === "entry" ? label.slice(0, -` · ${detail}`.length) : label;
  if (nested) return <span className="min-w-0 truncate pl-4 text-xs tabular-nums">{detail}</span>;
  return (
    <span className="grid min-w-0">
      <span className={cn("truncate", key.kind === "variable" && "font-mono text-xs")}>{name}</span>
      {detail && <span className="truncate text-xs text-muted-foreground tabular-nums">{detail}</span>}
    </span>
  );
}
