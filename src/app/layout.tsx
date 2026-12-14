import type { Metadata } from "next";
import "./globals.css";
import { SolanaWalletProvider } from "@/components/SolanaWalletProvider";

export const metadata: Metadata = {
  title: "valis — Autonomous Solana Research & Execution Agent",
  description:
    "Grounded Solana AI agent powered by CoinGecko API. Every number cited to live onchain data: token due diligence, move attribution, Jupiter Trade-Guard firewall, autonomous pool scout, and MCP server.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0A0A0A] text-[#F5F5F0]">
        <SolanaWalletProvider>{children}</SolanaWalletProvider>
      </body>
    </html>
  );
}
