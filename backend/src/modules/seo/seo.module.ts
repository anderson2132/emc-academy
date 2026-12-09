import { Module } from '@nestjs/common';
import { CoursesModule } from '../courses/courses.module';
import { SeoController } from './seo.controller';

@Module({
  imports: [CoursesModule],
  controllers: [SeoController],
})
export class SeoModule {}
