"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "@/components/admin/ui";

type Allowance = { used: number; limit: number | null };

export type Account = {
  email: string;
  verified: boolean;
  plan: string;
  websites: Allowance;
  pages: Allowance;
  questions: Allowance;
  crawls: Allowance;
  uploads: Allowance;
  leads: Allowance;
};

type AccountContextValue = {
  /** null until loaded. */
  account: Account | null;
  refreshAccount: () => Promise<void>;
};

const AccountContext = createContext<AccountContextValue | undefined>(
  undefined
);

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);

  const refreshAccount = useCallback(async () => {
    try {
      setAccount(await api.get("/api/account"));
    } catch {
      /* keep what we have; the next refresh may work */
    }
  }, []);

  // Also on returning to this tab, e.g. after confirming the email in another.
  useEffect(() => {
    refreshAccount();
    window.addEventListener("focus", refreshAccount);
    return () => window.removeEventListener("focus", refreshAccount);
  }, [refreshAccount]);

  return (
    <AccountContext.Provider value={{ account, refreshAccount }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used within <AccountProvider>");
  return ctx;
}

export function isUsedUp({ used, limit }: Allowance): boolean {
  return limit !== null && used >= limit;
}
