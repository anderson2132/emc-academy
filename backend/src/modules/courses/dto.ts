import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { CourseLine, CourseStatus } from '../../generated/prisma/enums';
import { COURSE_AREAS, COURSE_ICONS } from '../../common/content/course-content.policy';

export class PaymentPlanDto {
  /** Número de cuotas. */
  @Type(() => Number) @IsInt() @Min(1) @Max(12)
  n: number;

  /** Monto de cada cuota en céntimos. */
  @Type(() => Number) @IsInt() @Min(1) @Max(10_000_000)
  amountCents: number;

  /** Reserva inicial en céntimos (opcional). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000_000)
  depositCents?: number;
}

/**
 * Ficha completa de un curso. En la edición todos los campos son opcionales; enviar null
 * en un campo opcional lo deja vacío (en el portal se ve "Por confirmar").
 */
export class CreateCourseDto {
  @IsString() @MinLength(2) @MaxLength(80)
  name: string;

  @IsEnum(CourseLine)
  line: CourseLine;

  @IsIn(COURSE_AREAS, { message: 'Área inválida' })
  area: string;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10)
  level?: number | null;

  @IsOptional() @IsString() @MaxLength(60)
  tool?: string | null;

  @IsIn(Object.keys(COURSE_ICONS), { message: 'Ícono inválido' })
  icon: string;

  /** Etiqueta corta del portal (p. ej. "Kids & Teens · Nivel 1"). */
  @IsOptional() @IsString() @MaxLength(60)
  tag?: string | null;

  @IsString() @MinLength(10) @MaxLength(400)
  summary: string;

  @IsOptional() @IsString() @MaxLength(4000)
  description?: string | null;

  @IsOptional() @IsString() @MaxLength(1000)
  objective?: string | null;

  @IsOptional() @IsString() @MaxLength(1000)
  audience?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(200, { each: true })
  requirements?: string[];

  /** Temario: títulos de los módulos en orden. Reemplaza el temario completo. */
  @IsOptional() @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(200, { each: true })
  modules?: string[];

  // ── Duración ──
  @Type(() => Number) @IsInt() @Min(1) @Max(500)
  totalHours: number;

  /** Texto de duración (p. ej. "8 semanas", "2.5 meses"). */
  @IsOptional() @IsString() @MaxLength(40)
  durationLabel?: string | null;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  sessions?: number | null;

  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.5) @Max(12)
  sessionHours?: number | null;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(7)
  perWeek?: number | null;

  // ── Precio ──
  /** Precio que se paga (especial si hay descuento), en céntimos. */
  @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000)
  priceCents: number;

  /** Precio regular (de lista) en céntimos; vacío = sin descuento. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000_000)
  regularPriceCents?: number | null;

  /** % de descuento a mostrar tal cual (p. ej. "23.64"); vacío = se calcula. */
  @IsOptional() @Matches(/^\d{1,2}(\.\d{1,2})?$/, { message: 'Descuento inválido (ej. 20 o 23.64)' })
  discountLabel?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(6) @ValidateNested({ each: true }) @Type(() => PaymentPlanDto)
  paymentPlans?: PaymentPlanDto[];

  // ── Publicación ──
  @IsOptional() @IsEnum(CourseStatus)
  status?: CourseStatus;

  /** Orden en el catálogo (menor primero). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000)
  sortOrder?: number;
}

export class UpdateCourseContentDto extends PartialType(CreateCourseDto) {}

export class CourseImageAltDto {
  /** Texto alternativo (accesibilidad y buscadores). */
  @IsOptional() @IsString() @MaxLength(160)
  alt?: string;
}
