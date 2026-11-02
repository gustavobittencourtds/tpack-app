import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";
import { ChangePasswordForm } from "@/modules/auth/change-password-form";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  await requireManager();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-[44px] leading-[1.05]">Minha conta</h1>
      <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-6">
        <h2 className="text-2xl">Alterar senha</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
