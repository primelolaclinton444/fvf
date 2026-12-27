import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './contexts/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: { sans: ['Archivo', 'system-ui', 'sans-serif'] },
      // Each mode sets these in globals.css, so one screen works in every mode.
      colors: {
        ground: 'var(--ground)',
        ink: 'var(--ink)',
        quiet: 'var(--quiet)',
        card: 'var(--card)',
        action: 'var(--action)',
        'action-ink': 'var(--action-ink)',
        navy: '#14213D',
        you: '#FF7A3D',
        them: '#FFF3C4',
      },
    },
  },
  plugins: [],
};
export default config;
