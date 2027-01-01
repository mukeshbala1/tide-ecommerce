/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      /* Finalized Ocean Teal — Premium Light (60-30-10) */
      colors: {
        tide: {
          bg: '#F0F9F8',          // 60% Primary background
          surface: '#FFFFFF',     // Card surface
          secondary: '#134E4A',   // 30% Secondary color (deep teal)
          'secondary-hover': '#0F3F3C',
          accent: '#14B8A6',      // 10% Accent color (vivid ocean teal)
          'accent-hover': '#0D9488',
          'accent-soft': '#E0F5F2',
          text: '#102F2C',        // Primary text
          muted: '#526B68',       // Secondary text
          border: '#D8EAE7',      // Subtle border
          'border-strong': '#B7D7D2',
          studio: '#0B2E2B',      // Low-key 3D hero studio surface
          'studio-deep': '#061D1B',
          danger: '#B42318',      // Semantic error only
          'danger-soft': '#FEF3F2',
          'danger-border': '#FECDCA',
        },
      },
      /* Typography: Plus Jakarta Sans (headings) + Inter (body) */
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      /* Rule 3 — Responsive Type Scale using clamp() */
      fontSize: {
        hero: ['clamp(2.25rem, 5.2vw, 4.5rem)', { lineHeight: '1.08', letterSpacing: '-0.03em', fontWeight: '700' }],
        page: ['clamp(2rem, 3.2vw, 2.5rem)', { lineHeight: '1.15', letterSpacing: '-0.025em', fontWeight: '700' }],
        section: ['clamp(1.5rem, 2.4vw, 2rem)', { lineHeight: '1.2', letterSpacing: '-0.02em', fontWeight: '600' }],
        card: ['clamp(1.125rem, 1.4vw, 1.25rem)', { lineHeight: '1.35', letterSpacing: '-0.015em', fontWeight: '600' }],
        body: ['1rem', { lineHeight: '1.6' }],
        supporting: ['0.875rem', { lineHeight: '1.5' }],
        caption: ['0.75rem', { lineHeight: '1.4', letterSpacing: '0.02em' }],
      },
      /* Rule 2 — 8-point grid semantic tokens (Tailwind default 2=8px, 4=16px, 6=24px, 8=32px, 10=40px, 12=48px, 16=64px, 24=96px) */
      spacing: {
        '8pt': '8px',
        '16pt': '16px',
        '24pt': '24px',
        '32pt': '32px',
        '40pt': '40px',
        '48pt': '48px',
        '64pt': '64px',
        '96pt': '96px',
      },
      borderRadius: {
        sm: '8px',
        md: '12px',
        lg: '16px',
        xl: '24px',
        full: '9999px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16, 47, 44, 0.04), 0 8px 24px -12px rgba(19, 78, 74, 0.08)',
        'card-hover': '0 4px 12px rgba(16, 47, 44, 0.06), 0 20px 36px -16px rgba(19, 78, 74, 0.16)',
        modal: '0 24px 64px -16px rgba(16, 47, 44, 0.24)',
        focus: '0 0 0 3px rgba(20, 184, 166, 0.28)',
      },
      maxWidth: {
        container: '1320px',
      },
      transitionTimingFunction: {
        tide: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'tide-shimmer': {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'tide-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'modal-in': {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        shimmer: 'tide-shimmer 1.6s linear infinite',
        'tide-in': 'tide-in 320ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'modal-in': 'modal-in 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'toast-in': 'toast-in 260ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
      },
    },
  },
  plugins: [],
};
