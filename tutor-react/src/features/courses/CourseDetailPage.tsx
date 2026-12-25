import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { useQuery } from '@tanstack/react-query';
import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { lessonApi } from '../../api/lesson-api';
import type { Course } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { usePagination } from '../../hooks/use-pagination';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { plural } from '../lessons/word-count';
import { CourseContentSearch } from './CourseContentSearch';
import { ClassProgress } from '../progress/ClassProgress';
import { LessonsTab } from './LessonsTab';
import { StudentsTab } from './StudentsTab';
import { TopicsTab } from './TopicsTab';
import { courseInitials } from './course-initials';

const TABS = ['lessons', 'topics', 'students', 'progress'] as const;
const STAFF_TABS: readonly CourseTab[] = ['students', 'progress'];
type CourseTab = (typeof TABS)[number];

export function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const course = useQuery({
    queryKey: queryKeys.course(courseId),
    queryFn: () => courseApi.get(courseId),
  });

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <Button component={RouterLink} to="/courses">
        Back to courses
      </Button>
      {course.isPending ? (
        <Loading variant="skeleton" label="Loading course…" />
      ) : course.isError ? (
        <ErrorBanner
          error={asApiError(course.error)}
          onRetry={() => void course.refetch()}
        />
      ) : (
        <CourseDetail course={course.data} />
      )}
    </Box>
  );
}

function CourseDetail({ course }: { course: Course }) {
  const { user } = useSession();
  const staff = user.role === 'TEACHER' || user.role === 'ADMIN';
  const writable = staff && course.status === 'ACTIVE';
  const canAuthor = user.role === 'TEACHER' && course.topics.length > 0;
  const [searchParams, setSearchParams] = useSearchParams();
  const [page] = usePagination();
  const requested = searchParams.get('tab');
  const tabs = staff ? TABS : TABS.filter((tab) => !STAFF_TABS.includes(tab));
  const tab: CourseTab = tabs.find((name) => name === requested) ?? 'lessons';
  const lessons = useQuery({
    queryKey: queryKeys.lessons(course.id, page),
    queryFn: () => lessonApi.list(course.id, page),
  });
  const students = useQuery({
    queryKey: queryKeys.courseStudents(course.id),
    queryFn: () => courseApi.students(course.id),
    enabled: staff,
  });
  const summary = [
    lessons.data && plural(lessons.data.totalElements, 'lesson'),
    plural(course.topics.length, 'topic'),
    staff && students.data && plural(students.data.length, 'student'),
  ]
    .filter(Boolean)
    .join(' · ');

  const selectTab = (next: CourseTab) =>
    setSearchParams(
      (params) => {
        params.delete('page');
        if (next === 'lessons') {
          params.delete('tab');
        } else {
          params.set('tab', next);
        }
        return params;
      },
      { replace: true },
    );

  return (
    <>
      <PageHeader
        title={course.title}
        subtitle={summary}
        leading={
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              display: 'grid',
              flex: 'none',
              placeItems: 'center',
              width: 56,
              height: 56,
              borderRadius: `${radius.control}px`,
              bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.16)',
              color: 'primary.main',
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            {courseInitials(course.title)}
          </Box>
        }
      >
        {canAuthor && (
          <Button
            variant="contained"
            component={RouterLink}
            to={`/courses/${course.id}/lessons/new`}
            startIcon={<SymbolIcon name="add" />}
          >
            New lesson
          </Button>
        )}
      </PageHeader>
      <Box component="p" sx={{ m: 0, mb: 2, color: 'text.secondary' }}>
        {course.subject} · Grade {course.gradeLevel} · {course.teacherName}
      </Box>
      {course.description && (
        <Box component="p" sx={{ m: 0, mb: 2, color: 'text.secondary' }}>
          {course.description}
        </Box>
      )}
      <Tabs
        value={tab}
        onChange={(_, next: CourseTab) => selectTab(next)}
        aria-label="Course sections"
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab
          label="Lessons"
          value="lessons"
          id="tab-lessons"
          aria-controls="panel"
        />
        <Tab
          label="Topics"
          value="topics"
          id="tab-topics"
          aria-controls="panel"
        />
        {staff && (
          <Tab
            label="Students"
            value="students"
            id="tab-students"
            aria-controls="panel"
          />
        )}
        {staff && (
          <Tab
            label="Progress"
            value="progress"
            id="tab-progress"
            aria-controls="panel"
          />
        )}
      </Tabs>
      <Box
        role="tabpanel"
        id="panel"
        aria-labelledby={`tab-${tab}`}
        sx={{ display: 'grid', gap: 6, py: 6 }}
      >
        {tab === 'lessons' && <LessonsTab course={course} staff={staff} />}
        {tab === 'topics' && <TopicsTab course={course} writable={writable} />}
        {tab === 'students' && (
          <StudentsTab courseId={course.id} writable={writable} />
        )}
        {tab === 'progress' && <ClassProgress courseId={course.id} />}
      </Box>
      {staff && <CourseContentSearch courseId={course.id} />}
    </>
  );
}
