"use client";

import { Menu, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Início" },
  { href: "/guia", label: "O modelo TPACK" },
  { href: "/#como-funciona", label: "Como funciona" },
] as const;

const HOME_LABELS: Record<string, string> = {
  "/painel": "Ir para o painel",
  "/admin": "Ir para a administração",
  "/aguardando-aprovacao": "Ver a situação do acesso",
};

interface PublicHeaderProps {
  /** A primeira tela de quem já entrou, ou null para visitantes. */
  homePath: Route | null;
}

export function PublicHeader({ homePath }: PublicHeaderProps) {
  const pathname = usePathname();
  // O menu do celular lembra em que página foi aberto, e assim fecha sozinho ao trocar de página.
  const [menuOpenedAt, setMenuOpenedAt] = useState<string | null>(null);
  const isMenuOpen = menuOpenedAt === pathname;
  const setIsMenuOpen = (open: boolean) => setMenuOpenedAt(open ? pathname : null);

  const actions = homePath ? (
    <Link href={homePath} className={buttonVariants({ variant: "onBrand" })}>
      {HOME_LABELS[homePath] ?? "Ir para o painel"}
    </Link>
  ) : (
    <>
      <Link href="/entrar" className={buttonVariants({ variant: "onBrandOutline" })}>
        Entrar
      </Link>
      <Link href="/cadastro" className={buttonVariants({ variant: "onBrand" })}>
        Solicitar acesso
      </Link>
    </>
  );

  const links = LINKS.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      onClick={() => setIsMenuOpen(false)}
      className={cn(
        "flex min-h-11 items-center rounded-full px-3.5 hover:bg-white/10",
        pathname === href && "bg-white/10",
      )}
    >
      {label}
    </Link>
  ));

  return (
    <header className="bg-brand sticky top-0 z-40 border-b border-white/10 text-white">
      <div className="mx-auto flex max-w-310 items-center justify-between gap-4 px-6 py-3">
        <Logo />
        <nav aria-label="Principal" className="hidden items-center gap-1 font-medium md:flex">
          {links}
        </nav>
        <div className="hidden items-center gap-2 md:flex">{actions}</div>
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={isMenuOpen}
          aria-controls="menu-publico"
          onClick={() => setIsMenuOpen(!isMenuOpen)}
          className="flex size-11 items-center justify-center rounded-full hover:bg-white/10 md:hidden"
        >
          {isMenuOpen ? (
            <X aria-hidden="true" className="size-6" />
          ) : (
            <Menu aria-hidden="true" className="size-6" />
          )}
        </button>
      </div>
      {isMenuOpen && (
        <div id="menu-publico" className="border-t border-white/10 px-6 pt-3 pb-6 md:hidden">
          <nav aria-label="Principal" className="flex flex-col gap-1 font-medium">
            {links}
          </nav>
          <div className="mt-4 flex flex-col gap-2">{actions}</div>
        </div>
      )}
    </header>
  );
}
