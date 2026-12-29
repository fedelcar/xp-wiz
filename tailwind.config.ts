import type { Config } from "tailwindcss";

// Every theme colour is a CSS variable (see app/globals.css), so light and dark
// mode swap by toggling the `dark` class on <html> — no `dark:` variants needed.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        af: {
          // Official Air France palette
          navy: "#001E62",
          blue: "#002395",
          red: "#E2001A",
          "blue-mid": "#1A3FA6",
          "blue-light": "#4D79FF",
          sky: "#009BDE",
        },
        page: v("bg"),
        surface: v("surface"),
        "surface-2": v("surface-2"),
        raised: v("raised"),
        line: v("line"),
        ink: v("text"),
        muted: v("muted"),
        hero: v("hero"),
        "hero-muted": v("hero-muted"),
        primary: v("primary"),
        "primary-hover": v("primary-hover"),
        accent: v("accent"),
        tint: v("tint"),
        ok: { DEFAULT: v("ok"), bg: v("ok-bg"), fg: v("ok-fg") },
        sched: { DEFAULT: v("sched"), bg: v("sched-bg"), fg: v("sched-fg") },
        plan: { DEFAULT: v("plan"), bg: v("plan-bg"), fg: v("plan-fg") },
        bad: { DEFAULT: v("bad"), bg: v("bad-bg"), fg: v("bad-fg") },
        warn: { bg: v("warn-bg"), fg: v("warn-fg") },
        tier: {
          silver: v("tier-silver"),
          gold: v("tier-gold"),
          platinum: v("tier-platinum"),
          ultimate: v("tier-ultimate"),
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
