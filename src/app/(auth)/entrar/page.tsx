import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/guards";
import { LoginForm } from "@/modules/auth/login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentSession()) redirect("/painel");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl">Entrar</h1>
        <p className="text-muted text-sm">Acesse o painel da sua escola.</p>
      </div>
      <LoginForm />
    </div>
  );
}
