"use client";

import { Flag, MessageSquare, Star } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { type ComponentProps, useId, useLayoutEffect, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "@/components/nav/app-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { featureSubject, restoreFlag, setFlag, unfeatureSubject } from "@/lib/annotations/actions";
import type { FeaturedMark, FlagMark } from "@/lib/annotations/marks";
import type { ThreadItem } from "@/lib/annotations/thread";
import { CAPTION_MAX } from "@/lib/annotations/validate";
import { fmtLocalTime } from "@/lib/format";
import { withoutScope } from "@/lib/routes";
import { cn, SELECTED } from "@/lib/utils";
import { COMMENTS_PANEL_ID, type Thread, useComments } from "./comments-provider";
import { save } from "./save";

/** What people wrote about a subject, in the app header: flag for review, featured as an example, comments. */
export function SubjectMarks({
  subjectId,
  flag,
  featured,
  thread,
  viewerId,
}: {
  subjectId: string;
  flag: FlagMark | null;
  featured: FeaturedMark | null;
  thread: ThreadItem[];
  /** Null if they have to sign in again before they can write. */
  viewerId: string | null;
}) {
  return (
    <div className="flex items-center gap-1">
      <FlagButton subjectId={subjectId} flag={flag} />
      <FeatureButton subjectId={subjectId} featured={featured} />
      <CommentsButton subjectId={subjectId} thread={thread} viewerId={viewerId} />
    </div>
  );
}

/** Opens the panel, and gives it the thread: the panel is part of the layout, which doesn't know the subject. */
function CommentsButton({ subjectId, thread, viewerId }: Thread) {
  const { open, setOpen, show } = useComments();
  useLayoutEffect(() => show({ subjectId, thread, viewerId }), [show, subjectId, thread, viewerId]);
  const n = thread.filter((t) => t.kind === "comment").length;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="outline"
          size={n > 0 ? "sm" : "icon-sm"}
          aria-expanded={open}
          aria-controls={COMMENTS_PANEL_ID}
          aria-label={n > 0 ? `Comments (${n})` : "Comments"}
          className={cn("tabular-nums", open ? SELECTED : n === 0 && "text-muted-foreground")}
          onClick={() => setOpen(!open)}
        >
          <MessageSquare />
          {n > 0 && n}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{open ? "Close comments" : n > 0 ? "Read and write comments" : "Write a comment"}</TooltipContent>
    </Tooltip>
  );
}

function MarkButton({ on, className, ...props }: ComponentProps<typeof Button> & { on: boolean }) {
  return (
    <Button
      variant="outline"
      size="icon-sm"
      className={cn(on ? cn(SELECTED, "[&_svg]:fill-current") : "text-muted-foreground", className)}
      {...props}
    />
  );
}

function FlagButton({ subjectId, flag }: { subjectId: string; flag: FlagMark | null }) {
  const [, startTransition] = useTransition();
  const [on, setOn] = useOptimistic(flag !== null);

  const change = () =>
    startTransition(async () => {
      setOn(!on);
      if (!(await save(setFlag(subjectId, !on))) || !on) return;
      toast(`Flag of ${subjectId} cleared`, {
        action: { label: "Undo", onClick: () => void save(restoreFlag(subjectId)) },
      });
    });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <MarkButton on={on} aria-pressed={on} aria-label="Flag for review" onClick={change}>
          <Flag />
        </MarkButton>
      </TooltipTrigger>
      <TooltipContent>
        {on ? (
          <span>
            Flagged for review{flag && ` by ${flag.by}, ${fmtLocalTime(flag.at)}`}
            <br />
            Click to clear, for everyone
          </span>
        ) : (
          "Flag for review, for everyone to see"
        )}
      </TooltipContent>
    </Tooltip>
  );
}

function FeatureButton({ subjectId, featured }: { subjectId: string; featured: FeaturedMark | null }) {
  const [open, setOpen] = useState(false);
  const label = featured ? `Featured: ${featured.caption}` : "Feature as an example";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <MarkButton on={featured !== null} aria-label={label} className="hidden @min-[26rem]/header:inline-flex">
              <Star />
            </MarkButton>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <PopoverContent align="start" className="w-80 whitespace-normal">
        <FeatureForm subjectId={subjectId} featured={featured} onDone={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

function FeatureForm({ subjectId, featured, onDone }: { subjectId: string; featured: FeaturedMark | null; onDone: () => void }) {
  const id = useId();
  const here = withoutScope(usePathname(), useSearchParams().toString());
  const [caption, setCaption] = useState(featured?.caption ?? "");
  const [moveHere, setMoveHere] = useState(false);
  const [pending, startTransition] = useTransition();
  const elsewhere = featured !== null && featured.path !== here;

  const run = (action: () => ReturnType<typeof featureSubject>) =>
    startTransition(async () => {
      if (await save(action())) onDone();
    });

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => featureSubject(subjectId, caption, elsewhere && !moveHere ? featured.path : here));
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={`${id}-caption`} className="font-medium">
          Example of
        </label>
        <Input
          id={`${id}-caption`}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={CAPTION_MAX}
          placeholder="Several dose changes of one drug"
          autoComplete="off"
        />
        <p className="text-xs text-muted-foreground">
          {featured
            ? `Featured by ${featured.by}, ${fmtLocalTime(featured.at)}.`
            : "Shown to everyone on the Overview, with a link to the page you are on."}
        </p>
      </div>
      {elsewhere && (
        <div className="grid gap-1.5 text-xs">
          <label className="flex items-center gap-2">
            <Switch size="sm" checked={moveHere} onCheckedChange={setMoveHere} />
            Link to this page instead
          </label>
          <Link href={featured.path} className="w-fit text-muted-foreground underline underline-offset-2" onClick={onDone}>
            Open the page it links to now
          </Link>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending || caption.trim() === ""}>
          {pending && <Spinner />}
          {featured ? "Save" : "Feature"}
        </Button>
        {featured && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => unfeatureSubject(subjectId))}
          >
            Remove
          </Button>
        )}
      </div>
    </form>
  );
}
