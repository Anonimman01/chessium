import React, {useId} from 'react';

export type InputSize = 'sm' | 'md' | 'lg';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  rightAction?: React.ReactNode;
  size?: InputSize;
  containerClassName?: string;
  hideLabel?: boolean;
}

const SIZE_CLASSES: Record<InputSize, string> = {
  sm: 'h-[34px] text-[12.5px]',
  md: 'h-[38px] sm:h-[36px] text-[13px]',
  lg: 'h-[42px] text-[14px]',
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      helperText,
      error,
      leftIcon,
      rightIcon,
      rightAction,
      size = 'md',
      disabled = false,
      className = '',
      containerClassName = '',
      hideLabel = false,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const helperId = `${inputId}-helper`;
    const errorId = `${inputId}-error`;
    const describedBy = error ? errorId : helperText ? helperId : undefined;
    const hasRightSlot = Boolean(rightIcon || rightAction);

    return (
      <div className={`w-full ${containerClassName}`}>
        {label && (
          <label
            htmlFor={inputId}
            className={
              hideLabel
                ? 'sr-only'
                : 'block mb-1.5 text-[12.5px] font-medium text-text-secondary'
            }
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {leftIcon && (
            <span
              aria-hidden="true"
              className="absolute left-3 inline-flex items-center justify-center text-text-muted pointer-events-none"
            >
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`w-full rounded-control bg-surface border text-text-primary placeholder:text-text-muted transition-colors duration-150 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
              SIZE_CLASSES[size]
            } ${leftIcon ? 'pl-9' : 'pl-3'} ${hasRightSlot ? 'pr-9' : 'pr-3'} ${
              error
                ? 'border-danger focus:border-danger focus:ring-2 focus:ring-danger/25'
                : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-2 focus:ring-accent/25'
            } ${className}`}
            {...rest}
          />

          {rightAction ? (
            <span className="absolute right-2 inline-flex items-center justify-center text-text-muted">
              {rightAction}
            </span>
          ) : (
            rightIcon && (
              <span
                aria-hidden="true"
                className="absolute right-3 inline-flex items-center justify-center text-text-muted pointer-events-none"
              >
                {rightIcon}
              </span>
            )
          )}
        </div>

        {error ? (
          <p id={errorId} role="alert" className="mt-1.5 text-[12px] text-[#f08b8b]">
            {error}
          </p>
        ) : (
          helperText && (
            <p id={helperId} className="mt-1.5 text-[12px] text-text-muted">
              {helperText}
            </p>
          )
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
