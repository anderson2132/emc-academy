-- Versión liviana de la imagen del curso para las tarjetas (WebP 640 px).
-- Las imágenes existentes se convierten a WebP al arrancar la API (CourseContentService).
ALTER TABLE "course_images" ADD COLUMN "thumb" BYTEA;
