import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../../common/auth/auth-user';
import { readImageInfo } from '../../common/content/course-content.policy';
import { optimizeTeacherPhoto, TEACHER_PHOTO_RULES, validateTeacherPhoto } from '../../common/content/teacher-photo';
import type { CreateTeacherDto, UpdateTeacherDto } from './dto';

const ADMIN_SELECT = {
  id: true, name: true, title: true, bio: true, linkedinUrl: true, courseSlugs: true, sortOrder: true,
  published: true, photoUpdatedAt: true, updatedAt: true,
} as const;

/** Docentes del portal: los edita ADMIN o CONTENT_EDITOR; el portal los lee (con caché en memoria). */
@Injectable()
export class TeachersService {
  private publicCache: { at: number; data: Promise<unknown[]> } | null = null;
  private static readonly TTL_MS = 60_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── Público ─────────────

  publicList() {
    const now = Date.now();
    if (!this.publicCache || now - this.publicCache.at > TeachersService.TTL_MS) {
      const data = this.prisma.portalTeacher
        .findMany({ where: { published: true, deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: ADMIN_SELECT })
        .then((rows) => rows.map(({ photoUpdatedAt, published: _p, updatedAt: _u, ...t }) => ({
          ...t,
          photoUrl: photoUpdatedAt ? `/teachers/${t.id}/photo?v=${photoUpdatedAt.getTime()}` : null,
        })));
      this.publicCache = { at: now, data };
      data.catch(() => { this.publicCache = null; });
    }
    return this.publicCache.data;
  }

  async photo(id: string) {
    const t = await this.prisma.portalTeacher.findFirst({ where: { id, deletedAt: null }, select: { photo: true, photoUpdatedAt: true } });
    if (!t?.photo) throw new NotFoundException({ code: 'PHOTO_NOT_FOUND', message: 'El docente no tiene foto.' });
    return { mime: TEACHER_PHOTO_RULES.output.mime, data: t.photo, updatedAt: t.photoUpdatedAt ?? new Date(0) };
  }

  private invalidate() {
    this.publicCache = null;
  }

  // ───────────── Panel ─────────────

  list() {
    return this.prisma.portalTeacher.findMany({ where: { deletedAt: null }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: ADMIN_SELECT })
      .then((rows) => rows.map((t) => ({ ...t, photoUrl: t.photoUpdatedAt ? `/teachers/${t.id}/photo?v=${t.photoUpdatedAt.getTime()}` : null })));
  }

  async create(user: AuthUser, dto: CreateTeacherDto, ip?: string) {
    const t = await this.prisma.portalTeacher.create({
      data: { name: dto.name, title: dto.title, bio: dto.bio ?? null, linkedinUrl: dto.linkedinUrl ?? null, courseSlugs: dto.courseSlugs ?? [], sortOrder: dto.sortOrder ?? 100, published: dto.published ?? false },
      select: ADMIN_SELECT,
    });
    await this.audit.log({ actorId: user.id, action: 'teacher.create', entity: 'portal_teacher', entityId: t.id, after: { name: t.name, published: t.published }, ip });
    this.invalidate();
    return t;
  }

  async update(user: AuthUser, id: string, dto: UpdateTeacherDto, ip?: string) {
    const before = await this.find(id);
    const t = await this.prisma.portalTeacher.update({ where: { id }, data: { ...dto }, select: ADMIN_SELECT });
    await this.audit.log({ actorId: user.id, action: 'teacher.update', entity: 'portal_teacher', entityId: id, before: { name: before.name, published: before.published }, after: { name: t.name, published: t.published }, ip });
    this.invalidate();
    return t;
  }

  async remove(user: AuthUser, id: string, ip?: string) {
    const t = await this.find(id);
    await this.prisma.portalTeacher.update({ where: { id }, data: { deletedAt: new Date(), published: false, photo: null } });
    await this.audit.log({ actorId: user.id, action: 'teacher.delete', entity: 'portal_teacher', entityId: id, before: { name: t.name }, ip });
    this.invalidate();
    return { ok: true };
  }

  async setPhoto(user: AuthUser, id: string, file: { buffer: Buffer; size: number } | undefined, ip?: string) {
    if (!file?.buffer?.length) throw new BadRequestException({ code: 'NO_IMAGE', message: 'Elige una foto.' });
    await this.find(id);
    const info = readImageInfo(file.buffer);
    const errors = validateTeacherPhoto(file.size, info);
    if (errors.length) throw new BadRequestException({ code: 'INVALID_IMAGE', message: errors.join(' ') });
    const photo = await optimizeTeacherPhoto(file.buffer).catch(() => {
      throw new BadRequestException({ code: 'INVALID_IMAGE', message: 'No se pudo procesar la foto. Prueba con otro archivo JPG, PNG o WebP.' });
    });
    const t = await this.prisma.portalTeacher.update({ where: { id }, data: { photo: new Uint8Array(photo), photoUpdatedAt: new Date() }, select: ADMIN_SELECT });
    await this.audit.log({ actorId: user.id, action: 'teacher.photo_set', entity: 'portal_teacher', entityId: id, after: { size: photo.length }, ip });
    this.invalidate();
    return t;
  }

  async removePhoto(user: AuthUser, id: string, ip?: string) {
    await this.find(id);
    const t = await this.prisma.portalTeacher.update({ where: { id }, data: { photo: null, photoUpdatedAt: null }, select: ADMIN_SELECT });
    await this.audit.log({ actorId: user.id, action: 'teacher.photo_remove', entity: 'portal_teacher', entityId: id, ip });
    this.invalidate();
    return t;
  }

  private async find(id: string) {
    const t = await this.prisma.portalTeacher.findFirst({ where: { id, deletedAt: null }, select: { id: true, name: true, published: true } });
    if (!t) throw new NotFoundException({ code: 'TEACHER_NOT_FOUND', message: 'Docente no encontrado.' });
    return t;
  }
}
