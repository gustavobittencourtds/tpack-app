import { appendFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { env } from "@/lib/env";

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  senderName?: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

const DEFAULT_SENDER_NAME = "TPACK";

function createSmtpProvider(): EmailProvider {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.EMAIL_USER, pass: env.EMAIL_PASS },
    connectionTimeout: 10_000,
    socketTimeout: 20_000,
  });

  return {
    async send({ to, subject, text, html, replyTo, senderName }) {
      await transporter.sendMail({
        from: { name: senderName ?? DEFAULT_SENDER_NAME, address: String(env.EMAIL_USER) },
        to,
        subject,
        text,
        html,
        replyTo,
      });
    },
  };
}

const consoleProvider: EmailProvider = {
  async send({ to, subject, text }) {
    console.info(`[e-mail] Para: ${to}\nAssunto: ${subject}\n\n${text}\n`);
  },
};

// Usado pelos testes, que leem o arquivo para conferir o que seria enviado.
const fileProvider: EmailProvider = {
  async send(message) {
    appendFileSync(String(env.EMAIL_OUTPUT_FILE), `${JSON.stringify(message)}\n`);
  },
};

let smtpProvider: EmailProvider | undefined;

export function getEmailProvider(): EmailProvider {
  switch (env.EMAIL_TRANSPORT) {
    case "smtp":
      smtpProvider ??= createSmtpProvider();
      return smtpProvider;
    case "file":
      return fileProvider;
    case "console":
      return consoleProvider;
  }
}
