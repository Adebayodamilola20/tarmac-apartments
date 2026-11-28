import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { Providers } from "@/lib/session";
import { ToastHost } from "@/components/ui";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: "Tarmac Apartments",
  description: "Guest and property management for Tarmac Luxury Apartments",
  icons: { icon: "/crest.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <Providers>
          <ToastHost>{children}</ToastHost>
        </Providers>
      </body>
    </html>
  );
}
