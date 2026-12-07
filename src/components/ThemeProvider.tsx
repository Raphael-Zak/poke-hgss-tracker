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

    const existingMetas = Array.from(
      document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    );
    let primaryMeta = existingMetas.find((el) => !el.hasAttribute("media"));
    existingMetas.forEach((el) => {
      if (el !== primaryMeta) el.remove();
    });

    if (!primaryMeta) {
      primaryMeta = document.createElement("meta");
      primaryMeta.setAttribute("name", "theme-color");
      document.head.appendChild(primaryMeta);
    }
    primaryMeta.setAttribute("content", color);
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
