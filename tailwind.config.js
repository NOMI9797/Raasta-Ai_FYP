module.exports = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    // Shared logic that names colour classes (lead stages, platform badges)
    "./libs/sales/**/*.js",
    "./libs/platforms/**/*.js",
    "./styles/globals.css",
  ],
  theme: {
    extend: {
      // Sidebar palette (White + Indigo). Values live in app/globals.css as CSS variables per theme.
      colors: {
        sidebar: {
          DEFAULT: "var(--sidebar-bg)",
          border: "var(--sidebar-border)",
          text: "var(--sidebar-text)",
          icon: "var(--sidebar-icon)",
          "active-bg": "var(--sidebar-active-bg)",
          active: "var(--sidebar-active)",
          hover: "var(--sidebar-hover)",
          muted: "var(--sidebar-muted)",
        },
      },
      backgroundImage: {
        gradient:
          "linear-gradient(60deg, #4F46E5, #6366F1, #7C3AED, #4F46E5)",
      },
      animation: {
        opacity: "opacity 0.25s ease-in-out",
        appearFromRight: "appearFromRight 300ms ease-in-out",
        wiggle: "wiggle 1.5s ease-in-out infinite",
        popup: "popup 0.25s ease-in-out",
        shimmer: "shimmer 3s ease-out infinite alternate",
      },
      keyframes: {
        opacity: {
          "0%": { opacity: 0 },
          "100%": { opacity: 1 },
        },
        appearFromRight: {
          "0%": { opacity: 0.3, transform: "translate(15%, 0px);" },
          "100%": { opacity: 1, transform: "translate(0);" },
        },
        wiggle: {
          "0%, 20%, 80%, 100%": {
            transform: "rotate(0deg)",
          },
          "30%, 60%": {
            transform: "rotate(-2deg)",
          },
          "40%, 70%": {
            transform: "rotate(2deg)",
          },
          "45%": {
            transform: "rotate(-4deg)",
          },
          "55%": {
            transform: "rotate(4deg)",
          },
        },
        popup: {
          "0%": { transform: "scale(0.8)", opacity: 0.8 },
          "50%": { transform: "scale(1.1)", opacity: 1 },
          "100%": { transform: "scale(1)", opacity: 1 },
        },
        shimmer: {
          "0%": { backgroundPosition: "0 50%" },
          "50%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      },
    },
  },
  plugins: [require("daisyui")],
  daisyui: {
    // Raasta-AI brand: one indigo, a violet partner, slate neutrals and clear status colours.
    // Light: a very light neutral page (set in DashboardShell), pure white cards, hairline borders, one deep indigo accent.
    // Dark: deep navy page (base-100), cards one step up (base-200). Orange and green stay for statuses and charts only.
    themes: [
      {
        reachly: {
          "primary": "#4338CA",          // deep Raasta indigo (white text: 7.9:1)
          "primary-focus": "#3730A3",
          "primary-content": "#ffffff",
          "secondary": "#7C3AED",        // violet partner for highlights
          "secondary-focus": "#6D28D9",
          "secondary-content": "#ffffff",
          "accent": "#0E7490",           // teal for links and focus accents (5.4:1 on white)
          "accent-focus": "#155E75",
          "accent-content": "#ffffff",
          "neutral": "#111827",
          "neutral-focus": "#030712",
          "neutral-content": "#F8FAFC",
          "base-100": "#FFFFFF",         // cards, bars: pure white
          "base-200": "#F3F4F6",         // quiet fills, tracks, hovers (neutral, not blue-grey)
          "base-300": "#E5E7EB",         // hairline borders and dividers
          "base-content": "#0B1220",     // near-black text for stronger contrast
          "info": "#2563EB",
          "info-content": "#ffffff",
          "success": "#047857",          // emerald 700: 5.5:1 as text on white
          "success-content": "#ffffff",
          "warning": "#B45309",          // amber 700: 5:1 as text on white
          "warning-content": "#ffffff",
          "error": "#DC2626",
          "error-content": "#ffffff",
          "--rounded-box": "0.75rem",
          "--rounded-btn": "0.5rem",
          "--rounded-badge": "0.375rem",
          "--animation-btn": "0.2s",
          "--animation-input": "0.2s",
          "--btn-focus-scale": "0.98",
          "--border-btn": "1px",
          "--tab-border": "1px",
          "--tab-radius": "0.5rem",
        },
      },
      {
        "reachly-dark": {
          "primary": "#6366F1",
          "primary-focus": "#4F46E5",
          "primary-content": "#ffffff",
          "secondary": "#A78BFA",
          "secondary-focus": "#8B5CF6",
          "secondary-content": "#1E1B4B",
          "accent": "#22D3EE",
          "accent-focus": "#06B6D4",
          "accent-content": "#083344",
          "neutral": "#E2E8F0",
          "neutral-focus": "#CBD5E1",
          "neutral-content": "#0F172A",
          "base-100": "#0B1220",         // deep navy page
          "base-200": "#111A2E",         // cards and bars, one step up
          "base-300": "#22304A",         // borders and dividers
          "base-content": "#E8ECF4",
          "info": "#60A5FA",
          "info-content": "#0B1220",
          "success": "#34D399",
          "success-content": "#052E1F",
          "warning": "#FBBF24",
          "warning-content": "#2B1A02",
          "error": "#F87171",
          "error-content": "#2A0707",
          "--rounded-box": "0.75rem",
          "--rounded-btn": "0.5rem",
          "--rounded-badge": "0.375rem",
          "--animation-btn": "0.2s",
          "--animation-input": "0.2s",
          "--btn-focus-scale": "0.98",
          "--border-btn": "1px",
          "--tab-border": "1px",
          "--tab-radius": "0.5rem",
        },
      },
    ],
  },
};
