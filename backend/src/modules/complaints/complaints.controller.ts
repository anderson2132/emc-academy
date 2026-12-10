import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser, Public, Roles } from '../../common/auth/decorators';
import type { AuthUser } from '../../common/auth/auth-user';
import { ComplaintsService } from './complaints.service';
import { CreateComplaintDto, RespondComplaintDto } from './dto';

/** Libro de Reclamaciones virtual (público, sin cuenta). */
@ApiTags('libro de reclamaciones')
@Public()
@Controller('complaints')
export class ComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get('info')
  info() {
    return this.complaints.info();
  }

  /** Pocas hojas por IP (10 por hora, incluidos intentos con error): evita abuso del formulario y de los correos. */
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60 * 60_000 } })
  create(@Body() dto: CreateComplaintDto, @Req() req: Request) {
    return this.complaints.create(dto, req.ip);
  }
}

@ApiTags('admin · libro de reclamaciones')
@Roles('ADMIN')
@Controller('admin/complaints')
export class AdminComplaintsController {
  constructor(private readonly complaints: ComplaintsService) {}

  @Get()
  list() {
    return this.complaints.list();
  }

  @Post(':id/respond')
  respond(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RespondComplaintDto, @Req() req: Request) {
    return this.complaints.respond(user, id, dto, req.ip);
  }
}
