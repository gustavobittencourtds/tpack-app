"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const items = [{ href: "/painel", label: "Painel", icon: LayoutDashboard }] as const;

export function ManagerNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Principal" className="flex gap-1 md:flex-col">
      {items.map(({ href, label, icon: Icon }) => {
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
              isActive ? "bg-primary-soft text-primary" : "hover:bg-primary-soft",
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
