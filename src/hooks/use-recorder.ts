"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderStatus = "idle" | "asking" | "recording" | "paused" | "done";
const MAX_SECONDS = 60 * 60;

/** Microphone recording with pause and resume. Paused time does not count. */
export function useRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const url = useRef<string | null>(null);
  const alive = useRef(true);

  const release = useCallback(() => {
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      release();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, [release]);

  useEffect(() => {
    if (status !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => {
      if (s + 1 >= MAX_SECONDS) recorder.current?.stop();
      return s + 1;
    }), 1000);
    const stream = recorder.current!.stream;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const meter = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      setLevel(Math.min(1, Math.sqrt(samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length) * 4));
    }, 90);
    return () => {
      clearInterval(timer);
      clearInterval(meter);
      void context.close();
      setLevel(0);
    };
  }, [status]);

  const start = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError("This browser can't record audio. Paste a transcript instead.");
    setStatus("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop());
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32_000 });
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onstop = () => {
        release();
        if (!alive.current) return;
        const blob = new Blob(parts, { type: (rec.mimeType || "audio/webm").split(";")[0] });
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        setAudio({ blob, url: url.current });
        setStatus("done");
      };
      rec.start(1000);
      recorder.current = rec;
      setSeconds(0);
      setAudio(null);
      setStatus("recording");
    } catch (e) {
      const name = e instanceof Error ? e.name : "";
      setError(name === "NotAllowedError" ? "Microphone access is blocked. Allow it in your browser's site settings, then try again." : name === "NotFoundError" ? "No microphone was found. Connect one, or paste a transcript instead." : "The microphone couldn't be started. Another app may be using it.");
      setStatus("idle");
    }
  }, [release]);

  return {
    status, seconds, audio, error, level, start,
    pause: () => { recorder.current?.pause(); setStatus("paused"); },
    resume: () => { recorder.current?.resume(); setStatus("recording"); },
    stop: () => recorder.current?.stop(),
    discard: () => { setAudio(null); setSeconds(0); setStatus("idle"); },
  };
}
