import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/lib/cart";
import { LocationProvider } from "@/lib/location";
import RegisterSW from "@/components/RegisterSW";
import { Noto_Sans_Kannada } from "next/font/google";
import { LangProvider } from "@/lib/i18n";
import OrdersPausedBanner from "@/components/OrdersPausedBanner";

const brand = Poppins({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-brand",
  display: "swap",
});

const knFont = Noto_Sans_Kannada({
  subsets: ["kannada"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-kn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FlashCart",
  description: "Groceries delivered in minutes",
  applicationName: "FlashCart",
  appleWebApp: { capable: true, title: "FlashCart", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "48x48" },
      { url: "/favicon-32.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/icons/icon-192.png?v=2", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: "/icons/apple-touch-icon.png?v=2",
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={brand.variable + " " + knFont.variable} suppressHydrationWarning>
      <body className="bg-neutral-50 text-neutral-900 antialiased">
        <LangProvider>
        <OrdersPausedBanner />
        <CartProvider>
          <LocationProvider>{children}</LocationProvider>
        </CartProvider>
        </LangProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
