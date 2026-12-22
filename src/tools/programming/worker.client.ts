// The workers are made in a .client module so the server build (an empty module in its place) does not carry them.
export const createLessonWorker = () => new Worker(new URL('./lesson.worker.ts', import.meta.url), { type: 'module' });
export const createRustWorker = () => new Worker(new URL('./rust/rust.worker.ts', import.meta.url), { type: 'module' });
