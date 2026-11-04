import { formatDate } from "@/lib/format";
import { getProfile } from "@/modules/access/service";
import { ChangePasswordForm } from "@/modules/auth/change-password-form";
import { ProfileForm } from "./profile-form";

interface AccountViewProps {
  userId: string;
  isPlatformAdmin: boolean;
  /** Nome da escola de quem é gestor. Sem escola, a seção não mostra o campo. */
  schoolName?: string;
}

export async function AccountView({ userId, isPlatformAdmin, schoolName }: AccountViewProps) {
  const profile = await getProfile(userId);
  const roles = [
    schoolName !== undefined && "Gestor da escola",
    isPlatformAdmin && "Administrador da plataforma",
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-[44px] leading-[1.05]">Minha conta</h1>
        <p className="text-muted">
          {roles.join(" e ")} · conta criada em {formatDate(profile.createdAt)}
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-6">
          <h2 className="text-2xl">Seus dados</h2>
          <ProfileForm name={profile.name} email={profile.email} schoolName={schoolName} />
        </section>
        <section className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-6">
          <h2 className="text-2xl">Alterar senha</h2>
          <ChangePasswordForm />
        </section>
      </div>
    </div>
  );
}
