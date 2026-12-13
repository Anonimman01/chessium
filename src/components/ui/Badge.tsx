import React from 'react';

export type BadgeVariant = 'default' | 'success' | 'warning' | 'danger' | 'premium' | 'info';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-elevated text-text-secondary border-border-subtle',
  success: 'bg-success-surface text-success-text border-border-success',
  warning: 'bg-warning/10 text-warning border-warning/30',
  danger: 'bg-danger/10 text-[#f08b8b] border-danger/30',
  premium: 'bg-gold/10 text-gold border-gold/30',
  info: 'bg-info/10 text-[#86b1e6] border-info/30',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'h-[20px] px-1.5 text-[11px] gap-1',
  md: 'h-[24px] px-2 text-[12px] gap-1.5',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'default',
  size = 'sm',
  icon,
  className = '',
  children,
  ...rest
}) => {
  return (
    <span
      className={`inline-flex items-center rounded-[6px] border font-medium whitespace-nowrap shrink-0 tabular-nums ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {icon && (
        <span aria-hidden="true" className="inline-flex shrink-0">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
};
