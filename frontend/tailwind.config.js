/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        clinical: {
          white: '#FFFFFF',
          ice: '#F0F7FC',
          muted: '#F8FAFC',
          blue: '#0077B6',
          teal: '#0D9488',
          navy: '#123047',
          secondary: '#64748B',
          border: '#E2E8F0',
          highlight: '#E0F2FE',
          normal: '#16A34A',
          warning: '#D97706',
          critical: '#DC2626',
          inactive: '#94A3B8',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 3px 0 rgba(18, 48, 71, 0.05), 0 1px 2px -1px rgba(18, 48, 71, 0.05)',
        card: '0 2px 4px -1px rgba(18, 48, 71, 0.06), 0 4px 6px -1px rgba(18, 48, 71, 0.08)',
        modal: '0 10px 15px -3px rgba(18, 48, 71, 0.1), 0 4px 6px -4px rgba(18, 48, 71, 0.1)',
      }
    },
  },
  plugins: [],
}
