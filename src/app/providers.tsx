"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { RoleProvider } from "@/components/role-context";
import { AccessoVero } from "@/components/accesso-vero";
import { ScadenzaInattivita } from "@/components/scadenza-inattivita";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <RoleProvider>
        {/* se c'è un login vero, ruolo e "chi sei" li decide l'account */}
        <AccessoVero />
        {/* dopo 4 ore senza usare il CRM si esce da soli (03/10/2026) */}
        <ScadenzaInattivita />
        {children}
      </RoleProvider>
    </QueryClientProvider>
  );
}
