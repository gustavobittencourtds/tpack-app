import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSignedInHomePath } from "@/lib/auth/guards";
import { RegisterForm } from "@/modules/schools/register-form";

export const metadata: Metadata = { title: "Solicitar acesso" };

export default async function RegisterPage() {
  const homePath = await getSignedInHomePath();
  if (homePath) redirect(homePath);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl">Solicitar acesso</h1>
        <p className="text-muted">
          Cadastre a sua escola. O acesso é liberado depois de uma análise.
        </p>
      </div>
      <RegisterForm />
      <p className="text-muted">
        Já tem acesso?{" "}
        <Link href="/entrar" className="text-primary font-semibold underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
