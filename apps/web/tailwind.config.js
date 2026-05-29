/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#09090b", // Deep zinc-950
        foreground: "#fafafa",
        primary: {
          DEFAULT: "#8b5cf6", // Violet-500
          hover: "#7c3aed",   // Violet-600
        },
        card: {
          DEFAULT: "rgba(17, 17, 19, 0.7)", // Glassmorphic card fill
          border: "rgba(255, 255, 255, 0.08)",
        },
        accent: "#d946ef", // Fuchsia-500 accent highlight
      },
      fontFamily: {
        sans: ["var(--font-outfit)", "Inter", "system-ui", "sans-serif"],
      },
      animation: {
        'pulse-subtle': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      }
    },
  },
  plugins: [],
}
