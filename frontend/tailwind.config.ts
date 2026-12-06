import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#121317",
        "surface-container-lowest": "#0d0e12",
        "surface-container-low": "#1a1b20",
        "surface-container": "#1f1f24",
        "surface-container-high": "#292a2e",
        "surface-bright": "#38393e",
        "on-surface": "#e3e2e8",
        "on-surface-variant": "#c0c6d6",
        outline: "#8b91a0",
        "outline-variant": "#414754",
        primary: "#aac7ff",
        "primary-container": "#3e90ff",
        "on-primary-fixed": "#001b3e",
        secondary: "#ffb95f",
        tertiary: "#47e266",
        error: "#ffb4ab",
      },
      fontFamily: {
        sans: ['"Segoe UI Variable"', '"Segoe UI"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', '"Consolas"', "monospace"],
      },
      boxShadow: {
        glass: "inset 0 1px 0 0 rgba(255, 255, 255, 0.14), 0 20px 44px rgba(0, 0, 0, 0.58)",
        modal: "inset 0 1px 0 0 rgba(255, 255, 255, 0.16), 0 28px 64px rgba(0, 0, 0, 0.78)",
      },
      transitionTimingFunction: {
        studio: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
