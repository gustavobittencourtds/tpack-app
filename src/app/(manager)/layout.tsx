import type { ReactNode } from "react";
import type { NavItem } from "@/components/layout/app-nav";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/auth/guards";

const NAV: NavItem[] = [
  { href: "/painel", label: "Painel", icon: "dashboard" },
  { href: "/professores", label: "Professores", icon: "teachers" },
  { href: "/rodadas", label: "Rodadas", icon: "rounds" },
  { href: "/conta", label: "Minha conta", icon: "account" },
  { href: "/guia", label: "Guia", icon: "guide" },
];

export default async function ManagerLayout({ children }: { children: ReactNode }) {
  const manager = await requireManager();
  const nav = manager.isPlatformAdmin
    ? [...NAV, { href: "/admin", label: "Administração", icon: "admin" } satisfies NavItem]
    : NAV;

  return (
    <AppShell nav={nav} caption={manager.schoolName}>
      {children}
    </AppShell>
  );
}
