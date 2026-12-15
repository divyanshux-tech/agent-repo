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
        // ── Chat & live voice: the homepage's dark pine surfaces + zest-lime accent.
        //    (Token names kept so no component markup changes; only the colours do.)
        forest: {
          950: '#08120C',
          900: '#0B1610',
          850: '#0F1C14',
          800: '#112117',
          700: '#18301F',
          600: '#22412B',
          500: '#355A3E',
        },
        brass: {
          200: '#F1F9C4',
          300: '#E6F58A',
          400: '#D7EE4E',
          500: '#C6E02F',
          600: '#A9C21B',
        },
        // ── Homepage: daylight palette — deep lagoon teal + terracotta clay ──
        lagoon: {
          50:  '#EEF6F5',
          100: '#D7EBE8',
          200: '#A9D3CD',
          400: '#3E8F86',
          600: '#126B63',
          700: '#0D554F',
          800: '#0B4440',
          900: '#0A2E2B',
        },
        clay: {
          50:  '#FDF3EE',
          100: '#FAE2D6',
          400: '#E58A62',
          500: '#D9693F',
          600: '#BF5530',
        },
        paper: '#FAFAF7',
        // ── Public pages (home, auth): sage paper, deep pine ink, one zesty lime accent ──
        meadow: {
          50:  '#F5F7EF',
          100: '#E9EDDD',
          200: '#DCE2CA',
          300: '#C3CCA8',
          400: '#9AA77E',
        },
        pine: {
          950: '#0B1610',
          900: '#112117',
          800: '#18301F',
          700: '#22412B',
          600: '#355A3E',
          500: '#577459',
          400: '#86998A',
        },
        zest: {
          300: '#E6F58A',
          400: '#D7EE4E',
          500: '#C6E02F',
          600: '#A9C21B',
        },
        // Legacy tokens (kept so older class names keep working)
        safar: {
          orange: '#FF8A3D',
          pink: '#E0457B',
          purple: '#6D5BD0',
          light: '#FBF6EE',
          dark: '#0A1029',
          gray: '#F4EADB',
        }
      },
      fontFamily: {
        // One family everywhere, like a modern product site: Plus Jakarta Sans. Headings use
        // medium weight with tight tracking; text inside cards uses the light (300) weight.
        // Fraunces only for the few serif display accents (e.g. "Where shall we go?").
        display: ['Fraunces', 'Georgia', 'serif'],
        serif:   ['Fraunces', 'Georgia', 'serif'],
        heading: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans:    ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono:    ['"JetBrains Mono"', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'safar-gradient': 'linear-gradient(135deg, #FFB627 0%, #FF8A3D 45%, #E0457B 100%)',
        'saffron-gradient': 'linear-gradient(135deg, #FFB627 0%, #FF8A3D 45%, #E0457B 100%)',
        'peacock-gradient': 'linear-gradient(135deg, #5EEAD4 0%, #14B8A6 45%, #1C2650 100%)',
        'night-gradient': 'radial-gradient(120% 120% at 50% 0%, #1C2650 0%, #0A1029 55%, #05081A 100%)',
        'safar-radial': 'radial-gradient(circle at var(--x, 50%) var(--y, 50%), #E0457B 0%, #FF8A3D 40%, transparent 80%)',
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
