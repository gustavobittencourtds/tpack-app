import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { ManagerNav } from "@/components/layout/manager-nav";
import { requireManager } from "@/lib/auth/guards";
import { SignOutButton } from "@/modules/auth/sign-out-button";

export default async function ManagerLayout({ children }: { children: ReactNode }) {
  const manager = await requireManager();

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="border-line bg-surface flex flex-col gap-4 border-b p-4 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center justify-between gap-4 md:flex-col md:items-start">
          <Logo />
          <SignOutButton className="md:hidden" />
        </div>
        <p className="text-muted truncate text-sm">{manager.schoolName}</p>
        <ManagerNav />
        <SignOutButton className="mt-auto hidden justify-start px-3 md:flex" />
      </aside>
      <main className="min-w-0 flex-1 px-4 py-8 md:px-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
