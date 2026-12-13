import React from 'react';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  headingAs?: 'h2' | 'h3' | 'p';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  headingAs: Heading = 'h2',
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-5 px-3' : 'py-8 px-4'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className="w-10 h-10 rounded-subcard bg-elevated border border-border-subtle flex items-center justify-center text-text-muted"
      >
        {icon}
      </div>

      <Heading className="mt-3 text-[15px] font-semibold text-text-primary leading-snug">
        {title}
      </Heading>

      {description && (
        <p className="mt-1.5 text-[12.5px] text-text-muted max-w-[360px] leading-relaxed">
          {description}
        </p>
      )}

      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
