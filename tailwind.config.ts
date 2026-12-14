import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#111315", panel: "#191c1f", inset: "#131618", line: "#303438",
        ink: "#eef1f2", "ink-muted": "#a7afb6", forest: "#68d9c1",
        "forest-hover": "#8ee4d0", steel: "#91bdf1", signal: "#f5c070",
        slate: { 100:"#f1f3f5", 200:"#e1e5e8", 300:"#c9cfd4", 400:"#aab2b9",
          500:"#939ea7", 600:"#89939c", 700:"#43494e", 800:"#33383d", 900:"#202428", 950:"#101214" },
        emerald: { 200:"#aeebde", 300:"#8ee4d0", 400:"#68d9c1", 500:"#5bcdb3", 600:"#7adbc5" },
        sky: { 300:"#abcdf4", 400:"#91bdf1", 500:"#689edc" }
      },
      borderRadius: { lg:"6px", xl:"9px" }
    }
  },
  plugins: []
} satisfies Config;
