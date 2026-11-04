import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { SignOutButton } from "@/modules/auth/sign-out-button";
import { AppNav, type NavItem } from "./app-nav";

interface AppShellProps {
  nav: NavItem[];
  /** Onde a pessoa está: o nome da escola ou a administração. */
  caption: string;
  children: ReactNode;
}

export function AppShell({ nav, caption, children }: AppShellProps) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="bg-brand flex flex-col gap-2 px-4 pt-3 pb-2 text-white md:sticky md:top-0 md:h-dvh md:w-62 md:shrink-0 md:gap-6 md:p-4 md:py-6">
        <div className="order-1 flex items-center justify-between gap-4 md:px-2">
          <Logo />
          <SignOutButton className="hover:bg-white/10 md:hidden" />
        </div>
        {/* No celular, o nome da escola fica logo abaixo da marca, e o menu cabe em uma linha. */}
        <p className="text-brand-muted order-2 -mt-2 truncate text-xs md:order-3 md:mt-0 md:px-3 md:text-sm">
          {caption}
        </p>
        <div className="order-3 md:order-2">
          <AppNav items={nav} />
        </div>
        <SignOutButton className="order-4 mt-auto hidden justify-start rounded-[10px] px-3 hover:bg-white/10 md:flex" />
      </aside>
      <main id="conteudo" className="min-w-0 flex-1 px-4 py-8 md:px-14 md:py-10">
        <div className="mx-auto max-w-270">{children}</div>
      </main>
    </div>
  );
}
