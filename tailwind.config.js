/** @type {import('tailwindcss').Config} */
const c = (v) => `rgb(var(--cs-${v}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: c('bg'),
        ink: c('ink'),
        muted: c('muted'),
        surface: c('surface'),
        line: c('line'),
        accent: {
          DEFAULT: c('accent'),
          hi: c('accent-hi'),
          lo: c('accent-lo'),
          ink: c('accent-ink'),
          on: c('on-accent'),
        },
        danger: c('danger'),
        ok: c('ok'),
        warn: c('warn'),
      },
      backgroundColor: {
        hover: 'var(--cs-hover)',
        press: 'var(--cs-press)',
        selected: 'var(--cs-selected)',
        groove: 'var(--cs-groove)',
      },
      borderColor: {
        edge: 'var(--cs-edge)',
        'edge-strong': 'var(--cs-edge-strong)',
      },
      borderRadius: {
        ctl: 'var(--cs-r-ctl)',
        dock: 'var(--cs-r-dock)',
        card: 'var(--cs-r-card)',
        dialog: 'var(--cs-r-dialog)',
      },
      boxShadow: {
        'cs-1': 'var(--cs-shadow-1)',
        'cs-2': 'var(--cs-shadow-2)',
        'cs-3': 'var(--cs-shadow-3)',
      },
      fontFamily: {
        serif: 'var(--cs-font-serif)',
        sans: 'var(--cs-font-sans)',
        mono: 'var(--cs-font-mono)',
      },
    },
  },
  plugins: [],
};
