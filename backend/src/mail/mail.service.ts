import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface MailMessage {
    to: string;
    subject: string;
    /** Plain text; an HTML version is made from it */
    text: string;
}

/**
 * Optional bonus: sends emails (ACC-02 verification, ACC-07 password reset, email notifications).
 *
 * Configure SMTP in backend/.env (for example a Gmail account with an App Password):
 *   SMTP_HOST=smtp.gmail.com  SMTP_PORT=465  SMTP_SECURE=true
 *   SMTP_USER=you@gmail.com   SMTP_PASS=<16-letter app password>
 *   MAIL_FROM="Travel Platform <you@gmail.com>"
 * On hosts that block SMTP ports (e.g. Railway's free plan) set BREVO_API_KEY instead: emails are then
 * sent over HTTPS through Brevo's API (free plan, sender = a verified Brevo sender such as MAIL_FROM).
 * Without SMTP_HOST or BREVO_API_KEY nothing is sent: each email is printed in the server log instead,
 * so links can still be copied from the terminal while developing.
 * Sending never throws: a failed email is logged and the action that caused it continues.
 */
@Injectable()
export class MailService {
    private readonly logger = new Logger('Mail');
    private readonly transporter: Transporter | null;
    private readonly from: string;
    private readonly brevoKey: string | undefined;

    constructor(private readonly config: ConfigService) {
        const host = this.config.get<string>('SMTP_HOST');
        const port = Number(this.config.get('SMTP_PORT') ?? 587);
        this.from = this.config.get<string>('MAIL_FROM') || this.config.get<string>('SMTP_USER') || 'Travel Platform <no-reply@travel.local>';
        this.brevoKey = this.config.get<string>('BREVO_API_KEY') || undefined;
        this.transporter = host && !this.brevoKey
            ? createTransport({
                host,
                port,
                // never keep a request waiting long if the SMTP server cannot be reached
                connectionTimeout: 10_000,
                greetingTimeout: 10_000,
                socketTimeout: 15_000,
                secure: String(this.config.get('SMTP_SECURE') ?? port === 465) === 'true',
                auth: this.config.get('SMTP_USER')
                    ? { user: this.config.get<string>('SMTP_USER'), pass: this.config.get<string>('SMTP_PASS') }
                    : undefined,
            })
            : null;
        if (this.brevoKey) {
            this.logger.log('Emails are sent through the Brevo HTTPS API');
        } else if (!this.transporter) {
            this.logger.log('SMTP is not configured: emails are printed here instead of being sent');
        }
    }

    get isConfigured() {
        return !!this.transporter || !!this.brevoKey;
    }

    /** The public address of this backend, used in email links (e.g. http://localhost:3000) */
    get baseUrl(): string {
        const url = this.config.get<string>('APP_URL') || `http://localhost:${this.config.get('PORT') ?? 3000}`;
        return url.replace(/\/$/, '');
    }

    /** The public address of the Next.js frontend, used for links people open in a browser */
    get frontendUrl(): string {
        return (this.config.get<string>('FRONTEND_URL') || 'http://localhost:3001').replace(/\/$/, '');
    }

    async send(message: MailMessage): Promise<boolean> {
        if (this.brevoKey) return this.sendWithBrevo(message);
        if (!this.transporter) {
            this.logger.log(`[not sent] To: ${message.to} | Subject: ${message.subject}\n${message.text}`);
            return false;
        }
        try {
            await this.transporter.sendMail({
                from: this.from,
                to: message.to,
                subject: message.subject,
                text: message.text,
                html: toHtml(message.text),
            });
            return true;
        } catch (err) {
            this.logger.error(`Could not email ${message.to}: ${(err as Error).message}`);
            return false;
        }
    }

    private async sendWithBrevo(message: MailMessage): Promise<boolean> {
        try {
            const res = await fetch('https://api.brevo.com/v3/smtp/email', {
                method: 'POST',
                headers: { 'api-key': this.brevoKey!, 'content-type': 'application/json', accept: 'application/json' },
                body: JSON.stringify({
                    sender: parseAddress(this.from),
                    to: [{ email: message.to }],
                    subject: message.subject,
                    textContent: message.text,
                    htmlContent: toHtml(message.text),
                }),
                signal: AbortSignal.timeout(15_000),
            });
            if (!res.ok) {
                this.logger.error(`Could not email ${message.to}: Brevo ${res.status} ${(await res.text()).slice(0, 200)}`);
                return false;
            }
            return true;
        } catch (err) {
            this.logger.error(`Could not email ${message.to}: ${(err as Error).message}`);
            return false;
        }
    }
}

/** "Name <a@b.c>" or "a@b.c" -> { name, email } */
function parseAddress(value: string): { name?: string; email: string } {
    const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
    return m ? { name: m[1].trim() || undefined, email: m[2].trim() } : { email: value.trim() };
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Paragraphs from blank lines, clickable links */
function toHtml(text: string): string {
    const body = escape(text)
        .split(/\n{2,}/)
        .map((p) => `<p>${p.replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`)
        .join('');
    return `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#222">${body}</div>`;
}
