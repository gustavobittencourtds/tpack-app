import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSignedInHomePath } from "@/lib/auth/guards";
import { LoginForm } from "@/modules/auth/login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  const homePath = await getSignedInHomePath();
  if (homePath) redirect(homePath);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl">Entrar</h1>
        <p className="text-muted">Acesse o painel da sua escola.</p>
      </div>
      <LoginForm />
      <p className="text-muted">
        Sua escola ainda não tem acesso?{" "}
        <Link href="/cadastro" className="text-primary font-semibold underline">
          Solicitar cadastro
        </Link>
      </p>
    </div>
  );
}
