'use client';

export interface SegmentedOption<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly shortLabel?: string;
}

interface SegmentedTabsProps<T extends string> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly ariaLabel: string;
  readonly size?: 'sm' | 'md';
  readonly className?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: SegmentedTabsProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((item) => item.id === value),
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid rounded-2xl bg-slate-200/80 p-1 ${className}`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      {/* Indicador deslizante por transform (GPU) sin provocar recálculos de layout */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 rounded-xl bg-emerald-700 shadow-sm"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translate3d(${activeIndex * 100}%, 0, 0)`,
          transition: 'transform 220ms var(--ease-out)',
        }}
      />

      {options.map((option) => {
        const isActive = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.id)}
            className={`pressable relative z-10 flex items-center justify-center rounded-xl font-bold whitespace-nowrap transition-colors ${
              size === 'sm' ? 'min-h-10 px-2.5 text-xs sm:text-sm' : 'min-h-11 px-3 text-sm'
            } ${isActive ? 'text-white' : 'text-slate-700 hover:text-slate-950'}`}
          >
            {option.shortLabel ? (
              <>
                <span className="sm:hidden">{option.shortLabel}</span>
                <span className="hidden sm:inline">{option.label}</span>
              </>
            ) : (
              option.label
            )}
          </button>
        );
      })}
    </div>
  );
}
