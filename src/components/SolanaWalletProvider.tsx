"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { PrivyProvider, useConnectWallet, usePrivy } from "@privy-io/react-auth";
import {
  toSolanaWalletConnectors,
  useSignAndSendTransaction,
  useWallets,
} from "@privy-io/react-auth/solana";
import { PublicKey, VersionedTransaction } from "@solana/web3.js";

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let output = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    output += BASE58_ALPHABET[0];
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    output += BASE58_ALPHABET[digits[i]];
  }
  return output;
}

function decodeBase64ToBytes(base64Tx: string): Uint8Array {
  const binary = atob(base64Tx);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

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

function PrivySolanaBridge({ children }: { children: React.ReactNode }) {
  const { authenticated, logout } = usePrivy();
  const { connectWallet } = useConnectWallet();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();

  const activeWallet = wallets[0] ?? null;
  const address = activeWallet?.address ?? null;
  const walletName = activeWallet?.standardWallet?.name ?? "Solana Wallet";

  const openModal = useCallback(() => {
    connectWallet({
      walletChainType: "solana-only",
      walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack"],
    });
  }, [connectWallet]);

  const disconnect = useCallback(async () => {
    try {
      if (
        activeWallet &&
        "disconnect" in activeWallet &&
        typeof activeWallet.disconnect === "function"
      ) {
        await activeWallet.disconnect();
      }
    } catch {
      // ignore
    }
    if (authenticated) {
      try {
        await logout();
      } catch {
        // ignore
      }
    }
  }, [activeWallet, authenticated, logout]);

  const signAndSendSwap = useCallback(
    async (base64Tx: string): Promise<string> => {
      if (!activeWallet) {
        openModal();
        throw new Error("Connect a Solana wallet first.");
      }
      const rawTxBytes = decodeBase64ToBytes(base64Tx);
      const res = await signAndSendTransaction({
        transaction: rawTxBytes,
        wallet: activeWallet,
        chain: "solana:mainnet",
      });
      return encodeBase58(res.signature);
    },
    [activeWallet, openModal, signAndSendTransaction]
  );

  const value = useMemo<SolanaWalletContextValue>(
    () => ({
      address,
      walletName: address ? walletName : null,
      connecting: false,
      openModal,
      disconnect,
      signAndSendSwap,
    }),
    [address, walletName, openModal, disconnect, signAndSendSwap]
  );

  return (
    <SolanaWalletContext.Provider value={value}>{children}</SolanaWalletContext.Provider>
  );
}

interface InjectedSolanaProvider {
  publicKey?: PublicKey;
  connect: () => Promise<{ publicKey: PublicKey }>;
  disconnect: () => Promise<void>;
  signAndSendTransaction: (tx: VersionedTransaction) => Promise<{ signature: string } | string>;
}

function FallbackSolanaBridge({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const getInjected = (): InjectedSolanaProvider | null => {
    if (typeof window === "undefined") return null;
    const w = window as unknown as {
      phantom?: { solana?: InjectedSolanaProvider };
      solana?: InjectedSolanaProvider;
    };
    return w.phantom?.solana || w.solana || null;
  };

  const openModal = useCallback(async () => {
    const provider = getInjected();
    if (!provider) {
      setNotice("Install Phantom, Solflare, or Backpack to connect on Solana.");
      setTimeout(() => setNotice(null), 4500);
      return;
    }
    try {
      const res = await provider.connect();
      setAddress(res.publicKey.toBase58());
      setNotice(null);
    } catch {
      // user rejected
    }
  }, []);

  const disconnect = useCallback(async () => {
    const provider = getInjected();
    if (provider) {
      try {
        await provider.disconnect();
      } catch {
        // ignore
      }
    }
    setAddress(null);
  }, []);

  const signAndSendSwap = useCallback(async (base64Tx: string): Promise<string> => {
    const provider = getInjected();
    if (!provider) {
      throw new Error("No Solana wallet detected.");
    }
    const tx = VersionedTransaction.deserialize(decodeBase64ToBytes(base64Tx));
    const res = await provider.signAndSendTransaction(tx);
    return typeof res === "string" ? res : res.signature;
  }, []);

  const value = useMemo<SolanaWalletContextValue>(
    () => ({
      address,
      walletName: address ? "Solana Wallet" : null,
      connecting: false,
      openModal,
      disconnect,
      signAndSendSwap,
    }),
    [address, openModal, disconnect, signAndSendSwap]
  );

  return (
    <SolanaWalletContext.Provider value={value}>
      {children}
      {notice && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-[#121212] px-3.5 py-2.5 text-xs font-bold text-[#FF4D00]">
          {notice}
        </div>
      )}
    </SolanaWalletContext.Provider>
  );
}

export function SolanaWalletProvider({ children }: { children: React.ReactNode }) {
  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID?.trim();
  const solanaConnectors = useMemo(
    () => toSolanaWalletConnectors({ shouldAutoConnect: true }),
    []
  );

  if (!privyAppId) {
    return <FallbackSolanaBridge>{children}</FallbackSolanaBridge>;
  }

  return (
    <PrivyProvider
      appId={privyAppId}
      config={{
        loginMethods: ["wallet"],
        appearance: {
          theme: "#121212",
          accentColor: "#FF4D00",
          logo: "/valis-mark.svg",
          walletChainType: "solana-only",
          walletList: ["detected_solana_wallets", "phantom", "solflare", "backpack"],
          showWalletLoginFirst: true,
        },
        externalWallets: {
          solana: {
            connectors: solanaConnectors,
            chain: "solana:mainnet",
          },
        },
        embeddedWallets: {
          solana: {
            createOnLogin: "users-without-wallets",
          },
        },
      }}
    >
      <PrivySolanaBridge>{children}</PrivySolanaBridge>
    </PrivyProvider>
  );
}
