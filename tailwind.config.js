/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#F1F4F9',
          100: '#DCE4F0',
          200: '#B8CCE8',
          300: '#8FA5C8',
          400: '#5C7AAB',
          500: '#3E5A8C',
          600: '#1C2E4D',
          700: '#2B3E62',
          800: '#15233A',
          900: '#0E1828',
        },
      },
      keyframes: {
        'fade-slide-in': {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Landing-page ticker: the track holds two copies of its items, so
        // sliding by half its width loops seamlessly.
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        'fade-slide-in': 'fade-slide-in 300ms ease-out',
        marquee: 'marquee 48s linear infinite',
      },
    },
  },
  plugins: [],
};
