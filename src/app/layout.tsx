import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

/** Headings on the public site. Served from our own site (Barlow Condensed, SIL Open Font License). */
const display = localFont({
  src: [
    { path: "./fonts/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-condensed-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-barlow",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "GL Fencing", template: "%s · GL Fencing" },
  description: "Governor Livingston High School fencing — team hub: schedule, news, results and guides.",
  applicationName: "GL Fencing",
  robots: { index: false, follow: false },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1d3a6e",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
