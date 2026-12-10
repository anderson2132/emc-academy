import { BadRequestException, Injectable, Logger, NotFoundException, type OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../../common/auth/auth-user';
import type { Prisma } from '../../generated/prisma/client';
import {
  COURSE_ICONS, COURSE_IMAGE_RULES, readImageInfo, slugifyCourse, validateCourseImage, validatePricing, type PaymentPlan,
} from '../../common/content/course-content.policy';
import { optimizeCourseImage } from '../../common/content/course-image.optimize';
import { nextStarts } from '../../common/content/next-starts';
import type { CreateCourseDto, UpdateCourseContentDto } from './dto';

/** Lo que el portal necesita de cada curso (sin datos internos). */
const PUBLIC_SELECT = {
  slug: true, name: true, line: true, level: true, tool: true, area: true, icon: true, tag: true,
  summary: true, description: true, objective: true, audience: true, requirements: true,
  totalHours: true, durationLabel: true, sessions: true, sessionHours: true, perWeek: true,
  priceCents: true, regularPriceCents: true, discountLabel: true, paymentPlans: true, currency: true, sortOrder: true,
  modules: { select: { position: true, title: true }, orderBy: { position: 'asc' } },
  image: { select: { alt: true, updatedAt: true, mime: true } },
  // Próximos grupos (fecha de inicio y horario): el portal los muestra como "Próximo inicio".
  groups: {
    where: { deletedAt: null, status: { in: ['PLANNED', 'ENROLLING'] } },
    orderBy: { startDate: 'asc' },
    take: 6,
    select: { startDate: true, schedule: true },
  },
} as const satisfies Prisma.CourseSelect;

type PublicRow = Prisma.CourseGetPayload<{ select: typeof PUBLIC_SELECT }>;


const trimOrNull = (v: string | null | undefined) => (v === undefined ? undefined : v === null ? null : v.trim() || null);

/**
 * Ficha pública de los cursos: la editan ADMIN y CONTENT_EDITOR desde el campus y la lee el portal.
 * La imagen se guarda en la BD (pocas y livianas) y se sirve con caché por versión.
 */
@Injectable()
export class CourseContentService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CourseContentService.name);
  /** Catálogo público en memoria: lo piden todas las páginas del portal. Se limpia al editar. */
  private publicCache: { at: number; data: Promise<ReturnType<CourseContentService['toPublic']>[]> } | null = null;
  private static readonly PUBLIC_TTL_MS = 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── Público (portal) ─────────────

  publicList() {
    const now = Date.now();
    if (!this.publicCache || now - this.publicCache.at > CourseContentService.PUBLIC_TTL_MS) {
      const data = this.prisma.course
        .findMany({ where: { status: 'PUBLISHED', deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: PUBLIC_SELECT })
        .then((rows) => rows.map((r) => this.toPublic(r)));
      this.publicCache = { at: now, data };
      data.catch(() => { this.publicCache = null; });
    }
    return this.publicCache.data;
  }

  /** Tras crear/editar un curso o su imagen: el portal ve el cambio de inmediato. */
  invalidatePublic() {
    this.publicCache = null;
  }

  async publicDetail(slug: string) {
    const row = await this.prisma.course.findFirst({ where: { slug, status: 'PUBLISHED', deletedAt: null }, select: PUBLIC_SELECT });
    if (!row) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'Curso no encontrado.' });
    return this.toPublic(row);
  }

  /** Bytes de la imagen. Los borradores también, para la vista previa del panel. */
  async imageBySlug(slug: string, variant: 'full' | 'card' = 'full'): Promise<{ mime: string; data: Uint8Array; updatedAt: Date }> {
    const img = await this.prisma.courseImage.findFirst({
      where: { course: { slug, deletedAt: null } },
      select: { mime: true, data: variant === 'full', thumb: variant === 'card', updatedAt: true },
    });
    if (!img) throw new NotFoundException({ code: 'IMAGE_NOT_FOUND', message: 'El curso no tiene imagen.' });
    if (variant === 'card' && img.thumb) return { mime: img.mime, data: img.thumb, updatedAt: img.updatedAt };
    if (variant === 'card') return this.imageBySlug(slug, 'full');
    return { mime: img.mime, data: img.data!, updatedAt: img.updatedAt };
  }

  private toPublic(r: PublicRow) {
    const { image, groups, ...rest } = r;
    const v = image?.updatedAt.getTime();
    return {
      ...rest,
      nextStarts: nextStarts(groups),
      paymentPlans: (r.paymentPlans ?? []) as unknown as PaymentPlan[],
      imageUrl: image ? `/courses/${r.slug}/image?v=${v}` : null,
      // Tarjetas del catálogo: versión de 640 px (solo existe tras convertir a WebP).
      imageCardUrl: image ? (image.mime === 'image/webp' ? `/courses/${r.slug}/image?v=${v}&s=card` : `/courses/${r.slug}/image?v=${v}`) : null,
      imageAlt: image?.alt ?? null,
    };
  }

  // ───────────── Panel (ADMIN y CONTENT_EDITOR) ─────────────

  list() {
    return this.prisma.course.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true, slug: true, name: true, line: true, level: true, area: true, icon: true, priceCents: true,
        regularPriceCents: true, status: true, sortOrder: true, totalHours: true, updatedAt: true,
        image: { select: { updatedAt: true } },
      },
    });
  }

  async detail(id: string) {
    const c = await this.prisma.course.findFirst({
      where: { id, deletedAt: null },
      include: {
        modules: { select: { position: true, title: true }, orderBy: { position: 'asc' } },
        image: { select: { mime: true, width: true, height: true, size: true, alt: true, updatedAt: true } },
      },
    });
    if (!c) throw new NotFoundException({ code: 'COURSE_NOT_FOUND', message: 'Curso no encontrado.' });
    const { image, ...rest } = c;
    return {
      ...rest,
      paymentPlans: (c.paymentPlans ?? []) as unknown as PaymentPlan[],
      image: image ? { ...image, url: `/courses/${c.slug}/image?v=${image.updatedAt.getTime()}` } : null,
    };
  }

  /** Datos que el panel necesita para armar el formulario. */
  options() {
    return { icons: COURSE_ICONS, imageRules: { ...COURSE_IMAGE_RULES, formats: [...COURSE_IMAGE_RULES.formats] } };
  }

  async create(user: AuthUser, dto: CreateCourseDto, ip?: string) {
    this.assertPricing(dto.priceCents, dto.regularPriceCents, dto.paymentPlans ?? []);
    const slug = await this.uniqueSlug(dto.name);
    const course = await this.prisma.$transaction(async (tx) => {
      const c = await tx.course.create({ data: { slug, ...this.toData(dto), status: dto.status ?? 'DRAFT' } as Prisma.CourseCreateInput });
      const titles = (dto.modules ?? []).map((t) => t.trim()).filter(Boolean);
      if (titles.length) await tx.courseModule.createMany({ data: titles.map((title, i) => ({ courseId: c.id, position: i + 1, title })) });
      await this.audit.log({ actorId: user.id, action: 'course.create', entity: 'course', entityId: c.id, after: { slug, name: c.name, status: c.status }, ip }, tx);
      return c;
    });
    this.invalidatePublic();
    return this.detail(course.id);
  }

  async update(user: AuthUser, id: string, dto: UpdateCourseContentDto, ip?: string) {
    const before = await this.detail(id);
    this.assertPricing(
      dto.priceCents ?? before.priceCents,
      dto.regularPriceCents !== undefined ? dto.regularPriceCents : before.regularPriceCents,
      dto.paymentPlans ?? before.paymentPlans,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.course.update({ where: { id }, data: this.toData(dto) as Prisma.CourseUpdateInput });
      if (dto.modules !== undefined) {
        const titles = dto.modules.map((t) => t.trim()).filter(Boolean);
        await tx.courseModule.deleteMany({ where: { courseId: id } });
        if (titles.length) await tx.courseModule.createMany({ data: titles.map((title, i) => ({ courseId: id, position: i + 1, title })) });
      }
      const { image: _i, ...snapshot } = before;
      await this.audit.log({
        actorId: user.id, action: 'course.update', entity: 'course', entityId: id,
        before: JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonValue,
        after: JSON.parse(JSON.stringify(dto)) as Prisma.InputJsonValue, ip,
      }, tx);
    });
    this.invalidatePublic();
    return this.detail(id);
  }

  async setImage(user: AuthUser, id: string, file: { buffer: Buffer; size: number } | undefined, alt: string | undefined, ip?: string) {
    if (!file?.buffer?.length) throw new BadRequestException({ code: 'NO_IMAGE', message: 'Elige una imagen.' });
    await this.detail(id);
    const info = readImageInfo(file.buffer);
    const errors = validateCourseImage(file.size, info);
    if (errors.length || !info) throw new BadRequestException({ code: 'INVALID_IMAGE', message: errors.join(' ') });

    // Se guarda optimizada (WebP 1200 px + 640 px): el original puede pesar 2 MB.
    const web = await optimizeCourseImage(file.buffer).catch(() => {
      throw new BadRequestException({ code: 'INVALID_IMAGE', message: 'No se pudo procesar la imagen. Prueba con otro archivo JPG, PNG o WebP.' });
    });
    const data = {
      mime: web.mime, data: new Uint8Array(web.data), thumb: new Uint8Array(web.thumb),
      width: web.width, height: web.height, size: web.size, alt: alt?.trim() || null,
    };
    await this.prisma.courseImage.upsert({ where: { courseId: id }, create: { courseId: id, ...data }, update: data });
    this.invalidatePublic();
    await this.audit.log({
      actorId: user.id, action: 'course.image_set', entity: 'course', entityId: id,
      after: { original: { mime: info.mime, width: info.width, height: info.height, size: file.size }, saved: { mime: web.mime, width: web.width, height: web.height, size: web.size } },
      ip,
    });
    return this.detail(id);
  }

  async removeImage(user: AuthUser, id: string, ip?: string) {
    await this.detail(id);
    await this.prisma.courseImage.deleteMany({ where: { courseId: id } });
    this.invalidatePublic();
    await this.audit.log({ actorId: user.id, action: 'course.image_remove', entity: 'course', entityId: id, ip });
    return this.detail(id);
  }

  // ───────────── Conversión de imágenes antiguas ─────────────

  /** Al arrancar: las imágenes guardadas antes de la optimización se pasan a WebP (una sola vez). */
  onApplicationBootstrap() {
    setTimeout(() => void this.optimizeStoredImages(), 5_000).unref();
  }

  async optimizeStoredImages() {
    const pending = await this.prisma.courseImage
      .findMany({ where: { OR: [{ mime: { not: 'image/webp' } }, { thumb: null }] }, select: { courseId: true } })
      .catch(() => []);
    for (const { courseId } of pending) {
      try {
        const img = await this.prisma.courseImage.findUnique({ where: { courseId }, select: { data: true, size: true } });
        if (!img) continue;
        const web = await optimizeCourseImage(img.data);
        await this.prisma.courseImage.update({
          where: { courseId },
          data: { mime: web.mime, data: new Uint8Array(web.data), thumb: new Uint8Array(web.thumb), width: web.width, height: web.height, size: web.size },
        });
        this.logger.log(`Imagen del curso ${courseId} optimizada: ${Math.round(img.size / 1024)} KB → ${Math.round(web.size / 1024)} KB (+ tarjeta ${Math.round(web.thumb.length / 1024)} KB)`);
      } catch (err) {
        this.logger.warn(`No se pudo optimizar la imagen del curso ${courseId}: ${(err as Error).message}`);
      }
    }
    if (pending.length) this.invalidatePublic();
  }

  // ───────────── Internos ─────────────

  private assertPricing(price: number, regular: number | null | undefined, plans: PaymentPlan[]) {
    const errors = validatePricing(price, regular, plans);
    if (errors.length) throw new BadRequestException({ code: 'INVALID_PRICING', message: errors.join(' ') });
  }

  private async uniqueSlug(name: string) {
    const base = slugifyCourse(name) || 'curso';
    let slug = base;
    for (let i = 2; await this.prisma.course.findUnique({ where: { slug }, select: { id: true } }); i++) slug = `${base}-${i}`;
    return slug;
  }

  /** DTO → columnas (solo lo enviado; null deja vacío el campo). */
  private toData(dto: UpdateCourseContentDto) {
    const d: Record<string, unknown> = {};
    if (dto.name !== undefined) d.name = dto.name.trim();
    if (dto.line !== undefined) d.line = dto.line;
    if (dto.area !== undefined) d.area = dto.area;
    if (dto.level !== undefined) d.level = dto.level;
    if (dto.tool !== undefined) d.tool = trimOrNull(dto.tool);
    if (dto.icon !== undefined) d.icon = dto.icon;
    if (dto.tag !== undefined) d.tag = trimOrNull(dto.tag);
    if (dto.summary !== undefined) d.summary = dto.summary.trim();
    if (dto.description !== undefined) d.description = trimOrNull(dto.description);
    if (dto.objective !== undefined) d.objective = trimOrNull(dto.objective);
    if (dto.audience !== undefined) d.audience = trimOrNull(dto.audience);
    if (dto.requirements !== undefined) d.requirements = dto.requirements.map((r) => r.trim()).filter(Boolean);
    if (dto.totalHours !== undefined) d.totalHours = dto.totalHours;
    if (dto.durationLabel !== undefined) d.durationLabel = trimOrNull(dto.durationLabel);
    if (dto.sessions !== undefined) d.sessions = dto.sessions;
    if (dto.sessionHours !== undefined) d.sessionHours = dto.sessionHours;
    if (dto.perWeek !== undefined) d.perWeek = dto.perWeek;
    if (dto.priceCents !== undefined) d.priceCents = dto.priceCents;
    if (dto.regularPriceCents !== undefined) d.regularPriceCents = dto.regularPriceCents;
    if (dto.discountLabel !== undefined) d.discountLabel = trimOrNull(dto.discountLabel);
    if (dto.paymentPlans !== undefined) d.paymentPlans = dto.paymentPlans.map((p) => ({ n: p.n, amountCents: p.amountCents, ...(p.depositCents ? { depositCents: p.depositCents } : {}) }));
    if (dto.status !== undefined) d.status = dto.status;
    if (dto.sortOrder !== undefined) d.sortOrder = dto.sortOrder;
    return d;
  }
}
