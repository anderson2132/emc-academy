import { Module } from '@nestjs/common';
import { CoursesModule } from '../courses/courses.module';
import { AcademicService } from './academic.service';
import { AdminAcademicController, MeAcademicController } from './academic.controller';

@Module({
  imports: [CoursesModule],
  controllers: [AdminAcademicController, MeAcademicController],
  providers: [AcademicService],
  exports: [AcademicService],
})
export class AcademicModule {}
