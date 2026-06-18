/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#07a5d7",
          50: "#e8f5fc",
          100: "#c5e8f5",
          200: "#9dd4ed",
          300: "#66bbe0",
          400: "#37a3d3",
          500: "#07a5d7",
          600: "#0588b8",
          700: "#047099",
          800: "#065a7a",
          900: "#0a4a65",
        },
        secondary: {
          DEFAULT: "#5ec8e8",
          50: "#eef9fd",
          100: "#d6f0fa",
          200: "#aee3f4",
          300: "#7dd0ec",
          400: "#5ec8e8",
          500: "#5ec8e8",
          600: "#2eb0dc",
          700: "#1a8fb8",
          800: "#166f8f",
          900: "#145a75",
        },
      },
    },
  },
  plugins: [],
};
