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
        // Clinical teal: the colour of scrubs and sterile packaging. 600 is the
        // button colour and keeps white text above 4.5:1 contrast.
        primary: {
          50: "#effbf9",
          100: "#d7f5f0",
          200: "#b0eae2",
          300: "#7ddad0",
          400: "#43c1b7",
          500: "#1aa69d",
          600: "#0c857f",
          700: "#0d6a67",
          800: "#0f5553",
          900: "#104645",
          950: "#04292a",
        },
        // Neutrals carry a little of the brand hue so greys never look dirty next to teal.
        slate: {
          50: "#f5f8f9",
          100: "#edf2f3",
          200: "#dfe7e9",
          300: "#c6d2d5",
          400: "#93a5a9",
          500: "#63777c",
          600: "#485b60",
          700: "#35464a",
          800: "#1f2f33",
          900: "#132226",
          950: "#091517",
        },
        // Second brand colour for charts, highlights and "new" markers.
        accent: {
          50: "#f1f6ff",
          100: "#e0ebff",
          200: "#c3d8ff",
          300: "#98bbff",
          400: "#6795fb",
          500: "#4472f3",
          600: "#2f55dd",
          700: "#2743b5",
        },
        sidebar: {
          DEFAULT: "#082a2e",
          hover: "#0e383d",
          active: "#12474c",
          border: "#123a3f",
          muted: "#86a8ab",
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
        soft: "0 1px 2px 0 rgb(9 40 44 / 0.05)",
        card: "0 1px 2px rgb(6 42 48 / 0.04), 0 12px 28px -16px rgb(6 42 48 / 0.18)",
        elevated: "0 8px 22px -6px rgb(9 40 44 / 0.14), 0 2px 6px -2px rgb(9 40 44 / 0.06)",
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
