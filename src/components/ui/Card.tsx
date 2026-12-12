import React from 'react';

export type CardVariant = 'default' | 'elevated' | 'interactive' | 'bordered';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  variant?: CardVariant;
  padding?: CardPadding;
  noPadding?: boolean;
  as?: 'div' | 'section' | 'article';
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-surface border border-border-subtle',
  elevated: 'bg-elevated border border-border-strong',
  interactive:
    'bg-surface border border-border-subtle hover:bg-elevated hover:border-border-strong transition-colors duration-150 focus-ring',
  bordered: 'bg-sidebar border border-border-strong',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3.5 sm:p-4',
  md: 'p-4 sm:p-[18px]',
  lg: 'p-5 sm:p-6',
};

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  noPadding = false,
  as: Component = 'div',
  className = '',
  children,
  ...rest
}) => {
  const resolvedPadding = noPadding ? PADDING_CLASSES.none : PADDING_CLASSES[padding];

  return (
    <Component
      className={`rounded-card ${VARIANT_CLASSES[variant]} ${resolvedPadding} ${className}`}
      {...rest}
    >
      {children}
    </Component>
  );
};
