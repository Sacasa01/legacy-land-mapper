'use client';

import { RotateCcw, X } from 'lucide-react';

interface UndoToastProps {
  readonly message: string;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
}

export function UndoToast({ message, onUndo, onDismiss }: UndoToastProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="callout-enter fixed bottom-28 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-slate-700 bg-slate-900/95 px-4 py-3 text-white shadow-2xl backdrop-blur-md xl:bottom-6"
    >
      <p className="text-sm font-semibold leading-snug">{message}</p>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onUndo}
          className="pressable inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Deshacer</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="pressable flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
