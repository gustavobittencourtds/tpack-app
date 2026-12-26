import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === "development";

// O Next.js injeta scripts inline sem nonce em páginas estáticas, por isso 'unsafe-inline'. Ainda
// assim, a política impede scripts, estilos, fontes e conexões de outros domínios, e a página não
// pode ser embutida em outro site. O 'unsafe-eval' é só para o recarregamento no desenvolvimento.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDevelopment ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: ["pg"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Estes links são credenciais e não podem vazar pelo cabeçalho Referer.
      { source: "/q/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/redefinir-senha", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/confirmar-email", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      { source: "/convite", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
    ];
  },
};

export default nextConfig;
