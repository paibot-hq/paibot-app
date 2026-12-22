"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useLocale, useTranslations } from "use-intl";
import ToolLayout from "../../components/tool-layout";
import { Link } from "../../i18n/navigation";
import styles from "./fuji.module.css";
import type { Player } from "../../lib/ambient/player.client";
import type { Scene } from "./scene.client";
import { dayStart, minuteOfDay, monthOf, skyAt, sunAlt, sunTimes, JST } from "./sky";
import { CLOUDS, soundsFor, WEATHERS, WINDS, type Weather } from "./weather";

const MINUTE = 60000;
// A day in two minutes, a step four times a second.
const LAPSE_STEP = 250, LAPSE_SPEED = 720;
const SKY: [number, string][] = [[-18, "#0d1326"], [-12, "#142042"], [-7, "#343e6e"], [-3, "#966276"], [0, "#e28e68"], [5, "#aabed6"], [15, "#68a4dc"], [35, "#4088d0"]];
const two = (n: number) => String(n).padStart(2, "0");
const hm = (minute: number) => `${Math.floor(minute / 60) % 24}:${two(minute % 60)}`;

type Mode = "live" | "held" | "lapse";
type Status = "loading" | "ready" | "unsupported";

export default function FujiView() {
  const t = useTranslations("App.fuji");
  const locale = useLocale();
  const stage = useRef<HTMLDivElement | null>(null), canvas = useRef<HTMLCanvasElement | null>(null);
  const scene = useRef<Scene | null>(null), player = useRef<Player | null>(null);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  // The clock is read in the browser only: the server's page shows no time.
  const [time, setTime] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>("live");
  const [weather, setWeather] = useState<Weather>("clear");
  const [cloud, setCloud] = useState(CLOUDS.clear), [wind, setWind] = useState(WINDS.clear), [yaw, setYaw] = useState(0);
  const [moving, setMoving] = useState(true), [playing, setPlaying] = useState(false), [volume, setVolume] = useState(0.6);
  const [full, setFull] = useState(false), [idle, setIdle] = useState(false), [attempt, setAttempt] = useState(0);
  const now = useRef({ time: 0, weather, cloud, wind, yaw, moving });
  now.current = { time: time ?? 0, weather, cloud, wind, yaw, moving };

  useEffect(() => {
    // ?t=2026-12-22T16:40 (Japan's time) opens at that time.
    const asked = new URLSearchParams(window.location.search).get("t"), at = asked ? Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(asked) ? asked : `${asked}+09:00`) : NaN;
    if (Number.isFinite(at)) { setTime(at); setMode("held"); } else setTime(Date.now());
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMoving(false);
  }, []);

  const known = time !== null;
  useEffect(() => {
    if (!known) return;
    let cancelled = false, tries = attempt;
    void (async () => {
      const { createScene, FINE, LIGHT } = await import("./scene.client");
      if (cancelled || !canvas.current) return;
      const small = window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;
      const made = createScene(canvas.current, now.current, small ? LIGHT : FINE, () => setStatus("ready"), () => {
        // The graphics were taken away (a phone short of memory does this): start again once, on a new canvas.
        if (cancelled) return;
        if (tries++ < 1) { setStatus("loading"); setAttempt(tries); } else setStatus("unsupported");
      });
      if (!made) { setStatus("unsupported"); return; }
      scene.current = made;
    })().catch(() => { if (!cancelled) setStatus("unsupported"); });
    return () => { cancelled = true; scene.current?.dispose(); scene.current = null; };
  }, [known, attempt]);

  useEffect(() => { if (time !== null) scene.current?.set({ time, weather, cloud, wind, yaw, moving }); }, [time, weather, cloud, wind, yaw, moving]);

  useEffect(() => {
    if (mode === "held") return;
    const id = setInterval(() => { if (!document.hidden) setTime(old => mode === "live" ? Date.now() : (old ?? Date.now()) + LAPSE_STEP * LAPSE_SPEED); }, mode === "live" ? 20000 : LAPSE_STEP);
    return () => clearInterval(id);
  }, [mode]);

  // Sound: what the shore sounds like in this weather. Quiet while the page is hidden, gone when it is left.
  const minute = time === null ? 0 : minuteOfDay(time), month = time === null ? 1 : monthOf(time);
  const height = time === null ? 0 : Math.round(sunAlt(time));
  useEffect(() => { if (playing) player.current?.mix(soundsFor(weather, wind, month, height), 1); }, [playing, weather, wind, month, height]);
  useEffect(() => { player.current?.volume(volume); }, [volume]);
  useEffect(() => {
    const quiet = () => { if (!playing) return; if (document.hidden) player.current?.pause(0.3); else player.current?.resume(); };
    document.addEventListener("visibilitychange", quiet);
    return () => document.removeEventListener("visibilitychange", quiet);
  }, [playing]);
  useEffect(() => () => { player.current?.close(); player.current = null; }, []);
  async function toggleSound() {
    if (playing) { setPlaying(false); player.current?.pause(); return; }
    if (!player.current) {
      const { createPlayer } = await import("../../lib/ambient/player.client");
      player.current ??= createPlayer();
      player.current.volume(volume);
    }
    player.current.resume();
    setPlaying(true);
  }

  function choose(next: Weather) { setWeather(next); setCloud(CLOUDS[next]); setWind(WINDS[next]); }
  function toMinute(value: number) { if (time !== null) { setMode("held"); setTime(dayStart(time) + value * MINUTE); } }
  function toMonth(value: number) {
    if (time === null) return;
    const d = new Date(time + JST), day = Math.min(d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), value, 0)).getUTCDate());
    setMode("held");
    setTime(Date.UTC(d.getUTCFullYear(), value - 1, day, d.getUTCHours(), d.getUTCMinutes()) - JST);
  }

  // The whole screen. An iPhone has no full screen for a page, so the stage is also spread over the window.
  function open() { setFull(true); void stage.current?.requestFullscreen?.().catch(() => {}); }
  function shut() { setFull(false); if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); }
  useEffect(() => {
    if (!full) { setIdle(false); return; }
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => { setIdle(false); clearTimeout(timer); timer = setTimeout(() => setIdle(true), 4000); };
    const key = (event: KeyboardEvent) => { wake(); if (event.key === "Escape") setFull(false); };
    const change = () => { if (!document.fullscreenElement) setFull(false); };
    wake();
    window.addEventListener("pointermove", wake); window.addEventListener("pointerdown", wake); window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", change);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(timer); window.removeEventListener("pointermove", wake); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", key); document.removeEventListener("fullscreenchange", change); document.body.style.overflow = before; };
  }, [full]);

  function down(event: ReactPointerEvent<HTMLCanvasElement>) { drag.current = { x: event.clientX, yaw }; event.currentTarget.setPointerCapture(event.pointerId); }
  function move(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!drag.current || !scene.current) return;
    const most = scene.current.maxYaw(), turn = (drag.current.x - event.clientX) / event.currentTarget.clientWidth;
    setYaw(Math.max(-most, Math.min(most, drag.current.yaw + turn * 0.9)));
  }
  function save() {
    scene.current?.picture(blob => {
      if (!blob) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "fuji.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
  }

  const day = time === null ? null : dayStart(time);
  const colours = useMemo(() => day === null ? undefined : `linear-gradient(to right, ${Array.from({ length: 49 }, (_, i) => {
    const alt = sunAlt(day + i * 30 * MINUTE), k = SKY.findIndex(([a]) => alt < a);
    const c = k === 0 ? SKY[0][1] : k < 0 ? SKY[SKY.length - 1][1] : `color-mix(in srgb, ${SKY[k][1]} ${Math.round(100 * (alt - SKY[k - 1][0]) / (SKY[k][0] - SKY[k - 1][0]))}%, ${SKY[k - 1][1]})`;
    return `${c} ${(i / 0.48).toFixed(1)}%`;
  }).join(", ")})`, [day]);
  const sun = useMemo(() => day === null ? null : sunTimes(day), [day]);
  const moon = time === null ? null : skyAt(time).moon;
  const date = time === null ? "" : new Intl.DateTimeFormat(locale, { timeZone: "Asia/Tokyo", year: "numeric", month: "long", day: "numeric" }).format(time);
  const slider = (
    <input className={styles.day} style={{ backgroundImage: colours }} type="range" min={0} max={1439} step={1} value={minute} disabled={time === null} aria-label={t("timeLabel")} aria-valuetext={hm(minute)} onChange={event => toMinute(Number(event.target.value))} data-fuji="time" />
  );

  return (
    <ToolLayout title={t("title")} aboutWide>
      <div ref={stage} className={styles.stage} data-full={full || undefined} data-idle={idle || undefined} data-fuji="stage" data-status={status}>
        <canvas key={attempt} ref={canvas} className={styles.canvas} role="img" aria-label={t("canvasLabel", { weather: t(`weather.${weather}`), time: hm(minute) })} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
        {status !== "ready" && <p className={styles.message} role="status">{t(status === "loading" ? "loading" : "unsupported")}</p>}
        {full ? (
          <div className={styles.over}>
            <span className={styles.clock}>{hm(minute)}</span>
            {slider}
            <button type="button" className={styles.glass} aria-pressed={playing} onClick={() => void toggleSound()}>{t(playing ? "soundOff" : "soundOn")}</button>
            <button type="button" className={styles.glass} onClick={shut}>{t("close")}</button>
          </div>
        ) : status === "ready" && <button type="button" className={`${styles.glass} ${styles.expand}`} onClick={open}>{t("fullscreen")}</button>}
      </div>

      <div className={styles.controls}>
        <div className={styles.now}>
          <strong className={styles.time} data-fuji="clock">{time === null ? "–:–" : hm(minute)}</strong>
          <span className={styles.facts}>{date}{sun && <> · {t("sun", { rise: hm(sun.rise), set: hm(sun.set) })}</>}{moon && <> · {t(moon.alt > 0 ? "moonUp" : "moonDown", { lit: Math.round(moon.lit * 100) })}</>}</span>
        </div>
        {slider}
        <div className={styles.buttons}>
          <button type="button" className={styles.button} aria-pressed={mode === "live"} onClick={() => { setMode("live"); setTime(Date.now()); }}>{t("live")}</button>
          <button type="button" className={styles.button} aria-pressed={mode === "lapse"} onClick={() => setMode(mode === "lapse" ? "held" : "lapse")} data-fuji="lapse">{t(mode === "lapse" ? "lapseStop" : "lapse")}</button>
          <button type="button" className={styles.button} aria-pressed={playing} onClick={() => void toggleSound()} data-fuji="sound">{t(playing ? "soundOff" : "soundOn")}</button>
        </div>
        <div className={styles.chips} role="radiogroup" aria-label={t("weatherLabel")}>
          {WEATHERS.map(name => <button key={name} type="button" role="radio" aria-checked={weather === name} className={styles.chip} onClick={() => choose(name)} data-weather={name}>{t(`weather.${name}`)}</button>)}
        </div>
        <div className={styles.rows}>
          <label className={styles.row}><span>{t("month")}</span><input type="range" min={1} max={12} step={1} value={month} disabled={time === null} aria-valuetext={t("monthValue", { month })} onChange={event => toMonth(Number(event.target.value))} /><output>{t("monthValue", { month })}</output></label>
          <label className={styles.row}><span>{t("clouds")}</span><input type="range" min={0} max={100} step={5} value={Math.round(cloud * 100)} onChange={event => setCloud(Number(event.target.value) / 100)} /><output>{Math.round(cloud * 100)}%</output></label>
          <label className={styles.row}><span>{t("wind")}</span><input type="range" min={0} max={100} step={5} value={Math.round(wind * 100)} onChange={event => setWind(Number(event.target.value) / 100)} /><output>{Math.round(wind * 100)}%</output></label>
          {playing && <label className={styles.row}><span>{t("volume")}</span><input type="range" min={0} max={100} step={5} value={Math.round(volume * 100)} onChange={event => setVolume(Number(event.target.value) / 100)} /><output>{Math.round(volume * 100)}%</output></label>}
        </div>
        <div className={styles.buttons}>
          <button type="button" className={styles.plain} aria-pressed={!moving} onClick={() => setMoving(!moving)}>{t(moving ? "still" : "move")}</button>
          <button type="button" className={styles.plain} onClick={save} disabled={status !== "ready"}>{t("save")}</button>
        </div>
      </div>
      <p className={styles.note}>{t("hint")}</p>
      <p className={styles.note}>{t("made")} <Link href="/ambient-noise">{t("toNoise")}</Link></p>
    </ToolLayout>
  );
}
