import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { cx } from '../components/ui';

type Tone = 'success' | 'error' | 'info';
interface Toast { id: number; text: string; tone: Tone }

const Ctx = createContext<(text: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Tone = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 pt-safe" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cx(
              'pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-lift animate-fade-up',
              t.tone === 'error' ? 'border-danger/30 bg-surface text-danger' : 'border-line bg-surface text-ink',
            )}
          >
            <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', t.tone === 'error' ? 'bg-danger' : t.tone === 'info' ? 'bg-muted' : 'bg-sage')} />
            {t.text}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
