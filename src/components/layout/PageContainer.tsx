import React from 'react';

export interface PageContainerProps {
  children: React.ReactNode;
  width?: 'default' | 'wide' | 'narrow';
  className?: string;
}

const WIDTH_CLASSES: Record<NonNullable<PageContainerProps['width']>, string> = {
  narrow: 'max-w-[960px]',
  default: 'max-w-[1280px]',
  wide: 'max-w-[1440px]',
};

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  width = 'default',
  className = '',
}) => {
  return (
    <div className={`w-full mx-auto ${WIDTH_CLASSES[width]} ${className}`}>
      {children}
    </div>
  );
};
