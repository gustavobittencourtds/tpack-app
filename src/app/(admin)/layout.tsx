import type { ReactNode } from "react";
import type { NavItem } from "@/components/layout/app-nav";
import { AppShell } from "@/components/layout/app-shell";
import { requirePlatformAdmin } from "@/lib/auth/guards";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requirePlatformAdmin();
  const hasSchool = admin.school?.status === "APPROVED";

  const nav: NavItem[] = [
    { href: "/admin", label: "Administração", icon: "admin", exact: true },
    ...(hasSchool
      ? [
          { href: "/painel", label: "Minha escola", icon: "school" } satisfies NavItem,
          { href: "/conta", label: "Minha conta", icon: "account" } satisfies NavItem,
        ]
      : [{ href: "/admin/conta", label: "Minha conta", icon: "account" } satisfies NavItem]),
  ];

  return (
    <AppShell nav={nav} caption="Administração da plataforma">
      {children}
    </AppShell>
  );
}
