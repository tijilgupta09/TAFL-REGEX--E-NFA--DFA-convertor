import type { Config } from 'tailwindcss';

export default {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        'pastel': {
          'blue': '#a8d5ff',
          'blue-dark': '#6eb3ff',
          'green': '#b5ddb8',
          'pink': '#ffb8d1',
          'lavender': '#d4c5f9',
          'yellow': '#ffe8a0',
          'cream': '#fef9f3',
          'charcoal': '#3a3a3a',
        },
      },
      fontFamily: {
        'sans': ['Inter', 'ui-sans-serif', 'system-ui'],
        'mono': ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular'],
      },
      boxShadow: {
        'pastel-glow': '0 0 20px rgba(168, 213, 255, 0.3)',
        'pastel-green-glow': '0 0 20px rgba(181, 221, 184, 0.3)',
        'pastel-pink-glow': '0 0 20px rgba(255, 184, 209, 0.3)',
        'pastel-lavender-glow': '0 0 20px rgba(212, 197, 249, 0.3)',
      },
      animation: {
        'pastel-scale-in': 'pastel-scale-in 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'pastel-pulse': 'pastel-glow-pulse 1.5s ease-in-out infinite',
      },
      keyframes: {
        'pastel-scale-in': {
          'from': {
            'opacity': '0',
            'transform': 'scale(0.7)',
          },
          'to': {
            'opacity': '1',
            'transform': 'scale(1)',
          },
        },
        'pastel-glow-pulse': {
          '0%, 100%': {
            'box-shadow': '0 0 12px rgba(168, 213, 255, 0.5)',
          },
          '50%': {
            'box-shadow': '0 0 24px rgba(168, 213, 255, 0.8)',
          },
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
