import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { StarfieldBackground } from "@/components/StarfieldBackground";
import { GpuModeDetector } from "@/components/GpuModeDetector";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL('https://cartes.raphael-zakrzewski.fr'),
  title: 'PokéHGSS Tracker — Collection & Cotes FR (Prime & Légende)',
  description:
    'Référencement, suivi de cote financière FR et gestion de ma collection personnelle des 32 cartes Pokémon Prime et 20 cartes Légende.',
  verification: {
    google: 'xFLcMklCqJ-x7Er60z7sa0Eddbiy39NviHj7xNr3T1g',
  },
  openGraph: {
    title: 'PokéHGSS Tracker — Collection & Cotes FR (Prime & Légende)',
    description:
      'Suivi en temps réel de la cote française et de ma collection des 32 cartes Prime et 20 moitiés Légende du bloc HGSS.',
    url: 'https://cartes.raphael-zakrzewski.fr',
    siteName: 'PokéHGSS Tracker',
    locale: 'fr_FR',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PokéHGSS Tracker — Collection & Cotes FR (Prime & Légende)',
    description:
      'Suivi en temps réel de la cote française et de ma collection des 32 cartes Prime et 20 moitiés Légende du bloc HGSS.',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'PokéHGSS',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6faf6' },
    { media: '(prefers-color-scheme: dark)', color: '#050a07' },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-transparent">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <GpuModeDetector />
          <StarfieldBackground />
          <div className="relative z-10 flex-1 flex flex-col bg-transparent">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
