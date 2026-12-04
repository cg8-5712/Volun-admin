/**
 * 志愿服务平台设计系统 v2
 * 基于 Flat Design + Teal 主色 + Material Design 3 层级
 * 支持深浅两套主题
 */

export const colors = {
  // Light Theme
  light: {
    primary: '#0D9488',
    primaryHover: '#0F766E',
    primaryActive: '#115E59',
    secondary: '#14B8A6',
    accent: '#EA580C',
    accentHover: '#C2410C',

    background: '#F0FDFA',
    foreground: '#134E4A',

    card: '#FFFFFF',
    cardForeground: '#134E4A',

    muted: '#E8F1F4',
    mutedForeground: '#475569',

    border: '#99F6E4',
    borderHover: '#5EEAD4',

    input: '#FFFFFF',
    inputBorder: '#99F6E4',

    destructive: '#DC2626',
    destructiveHover: '#B91C1C',

    ring: '#0D9488',

    // Status colors (4 families)
    statusDraft: {
      bg: '#E8F1F4',
      text: '#475569',
      border: '#475569',
    },
    statusActive: {
      bg: '#CCFBF1',
      text: '#0F766E',
      border: '#0F766E',
    },
    statusCompleted: {
      bg: '#DCFCE7',
      text: '#166534',
      border: '#166534',
    },
    statusRejected: {
      bg: '#FEE2E2',
      text: '#991B1B',
      border: '#991B1B',
    },
    statusWarning: {
      bg: '#FEF3C7',
      text: '#92400E',
      border: '#F59E0B',
    },
  },

  // Dark Theme
  dark: {
    primary: '#14B8A6',
    primaryHover: '#2DD4BF',
    primaryActive: '#5EEAD4',
    secondary: '#0D9488',
    accent: '#F97316',
    accentHover: '#FB923C',

    background: '#0F172A',
    foreground: '#F8FAFC',

    card: '#1E293B',
    cardForeground: '#F8FAFC',

    muted: '#334155',
    mutedForeground: '#94A3B8',

    border: 'rgba(255, 255, 255, 0.1)',
    borderHover: 'rgba(255, 255, 255, 0.2)',

    input: '#0F172A',
    inputBorder: 'rgba(255, 255, 255, 0.1)',

    destructive: '#EF4444',
    destructiveHover: '#F87171',

    ring: '#14B8A6',

    // Status colors (adjusted for dark mode)
    statusDraft: {
      bg: 'rgba(71, 85, 105, 0.3)',
      text: '#CBD5E1',
      border: '#64748B',
    },
    statusActive: {
      bg: 'rgba(20, 184, 166, 0.2)',
      text: '#5EEAD4',
      border: '#14B8A6',
    },
    statusCompleted: {
      bg: 'rgba(34, 197, 94, 0.2)',
      text: '#86EFAC',
      border: '#22C55E',
    },
    statusRejected: {
      bg: 'rgba(239, 68, 68, 0.2)',
      text: '#FCA5A5',
      border: '#EF4444',
    },
    statusWarning: {
      bg: 'rgba(251, 146, 60, 0.2)',
      text: '#FCD34D',
      border: '#F59E0B',
    },
  },
} as const;

export const spacing = {
  0: '0',
  1: '0.25rem',  // 4px
  2: '0.5rem',   // 8px
  3: '0.75rem',  // 12px
  4: '1rem',     // 16px
  6: '1.5rem',   // 24px
  8: '2rem',     // 32px
  12: '3rem',    // 48px
  16: '4rem',    // 64px
  20: '5rem',    // 80px
} as const;

export const typography = {
  display: {
    fontSize: '1.75rem',  // 28px
    lineHeight: '1.3',
    fontWeight: '700',
  },
  h1: {
    fontSize: '1.375rem', // 22px
    lineHeight: '1.3',
    fontWeight: '600',
  },
  h2: {
    fontSize: '1.125rem', // 18px
    lineHeight: '1.3',
    fontWeight: '600',
  },
  title: {
    fontSize: '1rem',     // 16px
    lineHeight: '1.5',
    fontWeight: '600',
  },
  body: {
    fontSize: '0.875rem', // 14px
    lineHeight: '1.6',
    fontWeight: '400',
  },
  label: {
    fontSize: '0.75rem',  // 12px
    lineHeight: '1.5',
    fontWeight: '500',
    textTransform: 'uppercase' as const,
    letterSpacing: '0.5px',
  },
} as const;

export const layout = {
  sidebarWidth: '224px',
  headerHeight: '64px',
  borderRadius: {
    sm: '4px',
    md: '8px',
    lg: '12px',
    full: '9999px',
  },
  transition: {
    fast: '150ms ease',
    normal: '200ms ease',
    slow: '300ms ease',
  },
} as const;

export const statusConfig = {
  draft: { label: '草稿', icon: 'edit', family: 'draft' },
  preparing: { label: '筹备中', icon: 'edit', family: 'draft' },
  recruiting: { label: '招募中', icon: 'clock', family: 'active' },
  serving: { label: '服务中', icon: 'clock', family: 'active' },
  pending: { label: '待审核', icon: 'clock', family: 'warning' },
  completed: { label: '已完成', icon: 'check', family: 'completed' },
  approved: { label: '已通过', icon: 'check', family: 'completed' },
  rejected: { label: '已驳回', icon: 'x', family: 'rejected' },
  terminated: { label: '已终止', icon: 'x', family: 'rejected' },
} as const;

export type Theme = 'light' | 'dark';
export type StatusKey = keyof typeof statusConfig;
export type StatusFamily = 'draft' | 'active' | 'completed' | 'rejected' | 'warning';

export const getStatusColor = (status: StatusKey, theme: Theme) => {
  const family = statusConfig[status]?.family || 'draft';
  return colors[theme][`status${family.charAt(0).toUpperCase() + family.slice(1)}` as keyof typeof colors.light];
};
