// What two runs of the same command may differ in: colours, dates, process numbers.
const MONTHS = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
export const normal = (text, extra = []) => {
  // '<cr>' among them: what a carriage return lets the rest of the line write over is gone, as on a screen.
  if (extra.includes('<cr>')) text = text.replace(/\r+\n/g, '\n').replace(/^[^\n]*\r/gm, '');
  let out = text.replace(/\r+\n/g, '\n').replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\x1b\]0;[^\x07]*\x07/g, '').replace(/\x1b\]8;;[^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(new RegExp(`${MONTHS} [ \\d]\\d +(\\d{4}|\\d\\d:\\d\\d(:\\d\\d)?)`, 'g'), 'DATE').replace(/\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d(\.\d+)?)?( [+-]\d{4})?/g, 'DATE')
    .replace(/\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) DATE JST \d{4}/g, 'DATE').replace(/[ \t]+$/gm, '').replace(/^\[(\d+)\] \d+$/gm, '[$1] PID')
    // The keys a terminal shows when they are pressed; the driver's (./real/drive.py) does not.
    .replace(/\^[CZ]/g, '').replace(/\r/g, '\n');
  // One is a pattern, or a pattern and what to put in its place.
  for (const e of extra) if (e !== '<cr>') out = Array.isArray(e) ? out.replace(new RegExp(e[0], 'gm'), e[1]) : out.replace(new RegExp(e, 'gm'), 'IGN');
  return out;
};
