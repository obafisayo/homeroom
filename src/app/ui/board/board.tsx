"use client";

import { type PointerEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Ink } from "./ink";
import { useMarks } from "./marks";
import { StickyNotes } from "./notes";
import { Panel, type PanelName } from "./panel";
import { type Tool, Tray } from "./tray";

const LEAST = 0.3;
const MOST = 2;
const clamp = (zoom: number) => Math.min(MOST, Math.max(LEAST, zoom));

type Props = {
  classNumber: number;
  panel: PanelName | null;
  openPanel: (name: PanelName | null) => void;
  /** What the open panel shows. */
  side: ReactNode;
  children: ReactNode;
};

/**
 * The whiteboard. It is an ordinary scrolling area with an ordinary page inside, so the keyboard, screen readers
 * and links to a section all work. On a phone it has no zoom and no pens, and the page inside is a list.
 */
export function Board({ classNumber, panel, openPanel, side, children }: Props) {
  const view = useRef<HTMLElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [zoom, setZoom] = useState(1);
  /** The point of the board to keep still while the zoom changes, and where it is on the screen. */
  const anchor = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const { marks, change, undo, canUndo } = useMarks(classNumber);

  const zoomTo = (next: number, left?: number, top?: number) => {
    const box = view.current;
    if (!box) return;
    const at = { left: left ?? box.clientWidth / 2, top: top ?? box.clientHeight / 2 };
    anchor.current = { ...at, x: (box.scrollLeft + at.left) / zoom, y: (box.scrollTop + at.top) / zoom };
    setZoom(clamp(next));
  };
  const zoomNow = useRef(zoomTo);
  zoomNow.current = zoomTo;

  useLayoutEffect(() => {
    const point = anchor.current;
    if (!view.current || !point) return;
    view.current.scrollTo(point.x * zoom - point.left, point.y * zoom - point.top);
    anchor.current = null;
  }, [zoom]);

  // Pinching a trackpad arrives as a wheel event with Ctrl held. React cannot stop the page zooming, so listen here.
  const latest = useRef(zoom);
  latest.current = zoom;
  useEffect(() => {
    const box = view.current;
    const pinch = (event: WheelEvent) => {
      if (!box || !(event.ctrlKey || event.metaKey) || !matchMedia("(min-width: 768px)").matches) return;
      event.preventDefault();
      const { left, top } = box.getBoundingClientRect();
      zoomNow.current(
        latest.current * Math.exp(-event.deltaY / 200),
        event.clientX - left,
        event.clientY - top,
      );
    };
    box?.addEventListener("wheel", pinch, { passive: false });
    return () => box?.removeEventListener("wheel", pinch);
  }, []);

  const fit = () => {
    const box = view.current;
    const page = world.current;
    if (!box || !page) return;
    setZoom(clamp(Math.min(box.clientWidth / page.offsetWidth, box.clientHeight / page.offsetHeight)));
    box.scrollTo(0, 0);
  };
  const addNote = () => {
    const box = view.current;
    if (!box) return;
    const id = crypto.randomUUID();
    // A little lower each time, so a new note never hides the last one.
    const shift = (marks.notes.length % 6) * 28;
    const x = Math.round((box.scrollLeft + box.clientWidth / 2) / zoom - 112 + shift);
    const y = Math.round((box.scrollTop + box.clientHeight / 3) / zoom + shift);
    change({ ...marks, notes: [...marks.notes, { id, x, y, text: "" }] });
    setTool("select");
    setTimeout(() => document.getElementById(`note-${id}`)?.focus({ preventScroll: true }), 50);
  };

  // Dragging an empty part of the board moves it. Text can still be selected.
  const isEmpty = (target: EventTarget) => (target as HTMLElement).dataset.board !== undefined;
  const down = (event: PointerEvent) => {
    if (tool === "select" && event.pointerType === "mouse" && event.button === 0 && isEmpty(event.target)) {
      event.preventDefault();
      drag.current = { x: event.clientX, y: event.clientY };
      view.current?.setPointerCapture(event.pointerId);
    }
  };
  const move = (event: PointerEvent) => {
    if (!drag.current) return;
    view.current?.scrollBy(drag.current.x - event.clientX, drag.current.y - event.clientY);
    drag.current = { x: event.clientX, y: event.clientY };
  };
  const release = () => {
    drag.current = null;
  };
  return (
    <div className="board flex min-h-0 grow flex-col md:border-[10px] md:border-b-0 md:border-metal">
      <div className="flex min-h-0 grow">
        <section
          ref={view}
          aria-label="Whiteboard"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling area must be reachable by keyboard
          tabIndex={0}
          className="relative min-h-0 min-w-0 grow md:overflow-auto"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <div
            ref={world}
            data-board
            style={{ "--zoom": zoom } as React.CSSProperties}
            className="board-world relative grid gap-y-10 md:w-max md:items-start md:gap-x-20 md:p-10"
          >
            {children}
            <Ink tool={tool} zoom={zoom} marks={marks} change={change} />
            <StickyNotes zoom={zoom} marks={marks} change={change} />
          </div>
        </section>
        {panel && (
          <Panel name={panel} close={() => openPanel(null)}>
            {side}
          </Panel>
        )}
      </div>
      <Tray
        {...{ tool, addNote, undo, canUndo, zoom, fit, panel, openPanel }}
        pick={setTool}
        zoomBy={(factor) => zoomTo(zoom * factor)}
      />
    </div>
  );
}

/** One part of the board. `width` is in pixels and only used on a wide screen. */
export const Area = ({ width, children }: { width: number; children: ReactNode }) => (
  <div
    data-board
    className="relative min-w-0 md:w-[--area]"
    style={{ "--area": `${width}px` } as React.CSSProperties}
  >
    {children}
  </div>
);
