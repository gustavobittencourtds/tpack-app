import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/modules/auth/forgot-password-form";

export const metadata: Metadata = { title: "Esqueci a senha" };

export default function ForgotPasswordPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl">Esqueci a senha</h1>
        <p className="text-muted">Informe o seu e-mail para receber um link de redefinição.</p>
      </div>
      <ForgotPasswordForm />
      <Link href="/entrar" className="text-primary font-semibold underline">
        Voltar ao login
      </Link>
    </div>
  );
}
