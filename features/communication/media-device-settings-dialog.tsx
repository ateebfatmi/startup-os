"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Volume2, Video, Settings2, Check, RefreshCw, Activity, Square } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  applySpeakerDevice,
  getSavedMediaPreferences,
  MEDIA_CAMERA_KEY,
  MEDIA_DEVICES_CHANGED_EVENT,
  MEDIA_MIC_KEY,
  MEDIA_SPEAKER_KEY,
} from "./audio-devices";
import { playChime } from "@/features/virtual-office/audio";

export interface MediaDeviceOption {
  deviceId: string;
  label: string;
}

export function MediaDeviceSettingsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [microphones, setMicrophones] = useState<MediaDeviceOption[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceOption[]>([]);
  const [cameras, setCameras] = useState<MediaDeviceOption[]>([]);

  const [selectedMic, setSelectedMic] = useState<string>("");
  const [selectedSpeaker, setSelectedSpeaker] = useState<string>("");
  const [selectedCamera, setSelectedCamera] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  const [testing, setTesting] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const testSpeakerAudioRef = useRef<HTMLAudioElement | null>(null);
  const testStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const saveTimerRef = useRef<number | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const stopPreview = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (testStreamRef.current) {
      testStreamRef.current.getTracks().forEach((t) => t.stop());
      testStreamRef.current = null;
    }
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setTesting(false);
    setHasVideoTrack(false);
    setMicLevel(0);
  }, []);

  const loadDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return;
    setLoading(true);
    try {
      const savedPrefs = getSavedMediaPreferences();
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics: MediaDeviceOption[] = [];
      const spks: MediaDeviceOption[] = [];
      const cams: MediaDeviceOption[] = [];

      devices.forEach((device) => {
        const option = {
          deviceId: device.deviceId,
          label: device.label || `${device.kind} (${device.deviceId.slice(0, 5) || "default"})`,
        };
        if (device.kind === "audioinput") mics.push(option);
        else if (device.kind === "audiooutput") spks.push(option);
        else if (device.kind === "videoinput") cams.push(option);
      });

      setMicrophones(mics);
      setSpeakers(spks);
      setCameras(cams);

      setSelectedMic((prev) => prev || savedPrefs.micId || mics[0]?.deviceId || "");
      setSelectedSpeaker((prev) => prev || savedPrefs.speakerId || spks[0]?.deviceId || "");
      setSelectedCamera((prev) => prev || savedPrefs.cameraId || cams[0]?.deviceId || "");
    } catch (err) {
      console.warn("Could not enumerate media devices:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadDevices();
      const onDeviceChange = () => void loadDevices();
      navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);
      return () => {
        navigator.mediaDevices?.removeEventListener?.("devicechange", onDeviceChange);
        stopPreview();
      };
    } else {
      stopPreview();
    }
    return () => {
      stopPreview();
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [open, loadDevices, stopPreview]);

  useEffect(() => {
    if (testing && previewVideoRef.current && testStreamRef.current) {
      previewVideoRef.current.srcObject = testStreamRef.current;
    }
  }, [testing, hasVideoTrack]);

  const toggleHardwareTest = async () => {
    if (testing) {
      stopPreview();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setTestError("Camera and microphone testing is not supported in this browser.");
      return;
    }
    setTestError(null);
    setTestNotice(null);
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMic ? { deviceId: { ideal: selectedMic } } : true,
          video: selectedCamera ? { deviceId: { ideal: selectedCamera } } : true,
        });
      } catch {
        // Fall back to audio-only when camera hardware is missing or busy
        stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMic ? { deviceId: { ideal: selectedMic } } : true,
          video: false,
        });
        setTestNotice("Camera unavailable — testing microphone input only.");
      }
      if (!openRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      testStreamRef.current = stream;
      setHasVideoTrack(stream.getVideoTracks().length > 0);
      setTesting(true);
      // Refresh device labels now that permission has been granted.
      void loadDevices();

      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass && stream.getAudioTracks().length > 0) {
        const ctx = new AudioContextClass();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
          setMicLevel(Math.min(100, Math.round(avg * 1.8)));
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }
    } catch (err) {
      stopPreview();
      setTestError(err instanceof Error ? err.message : "Could not access microphone or camera.");
    }
  };

  if (!open) return null;

  const handleSave = () => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(MEDIA_MIC_KEY, selectedMic);
        window.localStorage.setItem(MEDIA_SPEAKER_KEY, selectedSpeaker);
        window.localStorage.setItem(MEDIA_CAMERA_KEY, selectedCamera);
        window.dispatchEvent(new CustomEvent(MEDIA_DEVICES_CHANGED_EVENT));
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    stopPreview();
    setSaved(true);
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      setSaved(false);
      onClose();
    }, 550);
  };

  return (
    <Dialog open title="Audio & Video Settings" onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-2xl bg-[#f7f5ee] p-4 text-[#17211b] border border-black/10">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
              <Settings2 size={18} />
            </div>
            <div>
              <h4 className="font-bold text-sm">Media Hardware</h4>
              <p className="text-xs text-[#68736b]">Select and test your microphone, speakers, and camera.</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant={testing ? "solid" : "outline"}
              size="sm"
              onClick={() => void toggleHardwareTest()}
              className="gap-1.5 text-xs"
            >
              {testing ? <Square size={12} /> : <Activity size={13} />}
              {testing ? "Stop test" : "Test devices"}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => void loadDevices()} disabled={loading} title="Refresh devices">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </Button>
          </div>
        </div>

        {testError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {testError}
          </p>
        )}

        {testNotice && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            {testNotice}
          </p>
        )}

        {testing && (
          <div className="space-y-2.5 rounded-2xl border border-black/10 bg-[#121c17] p-3 text-white">
            {hasVideoTrack && (
              <video
                ref={previewVideoRef}
                autoPlay
                playsInline
                muted
                className="aspect-video w-full rounded-xl bg-black/40 object-cover -scale-x-100"
              />
            )}
            <div className="flex items-center gap-2.5">
              <Mic size={14} className="shrink-0 text-[#c8f560]" />
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#c8f560] transition-[width] duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
              <span className="w-8 text-right text-[10px] font-semibold text-white/75">{micLevel}%</span>
            </div>
          </div>
        )}

        {/* Microphone */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5">
            <Mic size={14} className="text-[#173f2b]" /> Microphone Input
          </label>
          <select
            value={selectedMic}
            onChange={(e) => setSelectedMic(e.target.value)}
            className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#17211b] focus:border-[#173f2b] focus:outline-none shadow-xs"
          >
            {microphones.map((m) => (
              <option key={m.deviceId} value={m.deviceId}>
                {m.label}
              </option>
            ))}
            {microphones.length === 0 && <option value="">Default System Microphone</option>}
          </select>
        </div>

        {/* Speakers */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5">
              <Volume2 size={14} className="text-[#173f2b]" /> Speaker & Audio Output
            </label>
            <button
              type="button"
              onClick={() => {
                if (testSpeakerAudioRef.current) void applySpeakerDevice(testSpeakerAudioRef.current);
                playChime();
              }}
              className="rounded-lg border border-black/10 bg-[#f7f5ee] px-2.5 py-1 text-[11px] font-semibold text-[#173f2b] hover:bg-black/5 cursor-pointer"
            >
              Play test chime
            </button>
          </div>
          <audio ref={testSpeakerAudioRef} className="hidden" />
          <select
            value={selectedSpeaker}
            onChange={(e) => setSelectedSpeaker(e.target.value)}
            className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#17211b] focus:border-[#173f2b] focus:outline-none shadow-xs"
          >
            {speakers.map((s) => (
              <option key={s.deviceId} value={s.deviceId}>
                {s.label}
              </option>
            ))}
            {speakers.length === 0 && <option value="">Default System Speakers</option>}
          </select>
        </div>

        {/* Camera */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-[#17211b] uppercase tracking-wider flex items-center gap-1.5">
            <Video size={14} className="text-[#173f2b]" /> Camera Video Input
          </label>
          <select
            value={selectedCamera}
            onChange={(e) => setSelectedCamera(e.target.value)}
            className="w-full rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-xs text-[#17211b] focus:border-[#173f2b] focus:outline-none shadow-xs"
          >
            {cameras.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>
                {c.label}
              </option>
            ))}
            {cameras.length === 0 && <option value="">Default System Camera</option>}
          </select>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/10">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} className="bg-[#173f2b] text-[#c8f560] hover:bg-[#102f21]">
            {saved ? <Check size={16} /> : "Save Settings"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
