"use client";

import { X } from "lucide-react";
import { useEffect, useId, type ReactNode } from "react";

export function Dialog({ open, title, children, onClose, size = "md" }: { open: boolean; title: string; children: ReactNode; onClose: () => void; size?: "md" | "xl" }) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102018]/55 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={titleId} onMouseDown={onClose}>
      <section className={`max-h-[88vh] w-full overflow-auto rounded-[28px] bg-[#fffdf7] p-5 shadow-2xl md:p-7 ${size === "xl" ? "max-w-5xl" : "max-w-2xl"}`} onMouseDown={(event) => event.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between">
          <h2 id={titleId} className="text-xl font-bold tracking-tight">{title}</h2>
          <ButtonLikeClose onClick={onClose} />
        </div>
        {children}
      </section>
    </div>
  );
}

function ButtonLikeClose({ onClick }: { onClick: () => void }) {
  return <button type="button" aria-label="Close dialog" onClick={onClick} className="grid h-10 w-10 place-items-center rounded-full bg-black/5 hover:bg-black/10 cursor-pointer"><X size={18} /></button>;
}
