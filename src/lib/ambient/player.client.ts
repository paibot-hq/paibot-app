// Plays the synthesised loops with the Web Audio API. Made only on a tap; everything fades in and out, and a compressor at the
// end keeps many sounds together from getting loud.
import { DOUBLED, LOOP_LENGTH, type Loop, type Sound } from "./synth";

export type Levels = Partial<Record<Sound, number>>;
export type Player = {
  // 0 to 1 for each sound; a sound at 0 is not made, or fades out.
  mix(levels: Levels, fade?: number): void;
  volume(value: number): void;
  // Fades out and stops after so many seconds, or never; the audio clock does it, also in a tab in the background.
  stopAfter(seconds: number | null, fade?: number): void;
  pause(fade?: number): void;
  resume(fade?: number): void;
  analyser: AnalyserNode;
  rate: number;
  close(): void;
};
const curve = (x: number) => x * x; // the ear hears loudness roughly by ratio

export function createPlayer(onError: () => void = () => {}): Player {
  // On an iPhone this lets the sound play with the ring switch off, as music does.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) try { session.type = "playback"; } catch { /* optional */ }
  const ctx = new AudioContext(), now = () => ctx.currentTime;
  const bus = ctx.createGain(), door = ctx.createGain(), timer = ctx.createGain(), limit = ctx.createDynamicsCompressor(), analyser = ctx.createAnalyser();
  door.gain.value = 0;
  limit.threshold.value = -10; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.004; limit.release.value = 0.25;
  analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.86;
  bus.connect(limit).connect(analyser);
  limit.connect(timer).connect(door).connect(ctx.destination);
  const voices = new Map<Sound, GainNode>(), waiting = new Set<Sound>();
  let wanted: Levels = {}, closed = false, worker: Worker | null = null, napping: ReturnType<typeof setTimeout> | undefined;

  const glide = (param: AudioParam, to: number, seconds: number) => { const t = now(); param.cancelScheduledValues(t); param.setValueAtTime(param.value, t); param.linearRampToValueAtTime(to, t + seconds); };

  function start(sound: Sound, loop: Loop) {
    if (closed) return;
    waiting.delete(sound);
    const buffer = ctx.createBuffer(2, loop.left.length, ctx.sampleRate), gain = ctx.createGain();
    buffer.copyToChannel(loop.left as Float32Array<ArrayBuffer>, 0);
    buffer.copyToChannel(loop.right as Float32Array<ArrayBuffer>, 1);
    gain.gain.value = 0;
    gain.connect(bus);
    const copies = DOUBLED.has(sound) ? [[1, 0], [0.93, 0.41]] : [[1, 0]];
    for (const [speed, from] of copies) {
      const source = ctx.createBufferSource(), part = ctx.createGain();
      source.buffer = buffer; source.loop = true; source.playbackRate.value = speed;
      part.gain.value = 1 / Math.sqrt(copies.length);
      source.connect(part).connect(gain);
      source.start(0, from * buffer.duration);
    }
    voices.set(sound, gain);
    glide(gain.gain, curve(wanted[sound] ?? 0), 1.2);
  }
  const makeHere = (sound: Sound) => void import("./synth").then(({ makeLoop }) => start(sound, makeLoop(sound, ctx.sampleRate, LOOP_LENGTH))).catch(onError);
  function make(sound: Sound) {
    waiting.add(sound);
    if (!worker) {
      worker = new Worker(new URL("./synth.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<Loop & { sound: Sound }>) => start(event.data.sound, event.data);
      // Without a worker the loops are made on the page itself.
      worker.onerror = () => { for (const left of waiting) makeHere(left); };
    }
    worker.postMessage({ sound, rate: ctx.sampleRate, length: LOOP_LENGTH });
  }

  return {
    analyser, rate: ctx.sampleRate,
    mix(levels, fade = 0.15) {
      wanted = { ...levels };
      for (const sound of Object.keys(levels) as Sound[]) if ((levels[sound] ?? 0) > 0 && !voices.has(sound) && !waiting.has(sound)) make(sound);
      for (const [sound, gain] of voices) glide(gain.gain, curve(levels[sound] ?? 0), fade);
    },
    volume(value) { glide(bus.gain, curve(value) * 3.2, 0.08); },
    stopAfter(seconds, fade = 20) {
      const t = now(), p = timer.gain;
      p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(1, t + 0.3);
      if (seconds !== null) { const f = Math.min(fade, seconds); p.setValueAtTime(1, t + Math.max(0.3, seconds - f)); p.linearRampToValueAtTime(0, t + seconds); }
    },
    resume(fade = 1.5) { clearTimeout(napping); void ctx.resume(); glide(door.gain, 1, fade); },
    pause(fade = 0.4) { clearTimeout(napping); glide(door.gain, 0, fade); napping = setTimeout(() => { if (!closed) void ctx.suspend(); }, fade * 1000 + 80); },
    close() { closed = true; clearTimeout(napping); worker?.terminate(); worker = null; glide(door.gain, 0, 0.12); setTimeout(() => void ctx.close(), 180); },
  };
}
