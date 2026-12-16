import React from 'react';
import {Loader2} from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'subtle' | 'gold' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent hover:bg-accent-hover text-[#0C0D10] border border-transparent',
  secondary:
    'bg-elevated hover:bg-[#222630] text-text-primary border border-border-strong',
  ghost:
    'bg-transparent hover:bg-elevated text-text-secondary hover:text-text-primary border border-transparent',
  subtle:
    'bg-accent-surface hover:bg-accent-surface-hover text-accent-text border border-border-accent',
  gold:
    'bg-gold hover:bg-gold-hover text-[#15130d] border border-transparent',
  danger:
    'bg-danger hover:bg-[#c34747] text-white border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-[32px] px-3 text-[12.5px] gap-1.5 touch-target',
  md: 'h-[36px] px-4 text-[13px] gap-2 touch-target',
  lg: 'h-[42px] px-5 text-[14px] gap-2',
};

export interface GetButtonClassesOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

export function getButtonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
}: GetButtonClassesOptions = {}): string {
  const hasFlexSizing = /\b(flex-1|flex-auto|shrink)\b/.test(className);
  return `inline-flex items-center justify-center rounded-control font-semibold whitespace-nowrap ${
    hasFlexSizing ? 'shrink' : 'shrink-0'
  } transition-colors duration-150 cursor-pointer select-none active:scale-[0.99] focus-ring disabled:opacity-50 disabled:pointer-events-none ${
    VARIANT_CLASSES[variant]
  } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled = false,
      leftIcon,
      rightIcon,
      fullWidth = false,
      type = 'button',
      className = '',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={getButtonClasses({variant, size, fullWidth, className})}
        {...rest}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin shrink-0" strokeWidth={2} aria-hidden="true" />
        ) : (
          leftIcon && (
            <span aria-hidden="true" className="inline-flex shrink-0">
              {leftIcon}
            </span>
          )
        )}
        {children !== undefined && children !== null && (
          <span className="inline-flex items-center">{children}</span>
        )}
        {!loading && rightIcon && (
          <span aria-hidden="true" className="inline-flex shrink-0">
            {rightIcon}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
