export const RUST_VERSION: string;
export function rustFiles(): Record<'miri.bin' | 'core.bin' | 'std.bin', Uint8Array>;
