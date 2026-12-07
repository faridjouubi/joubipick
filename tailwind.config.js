/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx,html}"
  ],
  theme: {
    extend: {
      colors: {
        'joubi-cyan': '#0099cc',
        'joubi-gold': '#e6a817',
        'joubi-red': '#e53935',
        'joubi-green': '#43a047'
      }
    },
  },
  plugins: [],
}
