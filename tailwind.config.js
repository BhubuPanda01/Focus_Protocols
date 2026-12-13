/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        mission: {
          bg: '#0B0D12',
          surface: '#11141C',
          elevated: '#171B26',
          border: '#222836',
          borderSubtle: '#1A1F2B',
          text: '#F3F4F6',
          muted: '#8A94A6',
          lavender: '#9D8DF1',
          violet: '#7C6AE6',
          emerald: '#34D399',
          amber: '#FBBF24',
          rose: '#F87171',
        }
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
