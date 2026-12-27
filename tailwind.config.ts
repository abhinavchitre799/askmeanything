import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      // The public pages (components/home).
      colors: { night: "#08151b", dusk: "#10232b", mist: "#b4c4c6", moon: "#f5efe2", lamp: "#ffc46b" },
      fontFamily: { display: ["var(--font-display)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};

export default config;
