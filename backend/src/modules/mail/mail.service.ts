import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailClient } from '@azure/communication-email';
import { maskEmail, renderEmailHtml } from './mail.template';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/**
 * Envío de correos con Azure Communication Services (remitente MAIL_FROM, p. ej.
 * notificaciones@emcacademy.pe). Sin ACS_CONNECTION_STRING o MAIL_FROM (desarrollo local)
 * los correos solo se escriben en la consola.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger('Mail');
  private readonly client: EmailClient | null;
  private readonly from: string | undefined;
  private readonly frontendUrl: string;
  private readonly isProd: boolean;

  constructor(config: ConfigService) {
    this.isProd = config.get('NODE_ENV') === 'production';
    this.frontendUrl = (config.get<string>('FRONTEND_URL') ?? 'http://localhost:8080').replace(/\/$/, '');
    const conn = config.get<string>('ACS_CONNECTION_STRING');
    this.from = config.get<string>('MAIL_FROM');
    this.client = conn && this.from ? new EmailClient(conn) : null;
    this.logger.log(this.client ? `Correos reales desde ${this.from}` : 'Correos simulados (consola)');
  }

  /** Enlace absoluto al sitio (p. ej. link('/campus/login') → https://www.emcacademy.pe/campus/login). */
  link(path: string): string {
    return `${this.frontendUrl}${path.startsWith('/') ? path : `/${path}`}`;
  }

  /** true si los correos salen de verdad (lo usa la API para no mostrar avisos de desarrollo). */
  get delivers(): boolean {
    return this.client !== null;
  }

  async send(msg: MailMessage): Promise<void> {
    if (!this.client || !this.from) {
      if (this.isProd) {
        // Producción sin correo configurado: el texto lleva enlaces con tokens; nunca a los registros.
        this.logger.error(`Correo NO enviado (falta ACS_CONNECTION_STRING o MAIL_FROM): "${msg.subject}" a ${maskEmail(msg.to)}`);
        return;
      }
      this.logger.log(`\n──── CORREO (simulado) ────\nPara: ${msg.to}\nAsunto: ${msg.subject}\n\n${msg.text}\n───────────────────────────`);
      return;
    }
    // Se inicia el envío sin esperar la entrega completa (puede tardar segundos): la respuesta
    // al usuario no se retrasa. Un fallo se registra y NO interrumpe la operación que lo originó
    // (p. ej. el registro): el usuario puede pedir que se reenvíe el enlace.
    try {
      const poller = await this.client.beginSend({
        senderAddress: this.from,
        recipients: { to: [{ address: msg.to }] },
        content: { subject: msg.subject, plainText: msg.text, html: renderEmailHtml(msg.subject, msg.text) },
      });
      this.logger.log(`Correo "${msg.subject}" a ${maskEmail(msg.to)}: ${poller.getOperationState().status ?? 'enviado'}`);
    } catch (err) {
      this.logger.error(`No se pudo enviar "${msg.subject}" a ${maskEmail(msg.to)}: ${String(err)}`);
    }
  }

  /**
   * Avisa a varias personas (sin repetir y omitiendo cuentas sin correo).
   * Un fallo de correo nunca debe deshacer la operación que lo originó.
   */
  async notify(to: (string | null | undefined)[], subject: string, text: string): Promise<void> {
    const unique = [...new Set(to.filter((e): e is string => !!e))];
    for (const email of unique) {
      try {
        await this.send({ to: email, subject, text });
      } catch (err) {
        this.logger.error(`No se pudo enviar "${subject}" a ${maskEmail(email)}: ${String(err)}`);
      }
    }
  }
}
