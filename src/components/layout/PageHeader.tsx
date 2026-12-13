import React from 'react';
import {ChevronRight, Home} from 'lucide-react';
import {Link} from 'react-router-dom';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  rightContent?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  icon,
  breadcrumbs,
  action,
  secondaryAction,
  rightContent,
  className = '',
}) => {
  const hasRightZone = Boolean(secondaryAction || action || rightContent);

  return (
    <div className={`space-y-1.5 sm:space-y-2 ${className}`}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Хлебные крошки">
          <ol className="flex flex-wrap items-center gap-1.5 text-[12px] text-text-muted">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              const isRootHome = index === 0 && crumb.to === '/';
              return (
                <li key={`${crumb.label}-${index}`} className="inline-flex items-center gap-1.5">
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
                      aria-label={isRootHome ? crumb.label : undefined}
                      title={isRootHome ? crumb.label : undefined}
                      className="inline-flex items-center gap-1 min-h-[24px] py-0.5 -my-0.5 px-1 -mx-1 hover:text-text-primary transition-colors rounded-sm focus-ring"
                    >
                      {isRootHome ? (
                        <Home className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        crumb.label
                      )}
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

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
          {icon && (
            <span
              aria-hidden="true"
              className="mt-0.5 inline-flex items-center justify-center shrink-0"
            >
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-[22px] sm:text-h1 font-semibold tracking-tight text-text-primary leading-tight">
              {title}
            </h1>
            {description && (
              <p className="mt-0.5 sm:mt-1 text-[12.5px] sm:text-small text-text-muted max-w-[68ch]">
                {description}
              </p>
            )}
          </div>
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
