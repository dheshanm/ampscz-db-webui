"use client";

import type { Editor } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { exitSuggestion, type SuggestionKeyDownProps, type SuggestionProps } from "@tiptap/suggestion";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { Command, CommandGroup, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { MarkText, MarkWords } from "@/components/mark-text";
import {
  isDoseWord,
  matchedMember,
  matchSuggestions,
  queryWords,
  type EntryKey,
  type RefKey,
  refId,
  type Suggestion,
  suggestionFor,
} from "@/lib/annotations/refs";
import { familyByKey } from "@/lib/medications";
import { cn } from "@/lib/utils";
import { ClassSquare } from "../medications/class-square";
import { type Picker, setPicker, setPointedMed } from "./pointed";

/** What the editor keeps of a mention (see RefMention in ./composer). */
export interface MentionAttrs {
  ref: RefKey | null;
  label: string;
  /** ClassFamily key, for the coloured square. */
  family: string | null;
}

interface MenuState {
  items: Suggestion[];
  query: string;
  index: number;
  /** Scroll to the marked item. Not when the mouse marked it: it would move away. */
  follow: boolean;
  /** The user has chosen the marked item, rather than just opened the list. */
  active: boolean;
  /** Entry whose bar on the timeline the pointer is on. The search can have left it out of `items`. */
  bar: EntryKey | null;
  /** Shown instead of a list. */
  message: string | null;
  pick: ((item: Suggestion) => void) | null;
}

const CLOSED: MenuState = { items: [], query: "", follow: true, active: false, bar: null, index: 0, message: null, pick: null };

/** A form can have thousands. */
const MAX_VARIABLES = 40;

/**
 * Before the marker goes back from a bar that the pointer left: not yet on the way to the next one, or
 * while the arrow of the tooltip slides under the pointer.
 */
const LEAVE_MS = 250;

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
    // Now rather than after the @. A failure is reported then.
    load(url).catch(() => {});
  };
  get = () => this.state;
  isOpen = () => this.state.items.length > 0 || this.state.message !== null;
  close = () => {
    this.forgetBar();
    this.set(CLOSED);
  };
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
    // For the timeline
    const marked = state.active ? (state.bar ?? state.items[state.index]?.key) : undefined;
    setPointedMed(this, marked && marked.kind !== "variable" ? marked : null);
    setPicker(this, state.items.length > 0 ? this.picker : null);
  }

  private all: Suggestion[] = [];
  /** Before the pointer was on a bar. Enter must not pick what it only passed. */
  private resume: MenuState | null = null;
  /** Pending `leaveBar`. */
  private leaving: ReturnType<typeof setTimeout> | null = null;
  private stay() {
    if (this.leaving !== null) clearTimeout(this.leaving);
    this.leaving = null;
  }
  private leaveBar = () => {
    this.stay();
    const resume = this.resume;
    this.resume = null;
    if (resume) this.set(resume);
  };
  /** The user goes on without the bar. */
  private forgetBar() {
    this.stay();
    this.resume = null;
  }
  private picker: Picker = {
    hover: (entry) => {
      this.stay();
      if (entry === null) {
        this.leaving = setTimeout(this.leaveBar, LEAVE_MS);
        return;
      }
      if (this.state.bar && refId(this.state.bar) === refId(entry)) return;
      this.resume ??= this.state;
      const item = suggestionFor(this.all, entry);
      const index = item ? this.resume.items.indexOf(item) : -1;
      this.set({ ...this.resume, index: index < 0 ? this.resume.index : index, active: true, bar: entry });
    },
    pick: (entry) => {
      const item = suggestionFor(this.all, entry);
      if (item) this.state.pick?.(item);
    },
  };

  private show = (props: SuggestionProps<Suggestion, MentionAttrs>) => {
    // The last list stays until the next one is there, or it would flicker with every letter.
    if (props.loading) return;
    this.editor = props.editor;
    this.forgetBar();
    const message = props.items.length > 0 ? null : this.failed ? "The list can't be loaded right now." : null;
    this.set({
      items: props.items,
      query: props.query,
      follow: true,
      active: props.query !== "",
      bar: null,
      index: 0,
      message: message ?? this.emptyText(props),
      pick: ({ key, label, family }) => props.command({ ref: key, label, family: family ?? null }),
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
        this.all = all;
        return matchSuggestions(all, query, MAX_VARIABLES);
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

  /** Marks an item, for the mouse. */
  mark = (id: string) => {
    const index = this.state.items.findIndex((s) => refId(s.key) === id);
    if (index < 0 || (index === this.state.index && this.state.active)) return;
    this.forgetBar();
    this.set({ ...this.state, index, follow: false, active: true, bar: null });
  };

  /** True if the key was for the list. */
  private onKey(key: string): boolean {
    // The pointer has left the bar just now.
    if (this.leaving !== null) this.leaveBar();
    const { items, index, pick } = this.state;
    if (items.length === 0) return false;
    if (key === "ArrowDown" || key === "ArrowUp") {
      const step = key === "ArrowDown" ? 1 : -1;
      this.forgetBar();
      this.set({
        ...this.state,
        index: (index + step + items.length) % items.length,
        follow: true,
        active: true,
        bar: null,
      });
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
export function MentionList({ menu, hint, children }: { menu: MentionMenu; hint?: string; children: ReactNode }) {
  const { items, query, index, follow, message, pick } = useSyncExternalStore(menu.subscribe, menu.get, menu.get);
  const list = useRef<HTMLDivElement>(null);
  // `Command` only scrolls for its own keys, which stay in the text box here.
  useEffect(() => {
    if (!follow) return;
    if (index === 0) list.current?.scrollTo({ top: 0 });
    else list.current?.querySelectorAll("[cmdk-item]")[index]?.scrollIntoView({ block: "nearest" });
  }, [items, index, follow]);
  const words = queryWords(query);
  const groups = [
    { heading: <MedicationsHeading />, items: items.filter((s) => s.key.kind !== "variable") },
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
          <Command shouldFilter={false} value={items[index] && refId(items[index].key)} onValueChange={menu.mark}>
            <CommandList ref={list}>
              {/* A digit would be marked in every date, where it wasn't searched. */}
              <MarkWords words={words.filter((w) => !isDoseWord(w))}>
                {groups.map((g) => (
                  <CommandGroup key={g.items[0].key.kind === "variable" ? "variables" : "medications"} heading={g.heading}>
                    {g.items.map((s) => (
                      <CommandItem
                        key={refId(s.key)}
                        value={refId(s.key)}
                        onSelect={() => pick?.(s)}
                        // No room for the tick of the stock item
                        className="[&>svg]:hidden"
                      >
                        {s.key.kind === "variable" ? (
                          <VariableItem suggestion={s} />
                        ) : (
                          <MedicationItem suggestion={s} nested={isNested(s, items)} member={matchedMember(s, words)} />
                        )}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
              </MarkWords>
            </CommandList>
            {hint && <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{hint}</p>}
          </Command>
        )}
      </PopoverContent>
    </Popover>
  );
}

function MedicationsHeading() {
  return (
    <span className="flex items-center justify-between gap-2">
      Medications
      <span className="text-[11px] font-normal">Shading: first → last entry</span>
    </span>
  );
}

/** An entry listed below its drug. */
const isNested = ({ key }: Suggestion, items: Suggestion[]) =>
  key.kind === "entry" && items.some((s) => s.key.kind === "drug" && s.key.medId === key.medId);

function MedicationItem({
  suggestion: { name, detail, dates, family: familyKey, steps },
  nested,
  member,
}: {
  suggestion: Suggestion;
  nested: boolean;
  member: string | null;
}) {
  const family = familyByKey(familyKey);
  // The usual grey is too weak on the shading (2.4:1).
  return (
    <>
      {family && steps && <Steps {...steps} color={family.color} />}
      <span className="relative grid min-w-0 flex-1">
        {!nested && (
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate">
              {family && <ClassSquare family={family} />}
              <MarkText>{name}</MarkText>
              {member && (
                <span className="text-foreground/80">
                  {" ("}
                  <MarkText>{member}</MarkText>)
                </span>
              )}
            </span>
            <span className="max-w-32 shrink-0 truncate text-xs text-foreground/80">{family?.label}</span>
          </span>
        )}
        {/* In full: the dates may be all that tells two entries apart. */}
        <span className={cn("text-xs tabular-nums", nested ? "pl-7" : "pl-3.5 text-foreground/80")}>
          <MarkText>{detail}</MarkText>
          {dates && (
            <>
              {" · "}
              <span className="whitespace-nowrap">
                <MarkText>{dates}</MarkText>
              </span>
            </>
          )}
        </span>
      </span>
    </>
  );
}

/**
 * Behind the text: which of the drug's entries this is. Equal steps rather than dates, on which
 * a course of a week next to one of three years can't be seen.
 */
function Steps({ at, of, color }: { at: number[]; of: number; color: string }) {
  return (
    <span className="absolute inset-0.5" aria-hidden>
      {at.map((i) => (
        <span
          key={i}
          className="absolute inset-y-0 rounded-sm opacity-18 group-data-[selected=true]/command-item:opacity-30"
          style={{ background: color, left: `${(i / of) * 100}%`, width: `calc(${100 / of}% - 2px)` }}
        />
      ))}
    </span>
  );
}

function VariableItem({ suggestion: { name, detail } }: { suggestion: Suggestion }) {
  return (
    <span className="grid min-w-0">
      <span className="truncate font-mono text-xs">
        <MarkText>{name}</MarkText>
      </span>
      {detail && (
        <span className="truncate text-xs text-muted-foreground">
          <MarkText>{detail}</MarkText>
        </span>
      )}
    </span>
  );
}
