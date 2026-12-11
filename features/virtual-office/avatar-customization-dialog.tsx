"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Glasses, Sparkles, User, Palette, Shield } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useOfficeStore } from "@/features/virtual-office/store";

export const SKIN_TONES = [
  { id: "fair", color: "#f8d9bd", label: "Fair" },
  { id: "medium-light", color: "#e0b696", label: "Peach" },
  { id: "medium", color: "#c89b7b", label: "Tan" },
  { id: "warm", color: "#b08560", label: "Warm Bronze" },
  { id: "deep", color: "#6b4423", label: "Deep" },
];

export const HAIR_COLORS = [
  { id: "black", color: "#1a1817", label: "Jet Black" },
  { id: "dark-brown", color: "#36271e", label: "Dark Brown" },
  { id: "auburn", color: "#6b331f", label: "Auburn" },
  { id: "blonde", color: "#d1a862", label: "Blonde" },
  { id: "platinum", color: "#e8e5dc", label: "Platinum" },
  { id: "emerald", color: "#235c42", label: "Forest Green" },
];

export const HOODIE_COLORS = [
  { id: "signature", color: "#ff8a4c", label: "Signature Peach" },
  { id: "lime", color: "#c8f560", label: "Electric Lime" },
  { id: "emerald", color: "#173f2b", label: "Deep Forest" },
  { id: "slate", color: "#3b4d61", label: "Midnight Slate" },
  { id: "lavender", color: "#9b72cf", label: "Lavender" },
  { id: "cream", color: "#f5f0e4", label: "Off White" },
];

export function AvatarCustomizationDialog({
  open,
  onClose,
  displayName,
}: {
  open: boolean;
  onClose: () => void;
  displayName: string;
}) {
  const player = useOfficeStore((state) => state.player);
  const setPlayerIdentity = useOfficeStore((state) => state.setPlayerIdentity);
  const avatarOutfit = useOfficeStore((state) => state.avatarOutfit);
  const setAvatarOutfit = useOfficeStore((state) => state.setAvatarOutfit);
  const avatarStatus = useOfficeStore((state) => state.avatarStatus);
  const setAvatarStatus = useOfficeStore((state) => state.setAvatarStatus);

  const [customName, setCustomName] = useState(player.name !== "Teammate" ? player.name : displayName);
  const [selectedColor, setSelectedColor] = useState(avatarOutfit.jacketColor || player.color || "#ff8a4c");
  const [selectedHair, setSelectedHair] = useState(avatarOutfit.hairColor || "#36271e");
  const [selectedSkin, setSelectedSkin] = useState(avatarOutfit.skinTone || "#cda077");
  const [hasGlasses, setHasGlasses] = useState(avatarOutfit.glasses ?? true);
  const [selectedStatus, setSelectedStatus] = useState(avatarStatus);
  const [saved, setSaved] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open && saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCustomName(player.name !== "Teammate" ? player.name : displayName);
    setSelectedColor(avatarOutfit.jacketColor || player.color || "#ff8a4c");
    setSelectedHair(avatarOutfit.hairColor || "#36271e");
    setSelectedSkin(avatarOutfit.skinTone || "#cda077");
    setHasGlasses(avatarOutfit.glasses ?? true);
    setSelectedStatus(avatarStatus);
    setSaved(false);
  }, [open, avatarOutfit.jacketColor, avatarOutfit.hairColor, avatarOutfit.skinTone, avatarOutfit.glasses, avatarStatus, player.color, player.name, displayName]);

  if (!open) return null;

  const cleanName = customName.trim() || displayName || "Teammate";

  const handleSave = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("crewvilla-display-name", cleanName);
        window.localStorage.setItem("crewvilla-avatar-color", selectedColor);
      } catch {
        // Ignore storage errors
      }
    }
    setPlayerIdentity({ id: player.id, name: cleanName, color: selectedColor });
    setAvatarOutfit({
      jacketColor: selectedColor,
      hairColor: selectedHair,
      skinTone: selectedSkin,
      glasses: hasGlasses,
    });
    setAvatarStatus(selectedStatus);
    setSaved(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      setSaved(false);
      onClose();
    }, 450);
  };

  return (
    <Dialog open title="Customize Your 3D Avatar" onClose={onClose}>
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex items-center gap-4 rounded-2xl bg-[#173f2b] p-4 text-[#f5f0e4]">
          <div
            className="grid h-14 w-14 place-items-center rounded-2xl text-xl font-bold shadow-md transition-colors"
            style={{ backgroundColor: selectedColor, color: "#173f2b" }}
          >
            {cleanName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="font-bold text-base truncate">{cleanName}</span>
              <span className="rounded-full bg-[#c8f560] px-2 py-0.5 text-[10px] font-bold text-[#173f2b] shrink-0">
                {selectedStatus.toUpperCase()}
              </span>
            </div>
            <p className="mt-1 text-xs text-white/70">
              Customize how colleagues see your 3D humanoid avatar in the virtual office.
            </p>
          </div>
        </div>

        {/* Hoodie / Outfit Color */}
        <div>
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
            <Palette size={14} /> Hoodie & Outfit Color
          </label>
          <div className="grid grid-cols-6 gap-2">
            {HOODIE_COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${item.label} hoodie color`}
                aria-pressed={selectedColor === item.color}
                onClick={() => setSelectedColor(item.color)}
                className={`group flex flex-col items-center gap-1.5 rounded-xl p-2 transition cursor-pointer border ${
                  selectedColor === item.color
                    ? "border-[#173f2b] bg-black/[.04] ring-2 ring-[#c8f560]"
                    : "border-transparent hover:bg-black/[.02]"
                }`}
              >
                <div
                  className="h-7 w-7 rounded-full shadow-sm flex items-center justify-center"
                  style={{ backgroundColor: item.color }}
                >
                  {selectedColor === item.color && (
                    <Check size={14} className={item.id === "cream" || item.id === "lime" ? "text-black" : "text-white"} />
                  )}
                </div>
                <span className="text-[10px] text-[#68736b] truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Display Name */}
        <div>
          <label htmlFor="avatar-display-name" className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5 mb-2">
            <User size={14} /> Office Nameplate
          </label>
          <input
            id="avatar-display-name"
            type="text"
            maxLength={32}
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Your display name"
            className="w-full rounded-xl border border-black/15 bg-white px-3.5 py-2 text-sm text-[#17211b] outline-none focus:border-[#173f2b]"
          />
        </div>

        {/* Skin Tone */}
        <div>
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
            <User size={14} /> Skin Tone
          </label>
          <div className="grid grid-cols-5 gap-2">
            {SKIN_TONES.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${item.label} skin tone`}
                aria-pressed={selectedSkin === item.color}
                onClick={() => setSelectedSkin(item.color)}
                className={`group flex flex-col items-center gap-1.5 rounded-xl p-2 transition cursor-pointer border ${
                  selectedSkin === item.color
                    ? "border-[#173f2b] bg-black/[.04] ring-2 ring-[#c8f560]"
                    : "border-transparent hover:bg-black/[.02]"
                }`}
              >
                <div
                  className="h-7 w-7 rounded-full shadow-sm flex items-center justify-center"
                  style={{ backgroundColor: item.color }}
                >
                  {selectedSkin === item.color && <Check size={14} className="text-black/80" />}
                </div>
                <span className="text-[10px] text-[#68736b] truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Hair Color */}
        <div>
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
            <Sparkles size={14} /> Hair Style & Tint
          </label>
          <div className="grid grid-cols-6 gap-2">
            {HAIR_COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={`${item.label} hair color`}
                aria-pressed={selectedHair === item.color}
                onClick={() => setSelectedHair(item.color)}
                className={`group flex flex-col items-center gap-1.5 rounded-xl p-2 transition cursor-pointer border ${
                  selectedHair === item.color
                    ? "border-[#173f2b] bg-black/[.04] ring-2 ring-[#c8f560]"
                    : "border-transparent hover:bg-black/[.02]"
                }`}
              >
                <div
                  className="h-7 w-7 rounded-full shadow-sm flex items-center justify-center"
                  style={{ backgroundColor: item.color }}
                >
                  {selectedHair === item.color && (
                    <Check size={14} className={item.id === "platinum" || item.id === "blonde" ? "text-black" : "text-white"} />
                  )}
                </div>
                <span className="text-[10px] text-[#68736b] truncate w-full text-center">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Eyewear */}
        <div className="flex items-center justify-between rounded-2xl border border-black/10 bg-[#f7f5ee] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Glasses size={16} className="text-[#173f2b]" />
            <div>
              <div className="text-xs font-bold text-[#17211b]">Acetate Glasses</div>
              <div className="text-[11px] text-[#68736b]">Wear minimalist frames in the 3D office</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Toggle acetate glasses"
            aria-checked={hasGlasses}
            onClick={() => setHasGlasses((v) => !v)}
            className={`relative h-6 w-11 rounded-full transition-colors cursor-pointer ${
              hasGlasses ? "bg-[#173f2b]" : "bg-black/15"
            }`}
          >
            <span
              className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white shadow transition-transform ${
                hasGlasses ? "translate-x-5" : "translate-x-0.5"
              }`}
            />
          </button>
        </div>

        {/* Availability Status */}
        <div>
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
            <Shield size={14} /> Availability Status
          </label>
          <div className="grid grid-cols-4 gap-2">
            {(["available", "focus", "do_not_disturb", "away"] as const).map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={selectedStatus === status}
                onClick={() => setSelectedStatus(status)}
                className={`rounded-xl border p-2 text-xs font-bold capitalize transition cursor-pointer ${
                  selectedStatus === status
                    ? "border-[#173f2b] bg-[#173f2b] text-[#c8f560]"
                    : "border-black/10 bg-white/70 text-[#17211b] hover:bg-black/5"
                }`}
              >
                {status.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/10">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="bg-[#173f2b] text-[#c8f560] hover:bg-[#102f21]">
            {saved ? "Saved!" : "Save Changes"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
