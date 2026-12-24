import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-inter",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-barlow-condensed",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "Krikbuzz Live",
  description:
    "Live cricket scores, ball-by-ball commentary, over predictions, fan chat, and verified match Q&A.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#07080B",
  viewportFit: "cover",
};

const INTRO_BOOT_SCRIPT = `(function(){try{if(navigator.webdriver)return;if(window.location.search.indexOf("tour=1")!==-1||window.location.search.indexOf("welcome=1")!==-1){document.documentElement.dataset.onboardingActive="1";return;}if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;var onboarded=window.localStorage.getItem("krikbuzz_onboarded_v1")==="1";var seen=window.sessionStorage.getItem("krikbuzz_intro_v5_seen")==="1";if(!onboarded||!seen){document.documentElement.dataset.introActive="1";}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${barlowCondensed.variable} ${jetbrainsMono.variable} dark h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-[#07080B] font-sans text-[#F4F5F7]">
        {children}
      </body>
    </html>
  );
}
