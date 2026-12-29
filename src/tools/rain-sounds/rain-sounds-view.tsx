"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "use-intl";
import ToolLayout from "../../components/tool-layout";
import controls from "../../components/tool-controls.module.css";
import styles from "./rain-sounds.module.css";
import {
  CHANNEL_URL,
  PLAYLIST_URL,
  SOUNDSCAPES,
  TIMER_PRESETS_MIN,
  embedUrl,
  formatTimer,
  watchUrl,
  type SoundscapeId,
} from "./rain-sounds";

export default function RainSounds() {
  const t = useTranslations("App.rainSounds");
  const [selectedKey, setSelectedKey] = useState<SoundscapeId>(SOUNDSCAPES[0].key);
  const [timerMin, setTimerMin] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);

  const selected = SOUNDSCAPES.find(s => s.key === selectedKey) ?? SOUNDSCAPES[0];

  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev === null || prev <= 1) {
          setEnded(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [secondsLeft !== null && secondsLeft > 0]);

  const chooseScene = (key: SoundscapeId) => {
    setSelectedKey(key);
    setEnded(false);
    if (timerMin > 0) setSecondsLeft(timerMin * 60);
  };

  const chooseTimer = (min: number) => {
    setTimerMin(min);
    setEnded(false);
    setSecondsLeft(min > 0 ? min * 60 : null);
  };

  const resume = () => {
    setEnded(false);
    setSecondsLeft(timerMin > 0 ? timerMin * 60 : null);
  };

  return (
    <ToolLayout title={t("title")}>
      <div className={styles.wrap}>
        <div className={styles.stage} data-rain-sounds="stage">
          {ended ? (
            <div className={styles.stopped} data-rain-sounds="ended">
              <strong>{t("timerEndedTitle")}</strong>
              <p>{t("timerEndedBody")}</p>
              <button type="button" className={controls.button} onClick={resume}>
                {t("resume")}
              </button>
            </div>
          ) : (
            <iframe
              key={selected.videoId}
              className={styles.frame}
              src={embedUrl(selected.videoId)}
              title={t(`scenes.${selected.key}.name`)}
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              data-rain-sounds="player"
            />
          )}
        </div>

        <div className={styles.scenes} role="group" aria-label={t("sceneLabel")}>
          {SOUNDSCAPES.map(scene => (
            <button
              key={scene.key}
              type="button"
              className={styles.sceneBtn}
              aria-pressed={scene.key === selected.key}
              data-rain-scene={scene.key}
              onClick={() => chooseScene(scene.key)}
            >
              <span className={styles.sceneName}>{t(`scenes.${scene.key}.name`)}</span>
              <span className={styles.sceneMeta}>{t(`scenes.${scene.key}.meta`)}</span>
            </button>
          ))}
        </div>

        <div className={styles.timerRow}>
          <div className={styles.timerGroup} role="group" aria-label={t("timerLabel")}>
            <span className={styles.timerLabel}>{t("timerLabel")}</span>
            {TIMER_PRESETS_MIN.map(min => (
              <button
                key={min}
                type="button"
                className={styles.timerChip}
                aria-pressed={timerMin === min}
                data-rain-timer={min}
                onClick={() => chooseTimer(min)}
              >
                {min === 0 ? t("timerOff") : t("timerMin", { min })}
              </button>
            ))}
          </div>
          {secondsLeft !== null && !ended && (
            <span className={styles.countdown} data-rain-sounds="countdown" role="timer" aria-live="off">
              {formatTimer(secondsLeft)}
            </span>
          )}
        </div>

        <div className={styles.links}>
          <a href={watchUrl(selected.videoId)} target="_blank" rel="noopener noreferrer">
            {t("openOnYouTube")}
          </a>
          <a href={PLAYLIST_URL} target="_blank" rel="noopener noreferrer">
            {t("openPlaylist")}
          </a>
          <a href={CHANNEL_URL} target="_blank" rel="noopener noreferrer">
            @UnordinaryJapanSounds
          </a>
        </div>

        <p className={styles.note}>{t("note")}</p>
      </div>
    </ToolLayout>
  );
}
