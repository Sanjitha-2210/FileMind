/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#F8F8F4", // Warm White
        surface: {
          50: "#FFFFFF",
          100: "#FDFDFB",
          200: "#F4F6F3",
          300: "#E5E8E4", // Light Grey border
          400: "#D3D7D2",
        },
        primary: {
          50: "#F2F7F4",
          100: "#E8EEE8", // Sage Green secondary
          200: "#C6D8CC",
          300: "#98BAA3",
          500: "#246349",
          600: "#174B36", // Forest Green primary
          700: "#123C2B",
          800: "#0D2C20",
          900: "#081C14",
        },
        accent: {
          50: "#FAF6EE",
          100: "#F3EBD8",
          200: "#E6D7B4",
          300: "#D8C18E",
          500: "#C6A66B", // Champagne Gold
          600: "#AE8E52",
          700: "#8B6F3B",
        },
        text: {
          main: "#303630", // Dark Charcoal
          muted: "#777F78", // Soft Grey
        },
      },
      fontFamily: {
        sans: ["Segoe UI Variable", "Segoe UI", "-apple-system", "BlinkMacSystemFont", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
}
