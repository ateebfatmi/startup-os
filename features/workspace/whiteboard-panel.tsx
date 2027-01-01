"use client";

import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Circle,
  Copy,
  Download,
  Eraser,
  Hand,
  LayoutTemplate,
  Loader2,
  MousePointer2,
  PenTool,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  StickyNote,
  Type,
  Undo2,
  Wifi,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  connectWhiteboardChannel,
  loadWhiteboard,
  mergeWhiteboardElement,
  saveWhiteboard,
  type WhiteboardElement,
  type WhiteboardRecord,
} from "./whiteboard-service";

type Tool = "select" | "pan" | "draw" | "arrow" | "erase";
type HistoryItem = { before: WhiteboardElement | null; after: WhiteboardElement };

const WIDTH = 1200;
const HEIGHT = 680;
const COLORS = ["#173f2b", "#2563eb", "#dc2626", "#d97706", "#8b5cf6", "#0f172a"];
const NOTE_COLORS = ["#c8f560", "#ffbc7f", "#a8d4ed", "#d7b4e6", "#ffb4c2"];

type TemplateId = "architecture" | "retro" | "roadmap";

export function WhiteboardPanel({ workspaceId }: { workspaceId: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardAreaRef = useRef<HTMLDivElement | null>(null);
  const clientId = useRef(crypto.randomUUID());
  const clock = useRef(0);
  const channel = useRef<ReturnType<typeof connectWhiteboardChannel> | null>(null);
  const draft = useRef<Array<{ x: number; y: number }>>([]);
  const arrowDraft = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const panOrigin = useRef<{ clientX: number; clientY: number; panX: number; panY: number } | null>(null);
  const undoStack = useRef<HistoryItem[]>([]);
  const redoStack = useRef<HistoryItem[]>([]);

  const [board, setBoard] = useState<WhiteboardRecord | null>(null);
  const [elements, setElements] = useState<WhiteboardElement[]>([]);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState(COLORS[0]);
  const [penSize, setPenSize] = useState(4);
  const [shapeFilled, setShapeFilled] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [status, setStatus] = useState("Loading…");
  const [error, setError] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const elementsRef = useRef<WhiteboardElement[]>([]);
  elementsRef.current = elements;

  const visibleElements = useMemo(() => elements.filter((element) => !element.deleted), [elements]);

  useEffect(() => {
    let active = true;
    dirtyRef.current = false;
    undoStack.current = [];
    redoStack.current = [];
    setHistoryCounts({ undo: 0, redo: 0 });
    setSelectedId(null);
    setConfirmClear(false);
    setError(null);
    setBoard(null);
    setElements([]);
    setStatus("Loading…");
    void loadWhiteboard(workspaceId)
      .then((loaded) => {
        if (!active) return;
        setBoard(loaded);
        setElements(loaded.document.elements);
        clock.current = Math.max(0, ...loaded.document.elements.map((element) => element.clock)) + 1;
        channel.current = connectWhiteboardChannel(workspaceId, loaded.id, (operation) => {
          if (!active) return;
          clock.current = Math.max(clock.current, operation.element.clock + 1);
          setElements((current) => mergeWhiteboardElement(current, operation.element));
          setStatus("Live update received");
        });
        setStatus(loaded.storageMode === "local" ? "Local sync · saved" : "Live · saved");
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not open whiteboard");
      });
    return () => {
      active = false;
      channel.current?.close();
      channel.current = null;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!board || !dirtyRef.current) return;
    let active = true;
    const targetBoard = board;
    const timer = window.setTimeout(() => {
      void saveWhiteboard(workspaceId, { ...targetBoard, document: { version: 2, elements } })
        .then(() => {
          if (active) {
            dirtyRef.current = false;
            setStatus(targetBoard.storageMode === "local" ? "Local sync · saved" : "Live · saved");
          }
        })
        .catch((cause) => {
          if (active) setError(cause instanceof Error ? cause.message : "Could not save whiteboard");
        });
    }, 500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [board, elements, workspaceId]);

  const drawArrowHead = (context: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 10 + size * 1.8;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.beginPath();
    context.moveTo(x2, y2);
    context.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    context.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    context.closePath();
    context.fill();
  };

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, WIDTH, HEIGHT);

    for (const element of visibleElements) {
      if (element.type === "stroke") {
        context.beginPath();
        element.points.forEach((point, index) => (index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
        context.strokeStyle = element.color;
        context.lineWidth = element.size;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.stroke();
      } else if (element.type === "arrow") {
        context.strokeStyle = element.color;
        context.fillStyle = element.color;
        context.lineWidth = element.size;
        context.lineCap = "round";
        drawArrowHead(context, element.x1, element.y1, element.x2, element.y2, element.size);
      }
    }

    if (draft.current.length) {
      context.beginPath();
      draft.current.forEach((point, index) => (index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
      context.strokeStyle = color;
      context.lineWidth = penSize;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.stroke();
    }

    if (arrowDraft.current) {
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = Math.max(2, Math.min(8, penSize));
      context.lineCap = "round";
      drawArrowHead(context, arrowDraft.current.x1, arrowDraft.current.y1, arrowDraft.current.x2, arrowDraft.current.y2, Math.max(2, Math.min(8, penSize)));
    }
  }, [color, penSize, visibleElements]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas, drawing]);

  const syncHistoryCounts = () => setHistoryCounts({ undo: undoStack.current.length, redo: redoStack.current.length });
  const nextRevision = () => ({ clock: clock.current++, clientId: clientId.current });

  const emit = (element: WhiteboardElement, remember = true) => {
    dirtyRef.current = true;
    const before = elementsRef.current.find((item) => item.id === element.id) || null;
    const merged = mergeWhiteboardElement(elementsRef.current, element);
    elementsRef.current = merged;
    setElements(merged);
    if (remember) {
      undoStack.current.push({ before, after: element });
      redoStack.current = [];
      syncHistoryCounts();
    }
    if (board) channel.current?.publish({ id: crypto.randomUUID(), boardId: board.id, element });
    setStatus("Saving…");
  };

  const revise = (element: WhiteboardElement, changes: Record<string, unknown> = {}) =>
    ({ ...element, ...changes, ...nextRevision() }) as WhiteboardElement;
  const createBase = () => ({ id: crypto.randomUUID(), color, deleted: false, ...nextRevision() });

  const pointer = (event: React.PointerEvent) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * WIDTH) / rect.width,
      y: ((event.clientY - rect.top) * HEIGHT) / rect.height,
    };
  };

  const distanceToSegment = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
  };

  const pointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "pan") {
      event.currentTarget.setPointerCapture(event.pointerId);
      panOrigin.current = { clientX: event.clientX, clientY: event.clientY, panX: pan.x, panY: pan.y };
      return;
    }

    const point = pointer(event);
    if (tool === "erase") {
      const target = [...visibleElements].reverse().find((element) => {
        if (element.type === "stroke") {
          return element.points.some((item) => Math.hypot(item.x - point.x, item.y - point.y) < Math.max(16, element.size * 2));
        }
        if (element.type === "arrow") {
          return distanceToSegment(point.x, point.y, element.x1, element.y1, element.x2, element.y2) < 16;
        }
        return false;
      });
      if (target) emit(revise(target, { deleted: true }));
      return;
    }

    if (tool === "arrow") {
      event.currentTarget.setPointerCapture(event.pointerId);
      arrowDraft.current = { x1: point.x, y1: point.y, x2: point.x, y2: point.y };
      setDrawing(true);
      renderCanvas();
      return;
    }

    if (tool !== "draw") {
      setSelectedId(null);
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    draft.current = [point];
    setDrawing(true);
    renderCanvas();
  };

  const pointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (tool === "pan" && panOrigin.current) {
      setPan({
        x: panOrigin.current.panX + (event.clientX - panOrigin.current.clientX),
        y: panOrigin.current.panY + (event.clientY - panOrigin.current.clientY),
      });
      return;
    }
    if (!drawing) return;
    const point = pointer(event);
    if (tool === "arrow" && arrowDraft.current) {
      arrowDraft.current = { ...arrowDraft.current, x2: point.x, y2: point.y };
      renderCanvas();
      return;
    }
    if (tool === "draw") {
      draft.current.push(point);
      renderCanvas();
    }
  };

  const pointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (panOrigin.current) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      panOrigin.current = null;
      return;
    }
    if (!drawing) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);

    if (tool === "arrow" && arrowDraft.current) {
      const currentArrow = arrowDraft.current;
      arrowDraft.current = null;
      setDrawing(false);
      if (Math.hypot(currentArrow.x2 - currentArrow.x1, currentArrow.y2 - currentArrow.y1) > 12) {
        emit({ ...createBase(), type: "arrow", ...currentArrow, size: Math.max(2, Math.min(8, penSize)) });
      }
      return;
    }

    const points = draft.current;
    draft.current = [];
    setDrawing(false);
    if (points.length > 1) emit({ ...createBase(), type: "stroke", points, size: penSize });
  };

  const addNote = () => {
    const count = visibleElements.filter((item) => item.type === "note").length;
    const element: WhiteboardElement = {
      ...createBase(),
      type: "note",
      x: 110 + (count % 4) * 32,
      y: 90 + (count % 3) * 28,
      width: 210,
      height: 140,
      text: "New idea…",
      color: NOTE_COLORS[count % NOTE_COLORS.length],
    };
    emit(element);
    setSelectedId(element.id);
    setTool("select");
  };

  const addText = () => {
    const count = visibleElements.filter((item) => item.type === "text").length;
    const element: WhiteboardElement = {
      ...createBase(),
      type: "text",
      x: 340 + (count % 3) * 24,
      y: 90 + (count % 3) * 24,
      width: 280,
      height: 70,
      text: "Section headline",
      size: 24,
    };
    emit(element);
    setSelectedId(element.id);
    setTool("select");
  };

  const addShape = (shape: "rectangle" | "ellipse") => {
    const count = visibleElements.filter((item) => item.type === "shape").length;
    const element: WhiteboardElement = {
      ...createBase(),
      type: "shape",
      shape,
      filled: shapeFilled,
      x: 420 + (count % 4) * 24,
      y: 230 + (count % 3) * 24,
      width: 210,
      height: 120,
    };
    emit(element);
    setSelectedId(element.id);
    setTool("select");
  };

  const applyTemplate = (templateId: TemplateId) => {
    setShowTemplates(false);
    const items: WhiteboardElement[] = [];
    const base = () => ({ id: crypto.randomUUID(), deleted: false, ...nextRevision() });

    if (templateId === "architecture") {
      items.push(
        { ...base(), type: "text", x: 40, y: 28, width: 380, height: 48, text: "System Architecture", size: 28, color: "#173f2b" },
        { ...base(), type: "shape", shape: "rectangle", filled: true, x: 70, y: 150, width: 200, height: 110, color: "#2563eb" },
        { ...base(), type: "text", x: 90, y: 185, width: 160, height: 40, text: "Next.js Client", size: 18, color: "#1e3a8a" },
        { ...base(), type: "arrow", x1: 275, y1: 205, x2: 395, y2: 205, size: 3, color: "#173f2b" },
        { ...base(), type: "shape", shape: "rectangle", filled: true, x: 405, y: 150, width: 210, height: 110, color: "#173f2b" },
        { ...base(), type: "text", x: 425, y: 185, width: 170, height: 40, text: "Socket.IO + API", size: 18, color: "#173f2b" },
        { ...base(), type: "arrow", x1: 620, y1: 205, x2: 740, y2: 205, size: 3, color: "#173f2b" },
        { ...base(), type: "shape", shape: "ellipse", filled: true, x: 750, y: 145, width: 200, height: 120, color: "#8b5cf6" },
        { ...base(), type: "text", x: 785, y: 185, width: 140, height: 40, text: "Supabase DB", size: 18, color: "#4c1d95" },
        { ...base(), type: "note", x: 405, y: 320, width: 220, height: 130, text: "Add latency & failover notes here", color: NOTE_COLORS[0] },
      );
    } else if (templateId === "retro") {
      items.push(
        { ...base(), type: "text", x: 40, y: 26, width: 320, height: 48, text: "Sprint Retrospective", size: 28, color: "#173f2b" },
        { ...base(), type: "shape", shape: "rectangle", filled: false, x: 40, y: 95, width: 340, height: 490, color: "#173f2b" },
        { ...base(), type: "text", x: 60, y: 112, width: 260, height: 40, text: "What went well", size: 20, color: "#173f2b" },
        { ...base(), type: "note", x: 65, y: 170, width: 280, height: 120, text: "Shipped core release smoothly", color: NOTE_COLORS[0] },
        { ...base(), type: "shape", shape: "rectangle", filled: false, x: 410, y: 95, width: 340, height: 490, color: "#d97706" },
        { ...base(), type: "text", x: 430, y: 112, width: 260, height: 40, text: "To improve", size: 20, color: "#d97706" },
        { ...base(), type: "note", x: 435, y: 170, width: 280, height: 120, text: "Reduce PR review turnaround", color: NOTE_COLORS[1] },
        { ...base(), type: "shape", shape: "rectangle", filled: false, x: 780, y: 95, width: 340, height: 490, color: "#2563eb" },
        { ...base(), type: "text", x: 800, y: 112, width: 260, height: 40, text: "Action items", size: 20, color: "#2563eb" },
        { ...base(), type: "note", x: 805, y: 170, width: 280, height: 120, text: "Automate staging smoke checks", color: NOTE_COLORS[2] },
      );
    } else {
      items.push(
        { ...base(), type: "text", x: 40, y: 26, width: 320, height: 48, text: "Q1 Product Roadmap", size: 28, color: "#173f2b" },
        { ...base(), type: "note", x: 60, y: 110, width: 280, height: 145, text: "NOW: Realtime collaboration & Spatial Audio", color: NOTE_COLORS[0] },
        { ...base(), type: "arrow", x1: 350, y1: 182, x2: 430, y2: 182, size: 3, color: "#173f2b" },
        { ...base(), type: "note", x: 440, y: 110, width: 280, height: 145, text: "NEXT: Custom office templates & AI Copilot", color: NOTE_COLORS[2] },
        { ...base(), type: "arrow", x1: 730, y1: 182, x2: 810, y2: 182, size: 3, color: "#173f2b" },
        { ...base(), type: "note", x: 820, y: 110, width: 280, height: 145, text: "LATER: Enterprise SSO & Analytics", color: NOTE_COLORS[3] },
      );
    }

    items.forEach((item) => emit(item));
    setTool("select");
  };

  const remove = (element: WhiteboardElement) => {
    emit(revise(element, { deleted: true }));
    setSelectedId(null);
  };

  const duplicateElement = useCallback((element: WhiteboardElement) => {
    if (!("x" in element) || !("y" in element)) return;
    const copy = {
      ...element,
      id: crypto.randomUUID(),
      x: Math.min(WIDTH - 100, element.x + 28),
      y: Math.min(HEIGHT - 80, element.y + 28),
      ...nextRevision(),
    } as WhiteboardElement;
    emit(copy);
    setSelectedId(copy.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  const move = (element: WhiteboardElement, offset: { x: number; y: number }) => {
    if (!("x" in element) || !("y" in element)) return;
    const rect = boardAreaRef.current?.getBoundingClientRect();
    if (!rect) return;
    emit(
      revise(element, {
        x: Math.max(0, element.x + (offset.x * WIDTH) / rect.width),
        y: Math.max(0, element.y + (offset.y * HEIGHT) / rect.height),
      }),
    );
  };

  const resizeElement = (element: WhiteboardElement, width: number, height: number) => {
    if (!("width" in element) || !("height" in element)) return;
    emit(revise(element, { width: Math.round(width), height: Math.round(height) }));
  };

  const updateText = (element: WhiteboardElement, text: string) => {
    if (element.type === "note" || element.type === "text") emit(revise(element, { text }));
  };

  const undo = useCallback(() => {
    const item = undoStack.current.pop();
    if (!item) return;
    redoStack.current.push(item);
    syncHistoryCounts();
    emit(item.before ? revise(item.before, { deleted: item.before.deleted }) : revise(item.after, { deleted: true }), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  const redo = useCallback(() => {
    const item = redoStack.current.pop();
    if (!item) return;
    undoStack.current.push(item);
    syncHistoryCounts();
    emit(revise(item.after, { deleted: false }), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  const clear = () => {
    visibleElements.forEach((element) => emit(revise(element, { deleted: true })));
    setConfirmClear(false);
    setSelectedId(null);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["input", "textarea", "select"].includes(target.tagName.toLowerCase()))) return;
      const lower = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && lower === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if ((event.metaKey || event.ctrlKey) && lower === "d" && selectedId) {
        const active = visibleElements.find((element) => element.id === selectedId);
        if (active) {
          event.preventDefault();
          duplicateElement(active);
        }
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedId) {
        const active = visibleElements.find((element) => element.id === selectedId);
        if (active) {
          event.preventDefault();
          remove(active);
        }
      } else if (!event.metaKey && !event.ctrlKey) {
        if (lower === "v") setTool("select");
        else if (lower === "h") setTool("pan");
        else if (lower === "p") setTool("draw");
        else if (lower === "a") setTool("arrow");
        else if (lower === "e") setTool("erase");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [redo, selectedId, undo, visibleElements]);

  const exportImage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = "#fcfaf4";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    for (const element of visibleElements) {
      context.strokeStyle = element.color;
      context.fillStyle = element.color;
      if (element.type === "stroke") {
        context.beginPath();
        element.points.forEach((point, index) => (index ? context.lineTo(point.x, point.y) : context.moveTo(point.x, point.y)));
        context.lineWidth = element.size;
        context.lineCap = "round";
        context.lineJoin = "round";
        context.stroke();
      } else if (element.type === "arrow") {
        context.lineWidth = element.size;
        context.lineCap = "round";
        drawArrowHead(context, element.x1, element.y1, element.x2, element.y2, element.size);
      } else if (element.type === "shape") {
        context.lineWidth = 3.5;
        if (element.shape === "ellipse") {
          context.beginPath();
          context.ellipse(element.x + element.width / 2, element.y + element.height / 2, element.width / 2, element.height / 2, 0, 0, Math.PI * 2);
          if (element.filled) {
            context.globalAlpha = 0.14;
            context.fill();
            context.globalAlpha = 1;
          }
          context.stroke();
        } else {
          if (element.filled) {
            context.globalAlpha = 0.14;
            context.fillRect(element.x, element.y, element.width, element.height);
            context.globalAlpha = 1;
          }
          context.strokeRect(element.x, element.y, element.width, element.height);
        }
      } else if (element.type === "note") {
        context.fillStyle = element.color;
        context.fillRect(element.x, element.y, element.width, element.height);
        context.fillStyle = "#173f2b";
        context.font = "600 15px sans-serif";
        context.fillText(element.text.slice(0, 90), element.x + 14, element.y + 32, element.width - 28);
      } else if (element.type === "text") {
        context.font = `700 ${element.size}px sans-serif`;
        context.fillText(element.text.slice(0, 90), element.x, element.y + element.size, element.width);
      }
    }
    const link = document.createElement("a");
    link.download = `crewvilla-whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL();
    link.click();
  };

  if (!board && !error) {
    return (
      <div className="grid place-items-center p-16">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-white p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-1">
          <ToolButton active={tool === "select"} onClick={() => setTool("select")} icon={MousePointer2} title="Select (V)">
            Select
          </ToolButton>
          <ToolButton active={tool === "pan"} onClick={() => setTool("pan")} icon={Hand} title="Pan canvas (H)">
            Pan
          </ToolButton>
          <ToolButton active={tool === "draw"} onClick={() => setTool("draw")} icon={PenTool} title="Freehand draw (P)">
            Draw
          </ToolButton>
          <ToolButton active={tool === "arrow"} onClick={() => setTool("arrow")} icon={ArrowUpRight} title="Draw arrow connector (A)">
            Arrow
          </ToolButton>
          <ToolButton active={tool === "erase"} onClick={() => setTool("erase")} icon={Eraser} title="Erase element (E)">
            Erase
          </ToolButton>
          <div className="mx-1 h-5 w-px bg-black/10" />
          <Button size="sm" variant="ghost" onClick={addNote}>
            <StickyNote size={15} /> Note
          </Button>
          <Button size="sm" variant="ghost" onClick={addText}>
            <Type size={15} /> Text
          </Button>
          <Button size="icon" variant="ghost" onClick={() => addShape("rectangle")} aria-label="Add rectangle" title="Add rectangle">
            <Square size={16} />
          </Button>
          <Button size="icon" variant="ghost" onClick={() => addShape("ellipse")} aria-label="Add ellipse" title="Add ellipse">
            <Circle size={16} />
          </Button>
          <button
            type="button"
            onClick={() => setShapeFilled((v) => !v)}
            className={`rounded-lg px-2 py-1 text-xs font-semibold transition ${
              shapeFilled ? "bg-[#173f2b]/10 text-[#173f2b]" : "text-[#68736b] hover:bg-black/5"
            }`}
            title="Toggle shape fill"
          >
            {shapeFilled ? "Filled" : "Outline"}
          </button>
          <div className="relative">
            <Button size="sm" variant="ghost" onClick={() => setShowTemplates((v) => !v)}>
              <LayoutTemplate size={15} /> Templates
            </Button>
            {showTemplates && (
              <div className="absolute left-0 top-10 z-30 w-56 rounded-2xl border border-black/10 bg-white p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => applyTemplate("architecture")}
                  className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-[#f4f1ea]"
                >
                  <span className="text-xs font-bold text-[#17211b]">System Architecture</span>
                  <span className="text-[11px] text-[#68736b]">Client, API, Socket.IO & DB flow</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate("retro")}
                  className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-[#f4f1ea]"
                >
                  <span className="text-xs font-bold text-[#17211b]">Sprint Retrospective</span>
                  <span className="text-[11px] text-[#68736b]">3 columns with sticky notes</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyTemplate("roadmap")}
                  className="flex w-full flex-col rounded-xl px-3 py-2 text-left hover:bg-[#f4f1ea]"
                >
                  <span className="text-xs font-bold text-[#17211b]">Product Roadmap</span>
                  <span className="text-[11px] text-[#68736b]">Now / Next / Later milestones</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {COLORS.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`Use ${value}`}
              aria-pressed={color === value}
              onClick={() => {
                setColor(value);
                if (selectedId) {
                  const active = visibleElements.find((el) => el.id === selectedId);
                  if (active) emit(revise(active, { color: value }));
                }
              }}
              className={`h-5 w-5 rounded-full transition ${color === value ? "ring-2 ring-[#173f2b] ring-offset-1" : "hover:scale-110"}`}
              style={{ background: value }}
            />
          ))}
          <select
            aria-label="Pen size"
            value={penSize}
            onChange={(event) => setPenSize(Number(event.target.value))}
            className="ml-1 rounded-lg border border-black/10 bg-white px-1.5 py-1 text-xs"
          >
            <option value={2}>2px</option>
            <option value={4}>4px</option>
            <option value={8}>8px</option>
            <option value={14}>14px</option>
          </select>
        </div>

        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))} aria-label="Zoom out" title="Zoom out">
            <ZoomOut size={15} />
          </Button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="min-w-[44px] rounded-lg px-1.5 py-1 text-xs font-semibold text-[#536058] hover:bg-black/5"
            title="Reset zoom & pan"
          >
            {Math.round(zoom * 100)}%
          </button>
          <Button size="icon" variant="ghost" onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))} aria-label="Zoom in" title="Zoom in">
            <ZoomIn size={15} />
          </Button>
          <div className="mx-1 h-5 w-px bg-black/10" />
          <Button size="icon" variant="ghost" onClick={undo} disabled={historyCounts.undo === 0} aria-label="Undo" title="Undo (Cmd/Ctrl+Z)">
            <Undo2 size={16} />
          </Button>
          <Button size="icon" variant="ghost" onClick={redo} disabled={historyCounts.redo === 0} aria-label="Redo" title="Redo (Cmd/Ctrl+Shift+Z)">
            <Redo2 size={16} />
          </Button>
          {confirmClear ? (
            <div className="flex items-center gap-1 rounded-xl bg-red-50 px-2 py-1 text-xs">
              <button type="button" onClick={() => setConfirmClear(false)} className="cursor-pointer px-1.5 font-semibold text-[#68736b] hover:text-[#17211b]">
                Cancel
              </button>
              <button type="button" onClick={clear} className="cursor-pointer rounded-lg bg-[#b64b3e] px-2 py-0.5 font-bold text-white hover:bg-[#9f3f34]">
                Clear
              </button>
            </div>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              onClick={() => visibleElements.length > 0 && setConfirmClear(true)}
              disabled={visibleElements.length === 0}
              aria-label="Clear board"
              title="Clear board"
            >
              <RotateCcw size={16} />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={exportImage} aria-label="Export board" title="Export PNG">
            <Download size={16} />
          </Button>
        </div>
      </div>

      <div
        className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-black/10 bg-[#fcfaf4] shadow-inner"
        style={{
          backgroundImage: "radial-gradient(#cfc8b6 1.15px, transparent 1.15px)",
          backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
          backgroundPosition: `${pan.x}px ${pan.y}px`,
        }}
      >
        <div
          ref={boardAreaRef}
          className="relative h-full w-full origin-center transition-transform duration-75"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <canvas
            ref={canvasRef}
            width={WIDTH}
            height={HEIGHT}
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            className={`absolute inset-0 h-full w-full touch-none ${
              tool === "draw" || tool === "arrow"
                ? "cursor-crosshair"
                : tool === "erase"
                  ? "cursor-cell"
                  : tool === "pan"
                    ? "cursor-grab active:cursor-grabbing"
                    : "cursor-default"
            }`}
          />
          {visibleElements
            .filter((element) => element.type !== "stroke" && element.type !== "arrow")
            .map((element) => (
              <BoardObject
                key={`${element.id}:${element.clock}:${element.clientId}`}
                element={element as Exclude<WhiteboardElement, { type: "stroke" } | { type: "arrow" }>}
                tool={tool}
                selected={selectedId === element.id}
                onSelect={() => setSelectedId(element.id)}
                onMove={(offset) => move(element, offset)}
                onResize={(w, h) => resizeElement(element, w, h)}
                onText={(text) => updateText(element, text)}
                onDuplicate={() => duplicateElement(element)}
                onDelete={() => remove(element)}
              />
            ))}
        </div>

        {visibleElements.length === 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="rounded-2xl border border-black/10 bg-white/85 px-5 py-3 text-center shadow-sm backdrop-blur-sm">
              <p className="text-sm font-semibold text-[#17211b]">Blank canvas ready</p>
              <p className="mt-0.5 text-xs text-[#68736b]">Use Draw, Arrow, Sticky Notes, or pick a starter from Templates above.</p>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#68736b]">
        <span className="flex items-center gap-1.5">
          <Wifi size={13} className="text-emerald-600" /> {status}
        </span>
        <span>
          {visibleElements.length} element{visibleElements.length === 1 ? "" : "s"} · Shortcuts: V Select, H Pan, P Draw, A Arrow, E Erase
        </span>
      </div>
    </div>
  );
}

function ToolButton({
  active,
  onClick,
  icon: Icon,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Plus;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <Button size="sm" variant={active ? "solid" : "ghost"} onClick={onClick} title={title}>
      <Icon size={15} /> {children}
    </Button>
  );
}

function BoardObject({
  element,
  tool,
  selected,
  onSelect,
  onMove,
  onResize,
  onText,
  onDuplicate,
  onDelete,
}: {
  element: Exclude<WhiteboardElement, { type: "stroke" } | { type: "arrow" }>;
  tool: Tool;
  selected: boolean;
  onSelect: () => void;
  onMove: (offset: { x: number; y: number }) => void;
  onResize: (width: number, height: number) => void;
  onText: (text: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const [text, setText] = useState("text" in element ? element.text : "");
  const [resizing, setResizing] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    if ("text" in element) setText(element.text);
  }, [element]);

  const width = resizing?.width ?? element.width;
  const height = resizing?.height ?? element.height;

  const style = {
    left: `${(element.x / WIDTH) * 100}%`,
    top: `${(element.y / HEIGHT) * 100}%`,
    width: `${(width / WIDTH) * 100}%`,
    height: `${(height / HEIGHT) * 100}%`,
    color: element.color,
  };

  const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const baseW = element.width;
    const baseH = element.height;
    let latestW = baseW;
    let latestH = baseH;

    const onPointerMove = (moveEvent: PointerEvent) => {
      latestW = Math.max(80, Math.min(900, baseW + (moveEvent.clientX - startX)));
      latestH = Math.max(40, Math.min(600, baseH + (moveEvent.clientY - startY)));
      setResizing({ width: latestW, height: latestH });
    };

    const onPointerUp = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      setResizing(null);
      if (latestW !== baseW || latestH !== baseH) onResize(latestW, latestH);
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  return (
    <motion.div
      drag={tool === "select"}
      dragMomentum={false}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (tool === "erase") {
          onDelete();
          return;
        }
        onSelect();
      }}
      onDragEnd={(_, info) => onMove(info.offset)}
      className={`group absolute z-10 touch-none ${tool === "erase" ? "cursor-cell hover:opacity-65" : tool === "select" ? "cursor-move" : ""} ${
        selected ? "ring-2 ring-[#173f2b] ring-offset-2" : ""
      }`}
      style={style}
    >
      {element.type === "shape" ? (
        <div
          className={`h-full w-full border-[3.5px] ${element.shape === "ellipse" ? "rounded-full" : "rounded-xl"}`}
          style={{
            borderColor: element.color,
            backgroundColor: element.filled ? `${element.color}22` : "transparent",
          }}
        />
      ) : (
        <textarea
          aria-label={element.type === "note" ? "Sticky note" : "Whiteboard text"}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            if (text !== element.text) onText(text);
          }}
          className={`h-full w-full resize-none bg-transparent p-3 outline-none ${
            element.type === "note" ? "rounded-xl border border-black/10 font-semibold shadow-md" : "font-bold"
          }`}
          style={{
            background: element.type === "note" ? element.color : "transparent",
            color: element.type === "note" ? "#173f2b" : element.color,
            fontSize: element.type === "text" ? `${element.size}px` : undefined,
          }}
        />
      )}
      {selected && (
        <>
          <button
            type="button"
            aria-label="Duplicate selected element"
            title="Duplicate (Cmd/Ctrl+D)"
            onClick={(event) => {
              event.stopPropagation();
              onDuplicate();
            }}
            className="absolute -left-3 -top-3 grid h-6 w-6 place-items-center rounded-full bg-[#173f2b] text-[#c8f560] shadow"
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            aria-label="Delete selected element"
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className="absolute -right-3 -top-3 grid h-6 w-6 place-items-center rounded-full bg-[#a94135] text-white shadow"
          >
            <Plus size={13} className="rotate-45" />
          </button>
          <button
            type="button"
            aria-label="Resize selected element"
            onPointerDown={startResize}
            className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-[#173f2b] bg-white shadow"
          />
        </>
      )}
    </motion.div>
  );
}
