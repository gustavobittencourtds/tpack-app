import { formatDate } from "@/lib/format";
import { InviteActions, InviteManagerForm, RemoveManagerButton } from "./manager-forms";
import { listManagers, MAX_MANAGERS } from "./service";

interface ManagersSectionProps {
  schoolId: string;
  currentUserId: string;
}

export async function ManagersSection({ schoolId, currentUserId }: ManagersSectionProps) {
  const { managers, invites } = await listManagers(schoolId);

  return (
    <section
      aria-labelledby="gestao-titulo"
      className="border-line bg-surface flex flex-col gap-5 rounded-[18px] border p-6"
    >
      <div>
        <h2 id="gestao-titulo" className="text-2xl">
          Gestão da escola
        </h2>
        <p className="text-muted mt-2 max-w-3xl leading-relaxed">
          Todas as pessoas daqui têm o mesmo acesso: cadastram professores, enviam rodadas, veem as
          respostas individuais e podem convidar ou remover outras pessoas.
        </p>
      </div>

      <ul>
        {managers.map((manager) => (
          <li
            key={manager.userId}
            className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t py-4"
          >
            <div className="min-w-0 flex-[1_1_260px]">
              <p className="font-semibold wrap-break-word">
                {manager.name}
                {manager.userId === currentUserId && (
                  <span className="text-muted font-normal"> (você)</span>
                )}
              </p>
              <p className="text-muted mt-0.5 wrap-break-word">{manager.email}</p>
              <p className="text-muted mt-0.5 text-sm">
                Na gestão desde {formatDate(manager.createdAt)}
              </p>
            </div>
            {manager.userId !== currentUserId && (
              <RemoveManagerButton userId={manager.userId} name={manager.name} />
            )}
          </li>
        ))}
        {invites.map((invite) => (
          <li
            key={invite.id}
            className="border-line flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t py-4"
          >
            <div className="min-w-0 flex-[1_1_260px]">
              <p className="font-semibold wrap-break-word">{invite.email}</p>
              <p className="text-muted mt-0.5 text-sm">
                {invite.isExpired
                  ? "Convite vencido. Reenvie para gerar outro link."
                  : `Convite pendente, vale até ${formatDate(invite.expiresAt)}`}
              </p>
            </div>
            <InviteActions inviteId={invite.id} email={invite.email} />
          </li>
        ))}
      </ul>

      {managers.length + invites.length < MAX_MANAGERS ? (
        <InviteManagerForm />
      ) : (
        <p className="text-muted border-line border-t pt-5">
          A gestão pode ter até {MAX_MANAGERS} pessoas, contando os convites. Para convidar outra,
          cancele um convite ou remova alguém.
        </p>
      )}
    </section>
  );
}
