"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "use-intl";
import ToolLayout from "../../components/tool-layout";
import { Link } from "../../i18n/navigation";
import styles from "./ambient-noise.module.css";
import type { Player } from "../../lib/ambient/player.client";
import type { Sound } from "../../lib/ambient/synth";
import Spectrum from "./spectrum";
import { clean, GROUPS, PRESETS, PRESET_NAMES, presetOf, TIMERS, type Levels } from "./mixer";

const SAVE_KEY = "paibot-app-ambient-noise";
const FIRST: Levels = PRESETS.rainyRoom;
const TOUCHED = 0.6; // where a sound starts when it is switched on

export default function AmbientNoise() {
  const t = useTranslations("App.ambientNoise");
  const player = useRef<Player | null>(null);
  const [levels, setLevels] = useState<Levels>(FIRST);
  const [volume, setVolume] = useState(0.6);
  const [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false);
  const [minutes, setMinutes] = useState<number>(0), [until, setUntil] = useState<number | null>(null), [left, setLeft] = useState(0);
  const last = useRef<Levels>({});
  const loaded = useRef(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null") as { levels?: unknown; volume?: unknown } | null;
      if (saved) {
        const kept = clean(saved.levels);
        if (Object.keys(kept).length) setLevels(kept);
        if (typeof saved.volume === "number" && saved.volume >= 0 && saved.volume <= 1) setVolume(saved.volume);
      }
    } catch { /* optional */ }
    loaded.current = true;
    return () => { player.current?.close(); player.current = null; };
  }, []);
  useEffect(() => {
    if (loaded.current) try { localStorage.setItem(SAVE_KEY, JSON.stringify({ levels, volume })); } catch { /* optional */ }
    if (playing) player.current?.mix(levels);
  }, [levels, volume, playing]);
  useEffect(() => { player.current?.volume(volume); }, [volume]);

  // The timer is kept by the audio clock; this only counts down on the page and tidies up after the end.
  useEffect(() => {
    if (!playing || until === null) return;
    const tick = () => { const rest = until - Date.now(); setLeft(Math.max(0, Math.ceil(rest / 60000))); if (rest <= 0) { player.current?.pause(0.05); setPlaying(false); setUntil(null); } };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [playing, until]);

  function setTimer(value: number, on = playing) {
    setMinutes(value);
    if (!on) return;
    player.current?.stopAfter(value ? value * 60 : null);
    setUntil(value ? Date.now() + value * 60000 : null);
  }
  async function toggle() {
    if (playing) { player.current?.pause(0.6); setPlaying(false); setUntil(null); return; }
    try {
      // The audio is made on this tap: browsers allow sound only after one, and nothing plays by itself.
      if (!player.current) {
        const { createPlayer } = await import("../../lib/ambient/player.client");
        player.current ??= createPlayer(() => setFailed(true));
        player.current.volume(volume);
      }
      player.current.resume();
      setPlaying(true);
      setTimer(minutes, true);
    } catch { setFailed(true); }
  }
  function change(sound: Sound, value: number) { setLevels(old => clean({ ...old, [sound]: value })); }
  function flip(sound: Sound) {
    const value = levels[sound] ?? 0;
    if (value) { last.current[sound] = value; change(sound, 0); } else change(sound, last.current[sound] ?? TOUCHED);
  }
  const preset = presetOf(levels), silent = Object.keys(levels).length === 0;

  return (
    <ToolLayout title={t("title")}>
      <div className={styles.deck}>
        <div className={styles.main}>
          <button type="button" className={styles.play} aria-pressed={playing} onClick={() => void toggle()} data-ambient="play">
            <svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" /> : <path d="M8 4.8v14.4L19.5 12z" />}</svg>
            {t(playing ? "stop" : "play")}
          </button>
          <label className={styles.volume}><span>{t("volume")}</span><input type="range" min={0} max={100} step={2} value={Math.round(volume * 100)} onChange={event => setVolume(Number(event.target.value) / 100)} /><output>{Math.round(volume * 100)}%</output></label>
          <label className={styles.timer}><span>{t("timer")}</span>
            <select value={minutes} onChange={event => setTimer(Number(event.target.value))}>{TIMERS.map(m => <option key={m} value={m}>{m ? t("timerMinutes", { m }) : t("timerOff")}</option>)}</select>
            <output data-ambient="left">{playing && until !== null ? t("timerLeft", { m: left }) : ""}</output>
          </label>
        </div>
        <Spectrum player={player} playing={playing} label={t("graphLabel")} low={t("graphLow")} high={t("graphHigh")} idle={t("graphIdle")} />
      </div>
      {failed && <p className={styles.note} role="alert">{t("failed")}</p>}
      {playing && silent && <p className={styles.note} role="status">{t("silent")}</p>}

      <div className={styles.chips} role="group" aria-label={t("presetsLabel")}>
        {PRESET_NAMES.map(name => <button key={name} type="button" className={styles.chip} aria-pressed={preset === name} onClick={() => setLevels(PRESETS[name])} data-preset={name}>{t(`presets.${name}`)}</button>)}
      </div>

      {GROUPS.map(group => (
        <section key={group.id} className={styles.group}>
          <h2>{t(`groups.${group.id}`)}</h2>
          <div className={styles.sounds}>
            {group.sounds.map(sound => {
              const value = levels[sound] ?? 0;
              return (
                <div key={sound} className={styles.sound} data-on={value > 0 || undefined}>
                  <button type="button" className={styles.name} aria-pressed={value > 0} onClick={() => flip(sound)} data-sound={sound}>{t(`sounds.${sound}`)}</button>
                  <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} aria-label={t("levelLabel", { sound: t(`sounds.${sound}`) })} onChange={event => change(sound, Number(event.target.value) / 100)} />
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <p className={styles.note}>{t("hint")} <Link href="/fuji">{t("toFuji")}</Link></p>
    </ToolLayout>
  );
}
