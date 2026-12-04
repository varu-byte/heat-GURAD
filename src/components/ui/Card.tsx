import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'muted' | 'glass' | 'flat';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: 'div' | 'section' | 'article';
}

const PADDING_MAP = {
  none: '',
  sm: 'p-4',
  md: 'p-4 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const VARIANT_MAP = {
  default: 'hg-card',
  muted:
    'rounded-[18px] bg-[var(--hg-surface-muted)] border border-[var(--hg-border)] transition-colors duration-200',
  glass: 'hg-glass rounded-[18px] transition-colors duration-200',
  flat: 'rounded-[18px] bg-[var(--hg-surface)] border border-[var(--hg-border)] transition-colors duration-200',
};

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  as: Component = 'div',
  className = '',
  children,
  ...rest
}) => {
  return (
    <Component
      className={`${VARIANT_MAP[variant]} ${PADDING_MAP[padding]} ${className}`.trim()}
      {...rest}
    >
      {children}
    </Component>
  );
};
