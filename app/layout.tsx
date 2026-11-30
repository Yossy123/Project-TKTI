import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Cobain — Fashion E-Commerce dengan Live Virtual Try-On",
  description:
    "Cobain baju langsung lewat kamera HP-mu secara live sebelum beli. Cepat, praktis, tanpa instal aplikasi.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="min-h-dvh bg-white text-slate-900 antialiased selection:bg-blue-100 selection:text-blue-900">
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
