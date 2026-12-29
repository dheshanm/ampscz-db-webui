"use client";

import { Flag, Link2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import Link from "@/components/nav/app-link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { deleteComment, editComment } from "@/lib/annotations/actions";
import { commentToDoc, splitMentions } from "@/lib/annotations/comment-text";
import { pageLabel } from "@/lib/annotations/page-label";
import { initials, type ThreadComment } from "@/lib/annotations/thread";
import { fmtLocalTime } from "@/lib/format";
import { pickScope, withNote, withScope } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { RefLink } from "./ref-link";
import { save } from "./save";

const Composer = dynamic(() => import("./composer"), { ssr: false });

/**
 * `own`: written by the viewer, who can then edit and delete it. `linked`: the URL points to it.
 * `marked`: about the variable that is being commented on.
 */
export function Comment({
  comment,
  own,
  linked,
  marked,
}: {
  comment: ThreadComment;
  own: boolean;
  linked: boolean;
  marked: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const mentions = comment.refs.filter((r) => r.inline);
  const about = comment.refs.find((r) => !r.inline);
  const scope = pickScope(Object.fromEntries(useSearchParams()));
  return (
    <article
      data-comment={comment.id}
      data-marked={marked || undefined}
      className={cn(
        "group/comment flex gap-2.5 rounded-lg p-2",
        marked && "bg-muted/60",
        linked && "bg-primary/5 ring-2 ring-primary/60 ring-inset",
      )}
    >
      <Avatar size="sm" className="mt-0.5">
        <AvatarFallback aria-hidden>{initials(comment.author)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex min-h-6 items-center gap-2">
          <span className="truncate font-medium">{comment.author}</span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {fmtLocalTime(comment.at)}
            {comment.editedAt && <span title={`Edited ${fmtLocalTime(comment.editedAt)}`}> · edited</span>}
          </span>
          {!editing && (
            <CommentMenu
              comment={comment}
              // A variable is found by its own link, unless the form no longer has it.
              path={about && !about.problem ? about.path : comment.path}
              own={own}
              onEdit={() => setEditing(true)}
            />
          )}
        </div>
        {comment.flagNote && (
          <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
            <Flag className="size-3 shrink-0 fill-current" aria-hidden />
            {comment.flagNote === "set" ? "Flagged the subject" : "Why it was flagged"}
          </p>
        )}
        {about && (
          <p className="mb-1 text-xs text-muted-foreground">
            On <RefLink to={about} writtenOn={comment.path} />
          </p>
        )}
        {editing ? (
          <Composer
            autoFocus
            initial={commentToDoc(comment.body, mentions)}
            label="Edit note"
            submitLabel="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (text) => {
              const saved = await save(editComment(comment.id, text));
              if (saved) setEditing(false);
              return saved;
            }}
          />
        ) : (
          <>
            <p className="wrap-anywhere whitespace-pre-wrap">
              {splitMentions(comment.body, mentions).map((part, i) =>
                typeof part === "string" ? part : <RefLink key={i} to={part} writtenOn={comment.path} />,
              )}
            </p>
            {/* The variable is on that page. */}
            {!about && (
              <Link
                href={withScope(comment.path, scope)}
                title="The page this was written on"
                className="mt-0.5 inline-block text-xs text-muted-foreground hover:underline"
              >
                {pageLabel(comment.path)}
              </Link>
            )}
          </>
        )}
      </div>
    </article>
  );
}

function CommentMenu({
  comment,
  path,
  own,
  onEdit,
}: {
  comment: ThreadComment;
  /** The page that a link to the comment opens. */
  path: string;
  own: boolean;
  onEdit: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + withNote(path, comment.id));
      toast("Link copied");
    } catch {
      toast.error("The browser doesn't allow copying here.");
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`More for the note by ${comment.author}`}
            className="ml-auto text-muted-foreground"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          // The focus goes to the text box or the dialog instead.
          onCloseAutoFocus={(e) => (own ? e.preventDefault() : undefined)}
        >
          <DropdownMenuItem onSelect={() => void copyLink()}>
            <Link2 /> Copy link
          </DropdownMenuItem>
          {own && (
            <>
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
                <Trash2 /> Delete…
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>
              It disappears for everyone. You can&apos;t bring it back from here.
              {comment.flagNote && " This doesn't change the flag."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              onClick={() => startTransition(async () => void (await save(deleteComment(comment.id))))}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
