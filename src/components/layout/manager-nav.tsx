"use client";

import { ClipboardList, LayoutDashboard, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/painel", label: "Painel", icon: LayoutDashboard },
  { href: "/professores", label: "Professores", icon: Users },
  { href: "/rodadas", label: "Rodadas", icon: ClipboardList },
  { href: "/conta", label: "Minha conta", icon: UserRound },
] as const;

export function ManagerNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Principal" className="flex flex-wrap gap-1 font-medium md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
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
