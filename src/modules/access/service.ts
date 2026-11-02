import { db } from "@/lib/db";

export interface UserAccess {
  isPlatformAdmin: boolean;
  school: { id: string; name: string; status: "PENDING" | "APPROVED" | "REJECTED" } | null;
}

export async function getUserAccess(userId: string): Promise<UserAccess> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: {
      isPlatformAdmin: true,
      membership: { select: { school: { select: { id: true, name: true, status: true } } } },
    },
  });

  return {
    isPlatformAdmin: user?.isPlatformAdmin ?? false,
    school: user?.membership?.school ?? null,
  };
}
