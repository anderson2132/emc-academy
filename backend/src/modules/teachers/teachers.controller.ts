import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, Public, Roles } from '../../common/auth/decorators';
import type { AuthUser } from '../../common/auth/auth-user';
import { TEACHER_PHOTO_RULES } from '../../common/content/teacher-photo';
import { TeachersService } from './teachers.service';
import { CreateTeacherDto, UpdateTeacherDto } from './dto';

/** Docentes publicados (portada, página Docentes y fichas de curso). */
@ApiTags('docentes')
@Public()
@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Get()
  list() {
    return this.teachers.publicList();
  }

  @Get(':id/photo')
  async photo(@Param('id', ParseUUIDPipe) id: string, @Query('v') v: string | undefined, @Res() res: Response) {
    const p = await this.teachers.photo(id);
    res.setHeader('Content-Type', p.mime);
    res.setHeader('Cache-Control', v ? 'public, max-age=31536000, immutable' : 'public, max-age=300');
    res.setHeader('Last-Modified', p.updatedAt.toUTCString());
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(Buffer.from(p.data));
  }
}

/** Edición desde el campus: ADMIN y CONTENT_EDITOR. */
@ApiTags('admin · docentes')
@Roles('ADMIN', 'CONTENT_EDITOR')
@Controller('admin/teachers')
export class AdminTeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Get()
  list() {
    return this.teachers.list();
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTeacherDto, @Req() req: Request) {
    return this.teachers.create(user, dto, req.ip);
  }

  @Patch(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTeacherDto, @Req() req: Request) {
    return this.teachers.update(user, id, dto, req.ip);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.teachers.remove(user, id, req.ip);
  }

  /** multipart/form-data: campo "photo" (JPG, PNG o WebP, máx. 2 MB). Se guarda cuadrada en WebP. */
  @Put(':id/photo')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: TEACHER_PHOTO_RULES.maxBytes + 1, files: 1 } }))
  setPhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: { buffer: Buffer; size: number } | undefined, @Req() req: Request) {
    return this.teachers.setPhoto(user, id, file, req.ip);
  }

  @Delete(':id/photo')
  removePhoto(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request) {
    return this.teachers.removePhoto(user, id, req.ip);
  }
}
