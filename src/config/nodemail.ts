import "dotenv/config";
import { createTransport } from "nodemailer";

const transporter = createTransport({
  host: process.env.SMTP_HOST ?? "smtp-relay.brevo.com",
  port: Number(process.env.SMTP_PORT ?? 587),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Every caller passes an HTML document. It used to be sent as `text`, so
 * recipients saw the raw markup instead of a rendered email.
 */
export const sendEmail = async ({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) => {
  await transporter.sendMail({
    from: process.env.SENDER_EMAIL,
    to,
    subject,
    html,
    // Crude fallback for clients that refuse HTML.
    text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
  });
};

export default sendEmail;
