"use client";

import {
  type Announcements,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  KeyboardCode,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  PointerSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { type CSSProperties, type ReactNode, useState } from "react";
import type { Lane } from "@/lib/medication-lanes";
import { cn } from "@/lib/utils";

const MODIFIERS = [restrictToVerticalAxis, restrictToParentElement];
/** Not sideways: the handles are at the edge of a box that can scroll that way. */
const AUTO_SCROLL = { threshold: { x: 0, y: 0.2 } };
const INSTRUCTIONS = {
  draggable: "To move a medication, press space, then the arrow keys. Press space again to drop it, or escape to cancel.",
};

/**
 * The place of a row changes once its leading edge passes the middle of the next one. The
 * detection of dnd-kit compares the middle of both: a row with many lines, which stops at the edge
 * of the section, would never get past a last row with a single one.
 */
const byLeadingEdge: CollisionDetection = ({ active, collisionRect, droppableRects, droppableContainers }) => {
  const from = droppableRects.get(active.id);
  if (!from) return [];
  const others = droppableContainers
    .flatMap(({ id }) => {
      const rect = id === active.id ? undefined : droppableRects.get(id);
      return rect ? [{ id, top: rect.top, middle: rect.top + rect.height / 2 }] : [];
    })
    .sort((a, b) => a.top - b.top);
  const passed =
    collisionRect.top > from.top
      ? others.findLast((o) => o.top > from.top && o.middle <= collisionRect.bottom)
      : others.find((o) => o.top < from.top && o.middle >= collisionRect.top);
  return [{ id: passed?.id ?? active.id }];
};

/** One place per key press. The getter of dnd-kit looks for the closest corners, which can skip a low row. */
const nextPlace: KeyboardCoordinateGetter = (event, { active, currentCoordinates, context }) => {
  const step = event.code === KeyboardCode.Down ? 1 : event.code === KeyboardCode.Up ? -1 : 0;
  if (step === 0) return;
  event.preventDefault();
  const { droppableRects, collisionRect, over } = context;
  const from = droppableRects.get(active);
  if (!from || !collisionRect) return;
  const places = [...droppableRects].sort(([, a], [, b]) => a.top - b.top);
  const to = places[places.findIndex(([id]) => id === (over?.id ?? active)) + step]?.[1];
  if (!to) return;
  // Below its own place, the row ends where the other one did.
  return { ...currentCoordinates, y: to.top > from.top ? to.bottom - collisionRect.height : to.top };
};

/** The lanes of one section, which can be put in another order by dragging the handle of a row. */
export function SortableLanes({
  id,
  lanes,
  nameOf,
  onOrder,
  children,
}: {
  /** Unique on the page. */
  id: string;
  lanes: Lane[];
  nameOf: (lane: Lane) => string;
  /** The keys of all these lanes, in their new order. */
  onOrder: (keys: string[]) => void;
  children: (lane: Lane) => ReactNode;
}) {
  const [dragging, setDragging] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: nextPlace }));
  const keys = lanes.map((l) => l.key);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(false);
    if (over && over.id !== active.id) onOrder(arrayMove(keys, keys.indexOf(String(active.id)), keys.indexOf(String(over.id))));
  };

  // The default ones read out the keys.
  const name = (key: UniqueIdentifier) => {
    const lane = lanes.find((l) => l.key === key);
    return lane ? nameOf(lane) : "";
  };
  const place = (key: UniqueIdentifier) => `position ${keys.indexOf(String(key)) + 1} of ${keys.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}, ${place(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} is at ${place(over.id)}.` : undefined),
    onDragEnd: ({ active, over }) => `Dropped ${name(active.id)} at ${place((over ?? active).id)}.`,
    onDragCancel: ({ active }) => `Cancelled. ${name(active.id)} is back at ${place(active.id)}.`,
  };

  return (
    <DndContext
      // Or it is generated, and differs between server and browser.
      id={id}
      sensors={sensors}
      collisionDetection={byLeadingEdge}
      modifiers={MODIFIERS}
      autoScroll={AUTO_SCROLL}
      accessibility={{ announcements, screenReaderInstructions: INSTRUCTIONS }}
      onDragStart={() => setDragging(true)}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragging(false)}
    >
      <SortableContext items={keys} strategy={verticalListSortingStrategy}>
        {/* Holds nothing else, as a row can be dragged as far as it reaches. No tooltips or other handles on the way. */}
        <div className={cn(dragging && "cursor-grabbing [&_*]:pointer-events-none!")}>
          {lanes.map((l) => (
            <SortableLane key={l.key} id={l.key} name={nameOf(l)} disabled={lanes.length < 2}>
              {children(l)}
            </SortableLane>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/** Two columns of dots, as on a grip icon, in the text color. `round`: only whole dots, whatever the height of the row. */
const DOTS: CSSProperties = {
  backgroundImage: "radial-gradient(circle, currentColor 1px, transparent 1.25px)",
  backgroundSize: "4px 4px",
  backgroundRepeat: "repeat round",
};

function SortableLane({
  id,
  name,
  disabled,
  children,
}: {
  id: string;
  name: string;
  /** There is nothing to change places with. */
  disabled: boolean;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  return (
    // Only positioned while it is dragged: the lines through dates are drawn between the rows and their labels.
    // The handle therefore shares the one cell of a grid with the row, instead of lying over it by its position.
    <div
      ref={setNodeRef}
      className={cn(
        "group/lane grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1]",
        isDragging && "relative z-[2] bg-background shadow-md",
      )}
      // Without its scale, which would stretch a row to the height of the one it changes places with.
      style={{ transform: transform ? `translateY(${Math.round(transform.y)}px)` : undefined, transition }}
    >
      {!disabled && (
        // The left edge of the row, up to the name. The dots are narrower than an icon, which would crowd the class color.
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Move ${name}`}
          title="Drag to change the order"
          className="group/edge z-[1] mt-px w-6 cursor-grab touch-none outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span
            className={cn(
              "block h-full w-2 transition-[color,opacity] duration-100 motion-reduce:transition-none",
              isDragging
                ? "text-foreground/80"
                : "text-foreground/35 opacity-0 group-hover/edge:text-foreground/80 group-hover/lane:opacity-100 group-focus-visible/edge:text-foreground group-focus-visible/edge:opacity-100 pointer-coarse:opacity-100",
            )}
            style={DOTS}
          />
        </button>
      )}
      {children}
    </div>
  );
}
