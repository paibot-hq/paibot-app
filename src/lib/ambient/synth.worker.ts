// Makes a loop away from the page, so that the picture does not stop meanwhile.
import { makeLoop, type Sound } from "./synth";

self.onmessage = (event: MessageEvent<{ sound: Sound; rate: number; length: number }>) => {
  const { sound, rate, length } = event.data;
  const { left, right } = makeLoop(sound, rate, length);
  (self as unknown as Worker).postMessage({ sound, left, right }, [left.buffer, right.buffer]);
};
