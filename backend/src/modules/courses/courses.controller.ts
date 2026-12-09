import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { CurrentUser, Public, Roles } from '../../common/auth/decorators';
import type { AuthUser } from '../../common/auth/auth-user';
import { COURSE_IMAGE_RULES } from '../../common/content/course-content.policy';
import { CourseContentService } from './course-content.service';
import { CourseImageAltDto, CreateCourseDto, UpdateCourseContentDto } from './dto';

/** Catálogo público: lo consume el portal (www.emcacademy.pe). */
@ApiTags('cursos')
@Public()
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: CourseContentService,
  ) {}

  @Get()
  list() {
    return this.content.publicList();
  }

  /** Imagen del curso (WebP). Con ?v=<versión> se puede guardar en caché por mucho tiempo. */
  @Get(':slug/image')
  async image(@Param('slug') slug: string, @Query('v') v: string | undefined, @Query('s') size: string | undefined, @Res() res: Response) {
    // ?s=card → versión de 640 px para las tarjetas del catálogo.
    const img = await this.content.imageBySlug(slug, size === 'card' ? 'card' : 'full');
    res.setHeader('Content-Type', img.mime);
    res.setHeader('Cache-Control', v ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
    res.setHeader('Last-Modified', img.updatedAt.toUTCString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Imagen pública: se puede mostrar desde cualquier página (Helmet pone same-origin por defecto).
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(Buffer.from(img.data));
  }

  /** Grupos abiertos a inscripción de un curso (sin enlace de Zoom). */
  @Get(':slug/groups')
  async openGroups(@Param('slug') slug: string) {
    const groups = await this.prisma.academicGroup.findMany({
      where: { deletedAt: null, status: 'ENROLLING', course: { slug, status: 'PUBLISHED', deletedAt: null } },
      orderBy: { startDate: 'asc' },
      select: {
        id: true, code: true, startDate: true, endDate: true, schedule: true, capacity: true,
        teachers: { select: { teacher: { select: { user: { select: { fullName: true } } } } } },
        _count: { select: { enrollments: { where: { status: 'APPROVED' } } } },
      },
    });
    return groups.map((g) => ({
      id: g.id,
      code: g.code,
      startDate: g.startDate.toISOString().slice(0, 10),
      endDate: g.endDate.toISOString().slice(0, 10),
      schedule: g.schedule && typeof g.schedule === 'object' && 'text' in g.schedule ? String((g.schedule as { text: unknown }).text) : null,
      seatsLeft: Math.max(0, g.capacity - g._count.enrollments),
      teachers: g.teachers.map((t) => t.teacher.user.fullName),
    }));
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.content.publicDetail(slug);
  }
}

/**
 * Edición de cursos desde el campus: ADMIN y CONTENT_EDITOR.
 * Eliminar un curso (afecta grupos y matrículas) sigue siendo solo ADMIN (AdminAcademicController).
 */
@ApiTags('admin · cursos')
@Roles('ADMIN', 'CONTENT_EDITOR')
@Controller('admin/courses')
export class AdminCoursesController {
  constructor(private readonly content: CourseContentService) {}

  @Get()
  list() {
    return this.content.list();
  }

  /** Íconos permitidos y reglas de la imagen (para el formulario). */
  @Get('options')
  options() {
    return this.content.options();
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.detail(id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCourseDto, @Req() req: Request) {
    return this.content.create(user, dto, req.ip);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCourseContentDto, @Req() req: Request) {
    return this.content.update(user, id, dto, req.ip);
  }

  /** multipart/form-data: campo "image" (JPG, PNG o WebP, máx. 2 MB) y "alt" opcional. */
  @Put(':id/image')
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: COURSE_IMAGE_RULES.maxBytes + 1, files: 1 } }))
  setImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; size: number } | undefined,
    @Body() dto: CourseImageAltDto,
    @Req() req: Request,
  ) {
    return this.content.setImage(user, id, file, dto.alt, req.ip);
  }

  @Delete(':id/image')
  removeImage(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.content.removeImage(user, id, req.ip);
  }
}
