"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { VersionedTransaction } from "@solana/web3.js";
import { X, Wallet, ExternalLink } from "lucide-react";

interface InjectedSolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toBase58(): string };
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toBase58(): string } }>;
  disconnect: () => Promise<void>;
  signAndSendTransaction: (
    tx: VersionedTransaction
  ) => Promise<{ signature: string } | string>;
}

interface WalletOption {
  id: "phantom" | "solflare" | "backpack";
  name: string;
  installUrl: string;
  getProvider: () => InjectedSolanaProvider | null;
}

const WALLET_OPTIONS: WalletOption[] = [
  {
    id: "phantom",
    name: "Phantom",
    installUrl: "https://phantom.app",
    getProvider: () => {
      if (typeof window === "undefined") return null;
      const w = window as unknown as {
        phantom?: { solana?: InjectedSolanaProvider };
        solana?: InjectedSolanaProvider;
      };
      if (w.phantom?.solana?.isPhantom) return w.phantom.solana;
      if (w.solana?.isPhantom) return w.solana;
      return null;
    },
  },
  {
    id: "solflare",
    name: "Solflare",
    installUrl: "https://solflare.com",
    getProvider: () => {
      if (typeof window === "undefined") return null;
      const w = window as unknown as { solflare?: InjectedSolanaProvider };
      return w.solflare?.isSolflare ? w.solflare : null;
    },
  },
  {
    id: "backpack",
    name: "Backpack",
    installUrl: "https://backpack.app",
    getProvider: () => {
      if (typeof window === "undefined") return null;
      const w = window as unknown as {
        backpack?: { solana?: InjectedSolanaProvider };
      };
      return w.backpack?.solana || null;
    },
  },
];

interface SolanaWalletContextValue {
  address: string | null;
  walletName: string | null;
  connecting: boolean;
  openModal: () => void;
  disconnect: () => Promise<void>;
  signAndSendSwap: (base64Tx: string) => Promise<string>;
}

const SolanaWalletContext = createContext<SolanaWalletContextValue>({
  address: null,
  walletName: null,
  connecting: false,
  openModal: () => {},
  disconnect: async () => {},
  signAndSendSwap: async () => {
    throw new Error("Wallet not connected");
  },
});

export function useSolanaWallet() {
  return useContext(SolanaWalletContext);
}

export function SolanaWalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [walletName, setWalletName] = useState<string | null>(null);
  const [provider, setProvider] = useState<InjectedSolanaProvider | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Silent trusted reconnect if user already connected Phantom previously
    const phantom = WALLET_OPTIONS[0].getProvider();
    if (phantom) {
      phantom
        .connect({ onlyIfTrusted: true })
        .then((res) => {
          const pk = res?.publicKey?.toBase58?.() || phantom.publicKey?.toBase58?.();
          if (pk) {
            setAddress(pk);
            setWalletName("Phantom");
            setProvider(phantom);
          }
        })
        .catch(() => {});
    }
  }, []);

  const connectWith = useCallback(async (opt: WalletOption) => {
    setError(null);
    const p = opt.getProvider();
    if (!p) {
      window.open(opt.installUrl, "_blank", "noopener,noreferrer");
      setError(`${opt.name} extension not detected. Opened install page.`);
      return;
    }
    setConnecting(true);
    try {
      const res = await p.connect();
      const pk = res?.publicKey?.toBase58?.() || p.publicKey?.toBase58?.();
      if (!pk) throw new Error("Could not read Solana public key");
      setAddress(pk);
      setWalletName(opt.name);
      setProvider(p);
      setModalOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Wallet connection rejected");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    try {
      await provider?.disconnect();
    } catch {
      // ignore
    }
    setAddress(null);
    setWalletName(null);
    setProvider(null);
  }, [provider]);

  const signAndSendSwap = useCallback(
    async (base64Tx: string): Promise<string> => {
      if (!provider || !address) {
        setModalOpen(true);
        throw new Error("Connect a Solana wallet to execute this Trade-Guard swap.");
      }
      const binary = atob(base64Tx);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const tx = VersionedTransaction.deserialize(bytes);
      const result = await provider.signAndSendTransaction(tx);
      return typeof result === "string" ? result : result.signature;
    },
    [provider, address]
  );

  return (
    <SolanaWalletContext.Provider
      value={{
        address,
        walletName,
        connecting,
        openModal: () => {
          setError(null);
          setModalOpen(true);
        },
        disconnect,
        signAndSendSwap,
      }}
    >
      {children}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-[#121212] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#FF4D00]" strokeWidth={2.5} />
                <span className="text-sm font-bold tracking-tight text-[#F5F5F0] uppercase">
                  Connect Solana Wallet
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 bg-[#1A1A1A] hover:bg-[#222222] text-[#A0A09A] hover:text-[#F5F5F0] cursor-pointer"
                aria-label="Close wallet selector"
              >
                <X className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </div>

            <p className="text-xs text-[#8A8A85] mb-4 leading-relaxed">
              Sign Trade-Guard approved swaps on Solana Mainnet or audit your own wallet treasury policy.
            </p>

            <div className="space-y-2">
              {WALLET_OPTIONS.map((opt) => {
                const detected = Boolean(opt.getProvider());
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={connecting}
                    onClick={() => connectWith(opt)}
                    className="w-full flex items-center justify-between px-3.5 py-3 bg-[#1A1A1A] hover:bg-[#222222] text-left transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span className="text-sm font-bold text-[#F5F5F0]">{opt.name}</span>
                    <span className="flex items-center gap-1.5 text-[11px] font-mono-tight uppercase tracking-wider text-[#8A8A85]">
                      {detected ? (
                        <span className="text-[#00D084] font-bold">DETECTED</span>
                      ) : (
                        <>
                          <span>INSTALL</span>
                          <ExternalLink className="w-3 h-3" strokeWidth={2.5} />
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="mt-3 p-2.5 bg-[#1F1210] text-xs font-medium text-[#FF4D00]">
                {error}
              </div>
            )}
          </div>
        </div>
      )}
    </SolanaWalletContext.Provider>
  );
}
