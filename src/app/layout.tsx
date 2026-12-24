import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { Providers } from "./providers"
import { SessionTimeout } from "@/components/SessionTimeout"

const inter = Inter({ subsets: ["latin"] })

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#071426",
}

export const metadata: Metadata = {
  title: "Alpha Energy | Multi-Station Fuel Management",
  description: "Super modern multi-station fuel management system with M-Pesa integration, real-time analytics, and advanced reporting.",
  keywords: ["fuel station", "energy", "M-Pesa", "Kenya", "petroleum", "management"],
  authors: [{ name: "Jimhawkins Korir" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Alpha Shifts",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "Alpha Energy",
    description: "Multi-Station Fuel Management System",
    type: "website",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="alternate icon" href="/favicon.png" type="image/png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#071426" />
      </head>
      <body className={inter.className}>
        <SessionTimeout />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}