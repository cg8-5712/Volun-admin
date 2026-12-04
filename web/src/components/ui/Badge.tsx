import React from 'react';

export type BadgeVariant = 'draft' | 'active' | 'completed' | 'rejected' | 'warning';

export interface BadgeProps {
  variant: BadgeVariant;
  children: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  draft: 'badge-draft',
  active: 'badge-active',
  completed: 'badge-completed',
  rejected: 'badge-rejected',
  warning: 'badge-warning',
};

export function Badge({ variant, children, icon, className = '' }: BadgeProps) {
  return (
    <span className={`ui-badge ${variantClasses[variant]} ${className}`}>
      {icon && <span className="w-3 h-3 flex-shrink-0">{icon}</span>}
      {children}
    </span>
  );
}

// Status icon components
export const StatusIcons = {
  edit: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  ),
  clock: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  ),
};
