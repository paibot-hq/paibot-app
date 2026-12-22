"use client";

import { useEffect, useRef, type RefObject } from "react";
import styles from "./ambient-noise.module.css";
import type { Player } from "../../lib/ambient/player.client";
import { bands } from "./mixer";

const COUNT = 72, TOP = -44, BOTTOM = -116;

// What is playing, by pitch: low sounds on the left, high on the right, each octave equally wide.
export default function Spectrum({ player, playing, label, low, high, idle }: { player: RefObject<Player | null>; playing: boolean; label: string; low: string; high: string; idle: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext("2d"), analyser = player.current?.analyser;
    if (!canvas || !context) return;
    const data = analyser ? new Float32Array(analyser.frequencyBinCount) : null;
    let shown = new Array<number>(COUNT).fill(0), frame = 0, last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 50) return; // twenty times a second
      last = now;
      const ratio = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, w, h);
      if (playing && analyser && data) {
        analyser.getFloatFrequencyData(data);
        const next = bands(data, player.current?.rate ?? 44100, COUNT).map(db => Math.max(0, Math.min(1, (db - BOTTOM) / (TOP - BOTTOM))));
        shown = shown.map((value, i) => value + (next[i] - value) * 0.3);
      } else shown = shown.map(value => value * 0.8);
      const colour = getComputedStyle(canvas).color;
      const y = (value: number) => h - 2 - value * (h - 10);
      context.beginPath();
      context.moveTo(0, h);
      for (let i = 0; i < COUNT; i++) context.lineTo((i / (COUNT - 1)) * w, y(shown[i]));
      context.lineTo(w, h);
      context.closePath();
      context.fillStyle = colour;
      context.globalAlpha = 0.22;
      context.fill();
      context.globalAlpha = 1;
      context.beginPath();
      for (let i = 0; i < COUNT; i++) context.lineTo((i / (COUNT - 1)) * w, y(shown[i]));
      context.strokeStyle = colour;
      context.lineWidth = 2;
      context.stroke();
      if (!playing && Math.max(...shown) < 0.002) cancelAnimationFrame(frame);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [playing, player]);
  return (
    <figure className={styles.graph}>
      <div><canvas ref={ref} role="img" aria-label={label} data-ambient="graph" />{!playing && <p>{idle}</p>}</div>
      <figcaption><span>{low}</span><span>{high}</span></figcaption>
    </figure>
  );
}
