import type { Metadata } from "next";
import { config } from "@/lib/config";
import { pageMetadata } from "@/lib/page-metadata";
import "../globals.css";
import "../print.css";
import Navbar from "@/components/Navbar";
import ConfigWarning from "@/components/ConfigWarning";
import Footer from "@/components/Footer";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import KeyboardShortcutsProvider from "@/components/KeyboardShortcutsProvider";
import NetworkTitleSync from "@/components/NetworkTitleSync";

export const metadata: Metadata = {
  metadataBase: new URL(config.siteUrl),
  ...pageMetadata({
    title: "Prism — Soroban Block Explorer",
    description: "Open-source block explorer with full Soroban smart contract support for the Stellar network.",
  }),
};

/**
 * The navbar badge and config banner are derived from environment variables,
 * which Next inlines into any page it prerenders at build time. Prism ships as
 * a Docker image built once and pointed at a network at run time, so /docs and
 * /xdr would otherwise keep claiming whatever network the image was built
 * with while every dynamic page reported the real one — the badge is only
 * worth having if it can't lie.
 */
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ServiceWorkerRegister />
        <ConfigWarning />
        <Navbar />
        <KeyboardShortcutsProvider />
        <NetworkTitleSync />
        <main className="min-h-screen max-w-7xl mx-auto px-4 py-8">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
