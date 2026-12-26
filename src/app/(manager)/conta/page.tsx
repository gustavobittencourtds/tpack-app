import type { Metadata } from "next";
import { requireManager } from "@/lib/auth/guards";
import { AccountView } from "@/modules/account/account-view";

export const metadata: Metadata = { title: "Minha conta" };

export default async function AccountPage() {
  const manager = await requireManager();

  return (
    <AccountView
      userId={manager.userId}
      isPlatformAdmin={manager.isPlatformAdmin}
      school={{ id: manager.schoolId, name: manager.schoolName }}
    />
  );
}
