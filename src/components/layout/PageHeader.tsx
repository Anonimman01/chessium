import React from 'react';
import {ChevronRight} from 'lucide-react';
import {Link} from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumbs?: BreadcrumbItem[];
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  rightContent?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  breadcrumbs,
  action,
  secondaryAction,
  rightContent,
  className = '',
}) => {
  const hasRightZone = Boolean(secondaryAction || action || rightContent);

  return (
    <div className={`space-y-1.5 ${className}`}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Хлебные крошки">
          <ol className="flex flex-wrap items-center gap-1 text-[12px] text-text-muted">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <li key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1">
                  {index > 0 && (
                    <ChevronRight
                      className="w-3.5 h-3.5 text-text-muted/70 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                  {crumb.to && !isLast ? (
                    <Link
                      to={crumb.to}
                      className="inline-flex items-center min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 hover:text-text-primary transition-colors rounded-sm focus-ring"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      className={isLast ? 'text-text-secondary font-medium' : undefined}
                    >
                      {crumb.label}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-h2 text-text-primary">{title}</h1>
          {description && (
            <p className="mt-1 text-small text-text-muted max-w-[68ch]">{description}</p>
          )}
        </div>

        {hasRightZone && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {secondaryAction}
            {action}
            {rightContent}
          </div>
        )}
      </div>
    </div>
  );
};
