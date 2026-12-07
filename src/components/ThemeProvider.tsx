"use client";

import { useEffect } from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import type { ComponentProps } from "react";

const THEME_COLORS = {
  light: "#f6faf6",
  dark: "#050a07",
} as const;

function ThemeColorSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (resolvedTheme !== "light" && resolvedTheme !== "dark") return;
    const color = THEME_COLORS[resolvedTheme];

    const existingMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    if (existingMetas.length > 0) {
      // Met à jour content sans jamais retirer les balises <meta> gérées par React/Next.js
      existingMetas.forEach((el) => {
        if (el.getAttribute("content") !== color) {
          el.setAttribute("content", color);
        }
      });
    } else {
      const meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      meta.setAttribute("content", color);
      document.head.appendChild(meta);
    }
  }, [resolvedTheme]);

  return null;
}

export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider {...props}>
      <ThemeColorSync />
      {children}
    </NextThemesProvider>
  );
}
