import type { Metadata } from "next"
import { Inter, Outfit } from "next/font/google"
import "./globals.css"
import { Providers } from "./providers"
import { SessionTimeout } from "@/components/SessionTimeout"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const outfit = Outfit({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-outfit",
})

export const metadata: Metadata = {
  title: "Alpha Energy | Super Station Management Suite",
  description: "Super modern multi-station fuel management system with M-Pesa integration, real-time analytics, and advanced reporting.",
  keywords: ["fuel station", "energy", "M-Pesa", "Kenya", "petroleum", "management"],
  authors: [{ name: "Jimhawkins Korir" }],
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
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${outfit.variable}`}>
      <head>
        <link rel="icon" href="/favicon.png" type="image/png" />
        <meta name="theme-color" content="#071b45" />
      </head>
      <body className={`${outfit.className} antialiased text-slate-900`}>
        <SessionTimeout />
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}