import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { ComplaintKind, DocumentType } from '../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Hoja de reclamación enviada desde el portal (sin cuenta). */
export class CreateComplaintDto {
  @IsEnum(ComplaintKind, { message: 'Elige reclamo o queja' })
  kind: ComplaintKind;

  @Transform(trim) @IsString() @MinLength(3, { message: 'Escribe tu nombre completo' }) @MaxLength(120)
  fullName: string;

  @IsEnum(DocumentType, { message: 'Tipo de documento inválido' })
  documentType: DocumentType;

  @Transform(trim) @Matches(/^[A-Za-z0-9-]{6,15}$/, { message: 'Número de documento inválido' })
  documentNumber: string;

  @Transform(trim) @IsString() @MinLength(5, { message: 'Escribe tu domicilio' }) @MaxLength(200)
  address: string;

  @Transform(trim) @Matches(/^[0-9 +]{7,15}$/, { message: 'Teléfono inválido' })
  phone: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Correo inválido' }) @MaxLength(254)
  email: string;

  @IsBoolean()
  isMinor: boolean;

  /** Obligatorio si el consumidor es menor de edad. */
  @ValidateIf((o: CreateComplaintDto) => o.isMinor === true)
  @Transform(trim)
  @IsString({ message: 'Escribe el nombre del padre, madre o apoderado' })
  @MinLength(3, { message: 'Escribe el nombre del padre, madre o apoderado' })
  @MaxLength(120, { message: 'Escribe el nombre del padre, madre o apoderado (máx. 120 caracteres)' })
  guardianName?: string;

  @IsIn(['SERVICIO', 'PRODUCTO'])
  itemType: 'SERVICIO' | 'PRODUCTO';

  @Transform(trim) @IsString() @MinLength(3, { message: 'Indica el curso o servicio' }) @MaxLength(200)
  itemDescription: string;

  /** Monto reclamado en céntimos (opcional). */
  @IsOptional() @IsInt() @Min(0) @Max(100_000_00)
  amountCents?: number;

  @Transform(trim) @IsString() @MinLength(10, { message: 'Describe lo ocurrido (mínimo 10 caracteres)' }) @MaxLength(3000)
  detail: string;

  @Transform(trim) @IsString() @MinLength(5, { message: 'Indica tu pedido' }) @MaxLength(1500)
  request: string;

  /** Declaración de veracidad (obligatoria). */
  @Equals(true, { message: 'Debes confirmar que los datos son verdaderos' })
  truthful: boolean;
}

export class RespondComplaintDto {
  @Transform(trim) @IsString() @MinLength(10, { message: 'La respuesta es muy corta' }) @MaxLength(5000)
  response: string;
}
