import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Clinical blue: the colour of hospital systems people already trust.
        // 600 is the button colour and keeps white text above 4.5:1 contrast.
        primary: {
          50: "#f0f5fe",
          100: "#dee9fc",
          200: "#c4d7fa",
          300: "#9bbcf6",
          400: "#6b99ef",
          500: "#4378e6",
          600: "#2c5dcb",
          700: "#2449a6",
          800: "#233e86",
          900: "#21366b",
          950: "#172246",
        },
        // Cool, near-neutral greys: paper and steel, not tinted toward the brand.
        slate: {
          50: "#f8f9fb",
          100: "#f1f3f6",
          200: "#e3e7ed",
          300: "#cdd3dc",
          400: "#98a1b0",
          500: "#667085",
          600: "#4a5568",
          700: "#364152",
          800: "#202939",
          900: "#121926",
          950: "#0b111c",
        },
        // Second colour, for chart series and "healthy" markers only.
        accent: {
          50: "#eefbf8",
          100: "#d3f4ec",
          200: "#a9e8da",
          300: "#71d5c2",
          400: "#3abaa6",
          500: "#18a08d",
          600: "#0e8172",
          700: "#10675d",
        },
        sidebar: {
          DEFAULT: "#0e1525",
          hover: "#172036",
          active: "#1d2842",
          border: "#1c2638",
          muted: "#8e99ae",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Inter", "sans-serif"],
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 1px 2px 0 rgb(16 24 40 / 0.05)",
        card: "0 1px 2px rgb(16 24 40 / 0.04)",
        elevated: "0 6px 16px -6px rgb(16 24 40 / 0.12), 0 2px 4px -2px rgb(16 24 40 / 0.05)",
        popover: "0 12px 32px -4px rgb(15 23 42 / 0.16), 0 4px 8px -4px rgb(15 23 42 / 0.08)",
      },
      fontSize: {
        "2xs": ["11px", { lineHeight: "16px" }],
      },
      borderRadius: {
        xl: "12px",
        "2xl": "16px",
      },
    },
  },
  plugins: [],
};

export default config;
