import { db } from "@/lib/db";
import { promotePlatformAdmin } from "@/modules/access/service";

const [email, name = "Administração"] = process.argv.slice(2);

if (!email?.includes("@")) {
  console.error('Uso: npm run admin:promote -- pessoa@example.com "Nome da pessoa"');
  process.exit(1);
}

const user = await promotePlatformAdmin(email, name);
console.log(
  `${user.email} agora é administrador. Conta nova? Defina a senha em "Esqueci a senha".`,
);
await db.$disconnect();
