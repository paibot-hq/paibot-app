import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { OutputItem, RunResult } from '../../lib/code-runner';
import type { CourseId } from './catalog';
import type { Engine } from './engines';
import type { Exercise } from './types';

// One engine for all the code cells of a page. It (and its code) loads when a cell is first touched, never with the page; one cell
// runs at a time.
type Loading = 'idle' | 'loading' | 'ready' | 'failed';
interface Session {
  course: CourseId;
  loading: Loading;
  running: string | null; // the cell whose code is running
  prepare: () => void;
  run: (cell: string, code: string, exercise: Exercise | undefined, emit: (item: OutputItem) => void) => Promise<RunResult | null>;
  stop: () => void;
}
const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;

export function CodeSession({ course, setup, children }: { course: CourseId; setup?: string; children: ReactNode }) {
  const engine = useRef<Promise<Engine> | null>(null);
  const [loading, setLoading] = useState<Loading>('idle');
  const [running, setRunning] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => () => { engine.current?.then(e => e.runner.stop(), () => {}); engine.current = null; }, [course, setup]);

  const session = useMemo<Session>(() => {
    const load = async () => {
      const current = engine.current ??= import('./engines').then(({ ENGINES }) => ENGINES[course](setup));
      setLoading(state => state === 'ready' ? state : 'loading');
      try {
        const ready = await current;
        await ready.runner.prepare?.();
        setLoading('ready');
        return ready;
      } catch (error) {
        // The next try starts again from nothing.
        engine.current?.then(e => e.runner.stop(), () => {});
        engine.current = null;
        setLoading('failed');
        throw error;
      }
    };
    return {
      course, loading: 'idle', running: null,
      prepare: () => { load().catch(() => {}); },
      async run(cell, code, exercise, emit) {
        if (busy.current) return null;
        busy.current = true;
        setRunning(cell);
        try {
          const ready = await load();
          const result = await ready.runner.run(code, '', emit, exercise && ready.check(exercise, setup));
          if (result.timedOut) setLoading('idle');
          return result;
        } catch { return null; } finally {
          busy.current = false;
          setRunning(null);
        }
      },
      // The engine's worker ends with the code it runs, so the next run loads it again.
      stop: () => { engine.current?.then(e => e.runner.stop(), () => {}); setLoading('idle'); },
    };
  }, [course, setup]);

  return <Context.Provider value={{ ...session, loading, running }}>{children}</Context.Provider>;
}
