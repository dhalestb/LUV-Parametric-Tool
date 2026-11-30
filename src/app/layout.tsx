import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import Providers from "@/components/Providers";
import BoardMode from "@/components/BoardMode";
import "./globals.css";

export const metadata: Metadata = {
  title: "VUL Letter Grid",
  description: "Interactive grid of randomly placed and rotated V, U, and L letters",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Providers><BoardMode>{children}</BoardMode></Providers>
      </body>
    </html>
  );
}
