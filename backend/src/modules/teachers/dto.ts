import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export class CreateTeacherDto {
  @Transform(trim) @IsString() @MinLength(3, { message: 'Escribe el nombre del docente' }) @MaxLength(120)
  name: string;

  @Transform(trim) @IsString() @MinLength(3, { message: 'Escribe la especialidad o cargo' }) @MaxLength(140)
  title: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(1200)
  bio?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true, host_whitelist: ['linkedin.com', 'www.linkedin.com', 'pe.linkedin.com'] }, { message: 'El enlace debe ser de LinkedIn (https://www.linkedin.com/in/…)' })
  linkedinUrl?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(30) @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  courseSlugs?: string[];

  @IsOptional() @IsInt() @Min(0) @Max(9999)
  sortOrder?: number;

  @IsOptional() @IsBoolean()
  published?: boolean;
}

export class UpdateTeacherDto {
  @IsOptional() @Transform(trim) @IsString() @MinLength(3, { message: 'Escribe el nombre del docente' }) @MaxLength(120)
  name?: string;

  @IsOptional() @Transform(trim) @IsString() @MinLength(3, { message: 'Escribe la especialidad o cargo' }) @MaxLength(140)
  title?: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(1200)
  bio?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null)
  @IsUrl({ protocols: ['https'], require_protocol: true, host_whitelist: ['linkedin.com', 'www.linkedin.com', 'pe.linkedin.com'] }, { message: 'El enlace debe ser de LinkedIn (https://www.linkedin.com/in/…)' })
  linkedinUrl?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(30) @Matches(/^[a-z0-9-]{1,80}$/, { each: true })
  courseSlugs?: string[];

  @IsOptional() @IsInt() @Min(0) @Max(9999)
  sortOrder?: number;

  @IsOptional() @IsBoolean()
  published?: boolean;
}
