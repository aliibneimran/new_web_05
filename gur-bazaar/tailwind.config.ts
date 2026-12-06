import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * Khati Bazar — Warm Organic Design System
 * Base: Ivory/Cream backgrounds · Accents: Deep Forest Green / Warm Terracotta / Amber Gold
 */
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    container: {
      center: true,
      padding: {
        DEFAULT: "1rem",
        sm: "1.25rem",
        lg: "2rem",
      },
      screens: { "2xl": "1280px" },
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-bengali)", "Hind Siliguri", "system-ui", "sans-serif"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
        /* ── Warm Organic Brand Palette ── */
        forest: {
          50: "#f2f8f3",
          100: "#e0efe4",
          200: "#c3dfcb",
          300: "#98c6a7",
          400: "#66a67d",
          500: "#448a5d",
          600: "#336f4a",
          700: "#2a593d",
          800: "#244833",
          900: "#1f3c2c",
          950: "#0f2018",
        },
        terracotta: {
          50: "#fbf3ef",
          100: "#f5e0d6",
          200: "#ecc0ac",
          300: "#df9a7c",
          400: "#d27450",
          500: "#c65b35",
          600: "#b44a28",
          700: "#963b22",
          800: "#7a321f",
          900: "#662e1e",
          950: "#38140a",
        },
        gold: {
          50: "#fdf8ec",
          100: "#f9eccb",
          200: "#f2d996",
          300: "#e9bf5e",
          400: "#e0a83a",
          500: "#d18f21",
          600: "#b06f19",
          700: "#8e5317",
          800: "#764319",
          900: "#653a18",
          950: "#3d1e0c",
        },
        cream: {
          50: "#fdfcf8",
          100: "#faf7ef",
          200: "#f4eee0",
          300: "#eae1cb",
          400: "#dccfaf",
          500: "#cdb891",
          600: "#bda276",
          700: "#a98761",
          800: "#8d6f52",
          900: "#755c45",
          950: "#3f2f23",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      boxShadow: {
        soft: "0 2px 16px -4px hsl(35 25% 45% / 0.14)",
        lifted: "0 10px 32px -8px hsl(35 25% 40% / 0.18)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in-up": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in-up": "fade-in-up 0.45s ease-out both",
        marquee: "marquee 28s linear infinite",
      },
    },
  },
  plugins: [animate],
};

export default config;
