import { Module } from '@nestjs/common';
import { AdminCoursesController, CoursesController } from './courses.controller';
import { CourseContentService } from './course-content.service';

@Module({
  controllers: [CoursesController, AdminCoursesController],
  providers: [CourseContentService],
  exports: [CourseContentService],
})
export class CoursesModule {}
