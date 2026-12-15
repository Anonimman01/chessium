import React, {useRef} from 'react';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: Array<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  variant?: 'segmented' | 'surface';
  scrollableOnMobile?: boolean;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'surface',
  scrollableOnMobile = false,
  className = '',
}: TabsProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const enabledIndices = items
      .map((item, index) => (item.disabled ? -1 : index))
      .filter((index) => index !== -1);

    if (enabledIndices.length === 0) return;

    const pos = enabledIndices.indexOf(currentIndex);
    let nextIndex: number | null = null;

    if (e.key === 'ArrowRight') {
      nextIndex = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (e.key === 'ArrowLeft') {
      nextIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (e.key === 'Home') {
      nextIndex = enabledIndices[0];
    } else if (e.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIndex !== null) {
      e.preventDefault();
      onChange(items[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-1.5 sm:gap-2 ${
        scrollableOnMobile
          ? 'flex-nowrap overflow-x-auto max-w-full pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0'
          : 'flex-wrap'
      } ${
        variant === 'segmented'
          ? 'p-1 rounded-subcard bg-sidebar border border-border-subtle inline-flex max-w-full'
          : ''
      } ${className}`}
    >
      {items.map((item, index) => {
        const isActive = value === item.id;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={`min-h-[34px] px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-control text-[12px] sm:text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-ring disabled:opacity-45 disabled:pointer-events-none ${
              isActive
                ? 'bg-accent-surface border border-border-accent text-text-primary'
                : variant === 'segmented'
                  ? 'border border-transparent text-text-secondary hover:text-text-primary hover:bg-elevated'
                  : 'bg-surface border border-border-subtle text-text-secondary hover:text-text-primary hover:border-border-strong'
            }`}
          >
            {item.icon && (
              <span aria-hidden="true" className="inline-flex shrink-0">
                {item.icon}
              </span>
            )}
            <span>{item.label}</span>
            {typeof item.count === 'number' && (
              <span
                className={`tabular-nums text-[11.5px] ${
                  isActive ? 'text-accent-text' : 'text-text-muted'
                }`}
              >
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
