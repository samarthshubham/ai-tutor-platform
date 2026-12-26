import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import type { Course } from '../../api/models';

interface CoursePickerProps {
  courses: Course[];
  courseId: string;
  onChange: (courseId: string) => void;
}

export function CoursePicker({
  courses,
  courseId,
  onChange,
}: CoursePickerProps) {
  return (
    <TextField
      select
      id="progress-course"
      label="Course"
      value={courseId}
      onChange={(event) => onChange(event.target.value)}
      sx={{ minWidth: '14rem' }}
    >
      {courses.map((course) => (
        <MenuItem key={course.id} value={course.id}>
          {course.title}
        </MenuItem>
      ))}
    </TextField>
  );
}
