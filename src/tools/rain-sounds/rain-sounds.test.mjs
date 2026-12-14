import test from "node:test";
import assert from "node:assert/strict";
import { SOUNDSCAPES, TIMER_PRESETS_MIN, embedUrl, formatTimer, watchUrl } from "./rain-sounds.ts";

test("embedUrl uses youtube-nocookie and never enables autoplay", () => {
  const url = embedUrl("R_-GuqTRmPI");
  assert.ok(url.startsWith("https://www.youtube-nocookie.com/embed/R_-GuqTRmPI?"));
  assert.ok(!url.includes("autoplay=1"));
});

test("watchUrl points to standard YouTube watch URL", () => {
  assert.equal(watchUrl("iCWSMD0ZPsM"), "https://www.youtube.com/watch?v=iCWSMD0ZPsM");
});

test("SOUNDSCAPES have unique keys and valid 11-char video IDs", () => {
  const keys = new Set(SOUNDSCAPES.map(s => s.key));
  assert.equal(keys.size, SOUNDSCAPES.length);
  for (const s of SOUNDSCAPES) {
    assert.match(s.videoId, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(s.hours >= 1);
  }
});

test("formatTimer formats mm:ss and h:mm:ss cleanly", () => {
  assert.equal(formatTimer(0), "00:00");
  assert.equal(formatTimer(65), "01:05");
  assert.equal(formatTimer(3661), "1:01:01");
  assert.equal(formatTimer(-5), "00:00");
  assert.ok(TIMER_PRESETS_MIN.includes(30));
});
