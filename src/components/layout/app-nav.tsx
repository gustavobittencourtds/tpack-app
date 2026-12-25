"use client";

import {
  BookOpen,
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
  guide: BookOpen,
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
    // No celular, uma linha que rola para o lado. No computador, a coluna da barra lateral.
    <nav
      aria-label="Principal"
      className="-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 pb-1 font-medium md:mx-0 md:flex-col md:overflow-visible md:px-0 md:pb-0"
    >
      {items.map(({ href, label, icon, exact }) => {
        const Icon = ICONS[icon];
        const isActive = pathname === href || (!exact && pathname.startsWith(`${href}/`));
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-[10px] px-3 whitespace-nowrap md:gap-2.5",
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
