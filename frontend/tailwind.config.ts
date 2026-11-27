/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#FBFBF9", // Warm white
        surface: {
          50: "#FFFFFF",
          100: "#F9FAF9",
          200: "#F3F4F3",
          300: "#E5E7EB",
          400: "#D1D5DB",
        },
        primary: {
          50: "#EDF7F2",
          100: "#D6ECE1",
          200: "#AFD9C4",
          500: "#2D6A4F",
          600: "#1E4D38", // Deep forest green
          700: "#163B2B",
          800: "#102B1F",
          900: "#0A1D15",
        },
        accent: {
          50: "#FAF6E8",
          100: "#F4ECC9",
          200: "#ECDDA2",
          500: "#D4AF37", // Champagne gold
          600: "#B89423",
          700: "#8C6E15",
        },
      },
      fontFamily: {
        sans: ["Segoe UI Variable", "Segoe UI", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
}
