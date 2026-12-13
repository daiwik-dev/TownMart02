import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CartProvider } from "@/lib/cart";
import { LocationProvider } from "@/lib/location";
import RegisterSW from "@/components/RegisterSW";

export const metadata: Metadata = {
  title: "FlashCart",
  description: "Groceries delivered in minutes",
  applicationName: "FlashCart",
  appleWebApp: { capable: true, title: "FlashCart", statusBarStyle: "default" },
  icons: {
  icon: "/icon.png",
  apple: "/icon.png",
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-neutral-50 text-neutral-900 antialiased">
        <CartProvider>
          <LocationProvider>{children}</LocationProvider>
        </CartProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
