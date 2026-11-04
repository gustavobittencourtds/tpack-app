"use client";

import {
  ClipboardList,
  LayoutDashboard,
  School,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// Ícones são componentes e não passam do servidor para o cliente, então vão por nome.
const ICONS = {
  dashboard: LayoutDashboard,
  teachers: Users,
  rounds: ClipboardList,
  account: UserRound,
  admin: ShieldCheck,
  school: School,
} as const;

export interface NavItem {
  href: Route;
  label: string;
  icon: keyof typeof ICONS;
  /** Marca o item só no endereço exato, para /admin não ficar ativo em /admin/conta. */
  exact?: boolean;
}

export function AppNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Principal" className="flex flex-wrap gap-1 font-medium md:flex-col">
      {items.map(({ href, label, icon, exact }) => {
        const Icon = ICONS[icon];
        const isActive = pathname === href || (!exact && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-[10px] px-3",
              isActive ? "text-brand bg-white font-semibold" : "hover:bg-white/10",
            )}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
