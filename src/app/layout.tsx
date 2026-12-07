import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "@/lib/cart";
import { LocationProvider } from "@/lib/location";

export const metadata: Metadata = {
  title: "TownMart",
  description: "Groceries delivered in minutes",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-neutral-50 text-neutral-900 antialiased">
        <CartProvider>
          <LocationProvider>{children}</LocationProvider>
        </CartProvider>
      </body>
    </html>
  );
}
