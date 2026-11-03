import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ManagerNav } from "@/components/layout/manager-nav";
import { requireManager } from "@/lib/auth/guards";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export default async function ManagerLayout({ children }: { children: ReactNode }) {
  const manager = await requireManager();

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="bg-brand flex flex-col gap-4 p-4 text-white md:sticky md:top-0 md:h-dvh md:w-62 md:shrink-0 md:gap-6 md:py-6">
        <div className="flex items-center justify-between gap-4 px-2">
          <Logo />
          <SignOutButton className="hover:bg-white/10 md:hidden" />
        </div>
        <ManagerNav />
        <p className="text-brand-muted truncate px-3 text-sm">{manager.schoolName}</p>
        <SignOutButton className="mt-auto hidden justify-start rounded-[10px] px-3 hover:bg-white/10 md:flex" />
      </aside>
      <main id="conteudo" className="min-w-0 flex-1 px-4 py-10 md:px-14">
        <div className="mx-auto max-w-270">{children}</div>
      </main>
    </div>
  );
}
