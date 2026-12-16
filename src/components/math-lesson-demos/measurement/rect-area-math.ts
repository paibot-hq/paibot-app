// measurement/rect-area's demo (grid): a rectangle of tate (height) × yoko (width) 1 cm squares.

export const TATE_MAX = 10;
export const YOKO_MAX = 12;
export const START = { tate: 2, yoko: 8 };
// The lesson's three rectangles with a perimeter of 20 cm (9, 16 and 25 cm²).
export const PRESETS = [{ tate: 1, yoko: 9 }, { tate: 2, yoko: 8 }, { tate: 5, yoko: 5 }] as const;

// One square's size in px: as large as fits 300 × 240px, at most 40px (24px at 10 × 12).
export const cellSize = (tate: number, yoko: number) => Math.min(300 / yoko, 240 / tate, 40);
export const area = (tate: number, yoko: number) => tate * yoko;
export const perimeter = (tate: number, yoko: number) => (tate + yoko) * 2;
export const clampSide = (x: number, max: number) => Math.min(max, Math.max(1, Math.round(x)));
