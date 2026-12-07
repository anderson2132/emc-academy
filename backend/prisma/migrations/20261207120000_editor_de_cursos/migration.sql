-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'CONTENT_EDITOR';

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "area" TEXT NOT NULL DEFAULT 'programacion',
ADD COLUMN     "discount_label" TEXT,
ADD COLUMN     "duration_label" TEXT,
ADD COLUMN     "icon" TEXT NOT NULL DEFAULT 'fa-solid fa-book',
ADD COLUMN     "payment_plans" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "per_week" INTEGER,
ADD COLUMN     "regular_price_cents" INTEGER,
ADD COLUMN     "session_hours" DOUBLE PRECISION,
ADD COLUMN     "sessions" INTEGER,
ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 100,
ADD COLUMN     "tag" TEXT;

-- CreateTable
CREATE TABLE "course_images" (
    "course_id" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "alt" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_images_pkey" PRIMARY KEY ("course_id")
);

-- AddForeignKey
ALTER TABLE "course_images" ADD CONSTRAINT "course_images_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Datos: ficha pública de los cursos existentes (antes vivía en frontend/js/data.js).
UPDATE "courses" SET "area"='programacion', "icon"='fa-brands fa-python', "tag"='Programación',
  "duration_label"='2.5 meses', "sessions"=NULL, "session_hours"=NULL, "per_week"=NULL,
  "regular_price_cents"=55000, "discount_label"='23.64', "payment_plans"='[{"n":2,"amountCents":21000}]', "sort_order"=10
  WHERE "slug"='python';
UPDATE "courses" SET "area"='ia', "icon"='fa-solid fa-brain', "tag"='Inteligencia Artificial',
  "duration_label"=NULL, "sessions"=11, "session_hours"=NULL, "per_week"=NULL,
  "regular_price_cents"=54900, "discount_label"='23', "payment_plans"='[{"n":2,"amountCents":21000}]', "sort_order"=20
  WHERE "slug"='fundamento-de-ia';
UPDATE "courses" SET "area"='ciberseguridad', "icon"='fa-solid fa-shield-halved', "tag"='Ciberseguridad',
  "duration_label"='8 semanas', "sessions"=16, "session_hours"=2, "per_week"=2,
  "regular_price_cents"=NULL, "discount_label"=NULL, "payment_plans"='[]', "sort_order"=30
  WHERE "slug"='ciberseguridad';
UPDATE "courses" SET "area"='kids', "icon"='fa-solid fa-puzzle-piece', "tag"='Kids & Teens · Nivel 1',
  "duration_label"='8 semanas', "sessions"=16, "session_hours"=2, "per_week"=2,
  "regular_price_cents"=60000, "discount_label"=NULL,
  "payment_plans"='[{"n":2,"amountCents":24000},{"depositCents":10000,"n":2,"amountCents":19000}]', "sort_order"=40
  WHERE "slug"='coding-explorers';
UPDATE "courses" SET "area"='kids', "icon"='fa-solid fa-gamepad', "tag"='Kids & Teens · Nivel 2',
  "duration_label"='8 semanas', "sessions"=16, "session_hours"=2, "per_week"=2,
  "regular_price_cents"=60000, "discount_label"=NULL,
  "payment_plans"='[{"n":2,"amountCents":24000},{"depositCents":10000,"n":2,"amountCents":19000}]', "sort_order"=50
  WHERE "slug"='game-creators';
UPDATE "courses" SET "area"='kids', "icon"='fa-solid fa-rocket', "tag"='Kids & Teens · Nivel 3',
  "duration_label"='8 semanas', "sessions"=16, "session_hours"=2, "per_week"=2,
  "regular_price_cents"=65000, "discount_label"=NULL,
  "payment_plans"='[{"n":2,"amountCents":25000},{"depositCents":10000,"n":2,"amountCents":20000}]', "sort_order"=60
  WHERE "slug"='young-developers';
