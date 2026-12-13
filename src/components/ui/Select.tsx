import React, {useId} from 'react';
import {ChevronDown} from 'lucide-react';

export type SelectSize = 'sm' | 'md' | 'lg';

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  label?: string;
  helperText?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  size?: SelectSize;
  containerClassName?: string;
  hideLabel?: boolean;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: 'h-[34px] text-[12.5px]',
  md: 'h-[38px] sm:h-[36px] text-[13px]',
  lg: 'h-[42px] text-[14px]',
};

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      id,
      label,
      helperText,
      error,
      leftIcon,
      size = 'md',
      disabled = false,
      className = '',
      containerClassName = '',
      hideLabel = false,
      children,
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const helperId = `${selectId}-helper`;
    const errorId = `${selectId}-error`;
    const describedBy = error ? errorId : helperText ? helperId : undefined;

    return (
      <div className={`w-full ${containerClassName}`}>
        {label && (
          <label
            htmlFor={selectId}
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

          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={`w-full appearance-none rounded-control bg-surface border text-text-primary transition-colors duration-150 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              SIZE_CLASSES[size]
            } ${leftIcon ? 'pl-9' : 'pl-3'} pr-9 ${
              error
                ? 'border-danger focus:border-danger focus:ring-2 focus:ring-danger/25'
                : 'border-border-subtle hover:border-border-strong focus:border-accent focus:ring-2 focus:ring-accent/25'
            } ${className}`}
            {...rest}
          >
            {children}
          </select>

          <span
            aria-hidden="true"
            className="absolute right-2.5 inline-flex items-center justify-center text-text-muted pointer-events-none"
          >
            <ChevronDown className="w-4 h-4" strokeWidth={1.9} />
          </span>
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

Select.displayName = 'Select';
