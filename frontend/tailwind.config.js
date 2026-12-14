/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // ── "Midnight Monsoon" brand palette ───────────────────────────────
        ink: {
          950: '#05081A',
          900: '#0A1029',
          800: '#121A3A',
          700: '#1C2650',
          600: '#2A3768',
          500: '#45527F',
          400: '#7B84A6',
          300: '#AEB4CC',
        },
        sand: {
          50:  '#FFFDF9',
          100: '#FBF6EE',
          200: '#F4EADB',
          300: '#E9D8BD',
          400: '#D6BC94',
        },
        saffron: {
          300: '#FFC08A',
          400: '#FFA45C',
          500: '#FF8A3D',
          600: '#EF6C1E',
          700: '#C75312',
        },
        marigold: {
          300: '#FFDB80',
          400: '#FFC94D',
          500: '#FFB627',
        },
        rani: {
          400: '#F0679A',
          500: '#E0457B',
          600: '#C02F65',
        },
        peacock: {
          300: '#5EEAD4',
          400: '#2DD4BF',
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
        },
        gold: '#C9A15B',
        // ── Night-forest surfaces + brass accents (chat & live voice) ──────
        forest: {
          950: '#040B09',
          900: '#07110E',
          850: '#0A1713',
          800: '#0E1E19',
          700: '#152B24',
          600: '#1F3D34',
          500: '#2E5246',
        },
        brass: {
          200: '#F7E4B3',
          300: '#F2D28A',
          400: '#EBC05F',
          500: '#E0AA3E',
          600: '#C08C28',
        },
        // Legacy tokens (kept so older class names keep working)
        nura: {
          orange: '#FF8A3D',
          pink: '#E0457B',
          purple: '#6D5BD0',
          light: '#FBF6EE',
          dark: '#0A1029',
          gray: '#F4EADB',
        }
      },
      fontFamily: {
        display: ['"Instrument Serif"', 'Georgia', 'serif'],
        serif:   ['"Instrument Serif"', 'Georgia', 'serif'],
        sans:    ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono:    ['"JetBrains Mono"', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'nura-gradient': 'linear-gradient(135deg, #FFB627 0%, #FF8A3D 45%, #E0457B 100%)',
        'saffron-gradient': 'linear-gradient(135deg, #FFB627 0%, #FF8A3D 45%, #E0457B 100%)',
        'peacock-gradient': 'linear-gradient(135deg, #5EEAD4 0%, #14B8A6 45%, #1C2650 100%)',
        'night-gradient': 'radial-gradient(120% 120% at 50% 0%, #1C2650 0%, #0A1029 55%, #05081A 100%)',
        'nura-radial': 'radial-gradient(circle at var(--x, 50%) var(--y, 50%), #E0457B 0%, #FF8A3D 40%, transparent 80%)',
      },
      boxShadow: {
        'glass': '0 8px 32px 0 rgba(10, 16, 41, 0.08)',
        'glass-sm': '0 4px 16px 0 rgba(10, 16, 41, 0.06)',
        'glow': '0 0 24px rgba(255, 138, 61, 0.45)',
        'glow-teal': '0 0 24px rgba(45, 212, 191, 0.45)',
        'lift': '0 24px 60px -20px rgba(10, 16, 41, 0.35)',
        'card': '0 1px 2px rgba(10,16,41,0.04), 0 8px 24px -8px rgba(10,16,41,0.10)',
      },
      backdropBlur: {
        'glass': '20px',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        'ken-burns': { '0%': { transform: 'scale(1.08) translate(0,0)' }, '100%': { transform: 'scale(1.22) translate(-2%, -2%)' } },
        'pano-pan': { '0%': { backgroundPosition: '0% 50%' }, '100%': { backgroundPosition: '100% 50%' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'text-shimmer': { '0%': { backgroundPosition: '200% 0' }, '100%': { backgroundPosition: '-200% 0' } },
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
        'ping-soft': { '0%': { transform: 'scale(1)', opacity: 0.6 }, '100%': { transform: 'scale(2.2)', opacity: 0 } },
        eq: { '0%,100%': { transform: 'scaleY(0.3)' }, '50%': { transform: 'scaleY(1)' } },
        twinkle: { '0%,100%': { opacity: 0.2 }, '50%': { opacity: 1 } },
        'gradient-x': { '0%,100%': { backgroundPosition: '0% 50%' }, '50%': { backgroundPosition: '100% 50%' } },
      },
      animation: {
        'fade-up': 'fade-up 0.5s cubic-bezier(.2,.8,.2,1) both',
        marquee: 'marquee 40s linear infinite',
        'ken-burns': 'ken-burns 14s ease-out both',
        'pano-pan': 'pano-pan 60s linear infinite alternate',
        float: 'float 6s ease-in-out infinite',
        'text-shimmer': 'text-shimmer 3s linear infinite',
        'spin-slow': 'spin-slow 18s linear infinite',
        'ping-soft': 'ping-soft 2.4s cubic-bezier(0,0,.2,1) infinite',
        eq: 'eq 1s ease-in-out infinite',
        twinkle: 'twinkle 3s ease-in-out infinite',
        'gradient-x': 'gradient-x 6s ease infinite',
      },
    },
  },
  plugins: [],
}
