"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { RoleProvider } from "@/components/role-context";
import { AccessoVero } from "@/components/accesso-vero";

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
        {children}
      </RoleProvider>
    </QueryClientProvider>
  );
}
