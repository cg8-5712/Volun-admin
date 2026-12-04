const themeColor = (token) => ({ opacityValue = 1 }) =>
  `color-mix(in srgb, var(--${token}) calc(${opacityValue} * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: {
    relative: true,
    files: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  },
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Brand colors - work in both themes
        brand: {
          teal: '#14B8A6',
          'teal-dark': '#0D9488',
          orange: '#F97316',
          'orange-dark': '#EA580C',
        },

        // Semantic colors - override with CSS variables for dark mode
        primary: {
          DEFAULT: themeColor('accent'),
          hover: themeColor('accent-hover'),
          active: '#115E59',
        },
        'primary-solid': themeColor('accent-solid'),
        secondary: '#14B8A6',      // Teal 500
        accent: {
          DEFAULT: '#EA580C',      // Orange 600
          hover: '#C2410C',
        },

        // Surface colors
        background: themeColor('page-bg'),
        foreground: themeColor('text-strong'),
        card: {
          DEFAULT: themeColor('surface'),
          foreground: themeColor('text-strong'),
        },
        muted: {
          DEFAULT: themeColor('surface-muted'),
          foreground: themeColor('text-muted'),
        },

        // Border colors
        border: {
          DEFAULT: themeColor('border'),
          hover: themeColor('border-strong'),
        },

        // Input colors
        input: {
          DEFAULT: themeColor('surface'),
          border: themeColor('border-strong'),
        },

        // Destructive
        destructive: {
          DEFAULT: themeColor('danger'),
          hover: '#B91C1C',        // Red 700
        },

        ring: themeColor('focus'),

        // Status colors
        status: {
          draft: {
            bg: '#E8F1F4',
            text: '#475569',
            border: '#475569',
          },
          active: {
            bg: '#CCFBF1',
            text: '#0F766E',
            border: '#0F766E',
          },
          completed: {
            bg: '#DCFCE7',
            text: '#166534',
            border: '#166534',
          },
          rejected: {
            bg: '#FEE2E2',
            text: '#991B1B',
            border: '#991B1B',
          },
          warning: {
            bg: '#FEF3C7',
            text: '#92400E',
            border: '#F59E0B',
          },
        },
      },
      fontFamily: {
        sans: ['Roboto', 'Source Han Sans SC', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'],
      },
      transitionDuration: {
        fast: '150ms',
        normal: '200ms',
        slow: '300ms',
      },
      boxShadow: {
        'primary': '0 8px 24px rgba(13, 148, 136, 0.15)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-up': 'slide-up 200ms ease-out',
      },
    },
  },
  plugins: [],
}
