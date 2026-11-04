import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { AccountView } from "@/modules/account/account-view";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

export default async function AdminAccountPage() {
  const admin = await requirePlatformAdmin();
  // Com escola, a conta fica num só lugar: na área da escola, onde também se edita o nome dela.
  if (admin.school?.status === "APPROVED") redirect("/conta");

  return <AccountView userId={admin.userId} isPlatformAdmin />;
}
