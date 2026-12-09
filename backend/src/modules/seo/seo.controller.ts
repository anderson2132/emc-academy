import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PUBLIC_DIR } from '../../common/public-dir';
import { Public } from '../../common/auth/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { CourseContentService } from '../courses/course-content.service';
import { buildSitemap, injectCatalog, renderCoursePage } from './seo.render';

/** Ficha de curso con URL limpia (/cursos/<slug>) y sitemap.xml generado con los cursos publicados. */
@ApiExcludeController()
@Public()
@Controller()
export class SeoController {
  private template: Promise<string> | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly content: CourseContentService,
  ) {}

  /** https://www.emcacademy.pe en producción; FRONTEND_URL en local. */
  private site(): string {
    const host = this.config.get<string>('CANONICAL_HOST');
    return (host ? `https://${host}` : this.config.getOrThrow<string>('FRONTEND_URL')).replace(/\/+$/, '');
  }

  private loadTemplate(): Promise<string> {
    if (!this.template) {
      this.template = readFile(join(PUBLIC_DIR, 'programa.html'), 'utf8');
      this.template.catch(() => { this.template = null; });
    }
    return this.template;
  }

  @Get('cursos/:slug')
  async course(@Param('slug') slug: string, @Res() res: Response) {
    let template: string;
    try {
      template = await this.loadTemplate();
    } catch {
      return res.status(404).type('text/plain').send('Portal no disponible en este servidor.');
    }
    // Ficha desde el catálogo en memoria (sin consulta extra) y catálogo incluido para catalog.js.
    const catalog = await this.content.publicList();
    const course = catalog.find((c) => c.slug === slug) ?? null;
    res.status(course ? 200 : 404);
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(injectCatalog(renderCoursePage(template, course, this.site(), slug), catalog));
  }

  @Get('sitemap.xml')
  async sitemap(@Res() res: Response) {
    const courses = await this.prisma.course.findMany({
      where: { status: 'PUBLISHED', deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { slug: true, updatedAt: true },
    });
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml').send(buildSitemap(this.site(), courses));
  }
}
