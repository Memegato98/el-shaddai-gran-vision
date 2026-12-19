import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        midnight: '#0B132B',
        'accent-blue': '#00A3FF',
        'accent-cyan': '#00E5FF',
        'accent-gold': '#D4AF37',
        'text-pure': '#FFFFFF',
        'surface-gray': '#475569',
      },
      fontFamily: {
        heading: ['Montserrat', 'sans-serif'],
        sans: ['Inter', 'sans-serif'],
        display: ['Syne', 'Outfit', 'sans-serif'],
      },
      boxShadow: {
        'glow-blue': '0 0 20px rgba(0, 163, 255, 0.35)',
        'glow-cyan': '0 0 18px rgba(0, 229, 255, 0.35)',
        'glow-gold': '0 0 18px rgba(212, 175, 55, 0.3)',
      },
    },
  },
  plugins: [],
};

export default config;
