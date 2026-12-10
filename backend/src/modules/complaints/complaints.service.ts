import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from '../mail/mail.service';
import type { AuthUser } from '../../common/auth/auth-user';
import { COMPLAINT_RESPONSE_DAYS, PROVIDER } from '../../common/legal/provider';
import { addBusinessDays, complaintCode, complaintSummary, limaDay } from './complaints.policy';
import type { CreateComplaintDto, RespondComplaintDto } from './dto';

/** Libro de Reclamaciones virtual: registra la hoja, envía copia y permite responderla desde el campus. */
@Injectable()
export class ComplaintsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  /** Datos que la página pública muestra junto al formulario. */
  info() {
    return { provider: PROVIDER, responseDays: COMPLAINT_RESPONSE_DAYS };
  }

  async create(dto: CreateComplaintDto, ip?: string) {
    const today = limaDay();
    const dueDate = addBusinessDays(today, COMPLAINT_RESPONSE_DAYS);
    const c = await this.prisma.$transaction(async (tx) => {
      // El correlativo sale de la secuencia de la tabla: nunca se repite ni se reutiliza.
      const [{ n }] = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval(pg_get_serial_sequence('complaints', 'number')) AS n`;
      const number = Number(n);
      const row = await tx.complaint.create({
        data: {
          number, code: complaintCode(Number(today.slice(0, 4)), number), kind: dto.kind,
          fullName: dto.fullName, documentType: dto.documentType, documentNumber: dto.documentNumber.toUpperCase(),
          address: dto.address, phone: dto.phone, email: dto.email, isMinor: dto.isMinor,
          guardianName: dto.isMinor ? dto.guardianName ?? null : null,
          itemType: dto.itemType, itemDescription: dto.itemDescription, amountCents: dto.amountCents ?? null,
          detail: dto.detail, request: dto.request, dueDate: new Date(`${dueDate}T00:00:00Z`), ip: ip ?? null,
        },
      });
      await this.audit.log({ actorId: null, action: 'complaint.create', entity: 'complaint', entityId: row.id, after: { code: row.code, kind: row.kind }, ip }, tx);
      return row;
    });

    const text = complaintSummary({ ...c, dueDate }, PROVIDER);
    const label = c.kind === 'RECLAMO' ? 'reclamo' : 'queja';
    await this.mail.notify([c.email], `Hoja de reclamación N.° ${c.code} — ${PROVIDER.tradeName}`,
      `Hola ${c.fullName}:\n\nRecibimos tu ${label}. Esta es la copia de tu hoja de reclamación. Te responderemos a este correo a más tardar el ${dueDate}.\n\n${text}\n\nLa formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.`);
    const admins = await this.prisma.user.findMany({ where: { status: 'ACTIVE', deletedAt: null, roles: { some: { role: 'ADMIN' } } }, select: { email: true } });
    await this.mail.notify([...admins.map((a) => a.email), PROVIDER.email], `${c.kind === 'RECLAMO' ? 'Nuevo reclamo' : 'Nueva queja'} N.° ${c.code} (responder hasta el ${dueDate})`,
      `Llegó una hoja al Libro de Reclamaciones. Respóndela desde el Campus Virtual (Administración → Libro de Reclamaciones) antes del ${dueDate}.\n\n${text}`);
    return { code: c.code, dueDate, email: c.email };
  }

  list() {
    return this.prisma.complaint.findMany({
      orderBy: [{ status: 'asc' }, { number: 'desc' }],
      select: {
        id: true, code: true, kind: true, status: true, fullName: true, documentType: true, documentNumber: true, address: true,
        phone: true, email: true, isMinor: true, guardianName: true, itemType: true, itemDescription: true, amountCents: true,
        detail: true, request: true, dueDate: true, response: true, respondedAt: true, createdAt: true,
        respondedBy: { select: { fullName: true } },
      },
    }).then((rows) => rows.map((r) => ({ ...r, dueDate: r.dueDate.toISOString().slice(0, 10) })));
  }

  async respond(user: AuthUser, id: string, dto: RespondComplaintDto, ip?: string) {
    const c = await this.prisma.complaint.findUnique({ where: { id } });
    if (!c) throw new NotFoundException({ code: 'COMPLAINT_NOT_FOUND', message: 'Hoja no encontrada.' });
    if (c.status === 'ANSWERED') throw new BadRequestException({ code: 'ALREADY_ANSWERED', message: 'Esta hoja ya fue respondida.' });
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.complaint.update({ where: { id }, data: { status: 'ANSWERED', response: dto.response, respondedAt: new Date(), respondedById: user.id } });
      await this.audit.log({ actorId: user.id, action: 'complaint.respond', entity: 'complaint', entityId: id, after: { code: c.code }, ip }, tx);
      return u;
    });
    await this.mail.notify([c.email], `Respuesta a tu hoja de reclamación N.° ${c.code} — ${PROVIDER.tradeName}`,
      `Hola ${c.fullName}:\n\nEsta es nuestra respuesta a tu ${c.kind === 'RECLAMO' ? 'reclamo' : 'queja'} N.° ${c.code}:\n\n${dto.response}\n\nSi tienes alguna duda, responde a ${PROVIDER.email}.\n\n${PROVIDER.businessName ?? PROVIDER.tradeName}`);
    return { id: updated.id, status: updated.status, respondedAt: updated.respondedAt };
  }
}
