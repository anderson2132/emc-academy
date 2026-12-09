import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { AppModule } from './app.module';
import { canonicalHost } from './common/security/canonical-host.middleware';
import { originCheck } from './common/security/origin-check.middleware';
import { PUBLIC_DIR } from './common/public-dir';
import { legacyCourseRedirect } from './modules/seo/legacy-course-redirect.middleware';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const origins = config.getOrThrow<string[]>('CORS_ORIGINS');
  const isProd = config.get('NODE_ENV') === 'production';

  // Railway y otros PaaS ponen un proxy delante: necesario para req.ip y cookies Secure.
  app.set('trust proxy', 1);
  // Dirección principal: p. ej. emcacademy.pe y el host *.azurecontainerapps.io → www.emcacademy.pe.
  app.use(canonicalHost(config.get<string>('CANONICAL_HOST'), config.get<string[]>('REDIRECT_HOSTS') ?? []));
  app.use(helmet());
  app.use(cookieParser());
  app.use(originCheck(origins));
  app.enableCors({ origin: origins, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  // Sitio estático (frontend/) servido desde el MISMO origen que la API: así la cookie de sesión
  // es de primera parte y el campus funciona en todos los navegadores (incluido Safari).
  // En Docker se copia a /app/public; en desarrollo local no existe y se usa el servidor de frontend.
  const publicDir = PUBLIC_DIR;
  if (existsSync(publicDir)) {
    // Links viejos de cursos (programa.html?c=…) → URL limpia /cursos/<slug> (SeoController).
    app.use(legacyCourseRedirect());
    app.useStaticAssets(publicDir, { index: 'index.html', extensions: ['html'], maxAge: '5m' });
    Logger.log(`Sirviendo frontend desde ${publicDir}`, 'Bootstrap');
  }

  if (!isProd) {
    const doc = new DocumentBuilder()
      .setTitle('EMC Academy API')
      .setDescription('API del portal y campus virtual de EMC Academy')
      .setVersion('0.1.0')
      .addCookieAuth('emc_at')
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }

  const port = config.getOrThrow<number>('PORT');
  await app.listen(port);
  Logger.log(`API en http://localhost:${port}${isProd ? '' : `  ·  Swagger: http://localhost:${port}/docs`}`, 'Bootstrap');
}
void bootstrap();
