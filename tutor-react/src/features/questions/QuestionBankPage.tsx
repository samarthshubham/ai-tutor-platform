import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router';
import { asApiError } from '../../api/errors';
import {
  QUESTION_STATUSES,
  QUESTION_TYPES,
  type QuestionFilters,
  type QuestionSource,
  type QuestionStatus,
} from '../../api/models';
import { questionApi } from '../../api/question-api';
import { queryKeys } from '../../api/query-keys';
import { useSession } from '../../auth/session-context';
import { usePagination } from '../../hooks/use-pagination';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { Pagination } from '../../ui/Pagination';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { QuestionCard } from './QuestionCard';
import { QuestionDialog } from './QuestionDialog';
import { SOURCE_LABEL, STATUS_LABEL, TYPE_LABEL } from './question-labels';
import { useAllCourses } from './use-all-courses';
import { useQuestionSaved } from './use-question-saved';

const SOURCES: QuestionSource[] = ['AI', 'MANUAL'];
const PILL_LABEL: Record<QuestionStatus, string> = {
  ...STATUS_LABEL,
  DRAFT: 'Needs review',
};
type FilterKey = 'courseId' | 'topicId' | 'status' | 'type' | 'source';

function oneOf<T extends string>(
  values: readonly T[],
  value: string | null,
): T | '' {
  return values.find((candidate) => candidate === value) ?? '';
}

const nativeSelect = {
  select: { native: true },
  inputLabel: { shrink: true },
} as const;

export function QuestionBankPage() {
  const { user } = useSession();
  const teacher = user.role === 'TEACHER';
  const saved = useQuestionSaved();
  const [searchParams, setSearchParams] = useSearchParams();
  const [page, setPage] = usePagination();
  const [creating, setCreating] = useState(false);
  const filters: QuestionFilters = {
    courseId: searchParams.get('courseId') ?? '',
    topicId: searchParams.get('topicId') ?? '',
    status: oneOf(QUESTION_STATUSES, searchParams.get('status')),
    type: oneOf(QUESTION_TYPES, searchParams.get('type')),
    source: oneOf(SOURCES, searchParams.get('source')),
    page,
  };
  const courses = useAllCourses();
  const writableCourses = teacher
    ? (courses.data ?? []).filter(({ status }) => status === 'ACTIVE')
    : [];
  const writableIds = new Set(writableCourses.map(({ id }) => id));
  const topics =
    courses.data?.find(({ id }) => id === filters.courseId)?.topics ?? [];
  const bank = useQuery({
    queryKey: queryKeys.questions(filters),
    queryFn: () => questionApi.list(filters),
  });
  const counts = useQueries({
    queries: QUESTION_STATUSES.map((status) => {
      const countFilters = { ...filters, status, page: 0, size: 1 };
      return {
        queryKey: queryKeys.questions(countFilters),
        queryFn: () => questionApi.list(countFilters),
      };
    }),
    combine: (results) =>
      results.every((result) => result.data)
        ? results.map((result) => result.data?.totalElements ?? 0)
        : null,
  });

  const lastPage = bank.data ? Math.max(0, bank.data.totalPages - 1) : 0;
  const pastTheEnd =
    bank.data !== undefined && page > 0 && page >= bank.data.totalPages;
  useEffect(() => {
    if (pastTheEnd) {
      setPage(lastPage);
    }
  }, [pastTheEnd, lastPage, setPage]);

  const filter = (key: FilterKey, value: string) =>
    setSearchParams((params) => {
      if (value) {
        params.set(key, value);
      } else {
        params.delete(key);
      }
      if (key === 'courseId') {
        params.delete('topicId');
      }
      params.delete('page');
      return params;
    });

  const canUseFilter = writableIds.has(filters.courseId ?? '');

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Question bank"
        subtitle={
          teacher
            ? 'Review what the model wrote before students see it.'
            : 'Questions teachers have written or reviewed.'
        }
      >
        {teacher && (
          <>
            {writableCourses.length > 0 && (
              <Button
                variant="outlined"
                startIcon={<SymbolIcon name="add" />}
                onClick={() => setCreating(true)}
              >
                New question
              </Button>
            )}
            <Button
              variant="contained"
              component={RouterLink}
              to="/questions/generate"
              startIcon={<SymbolIcon name="auto_awesome" />}
            >
              Generate questions
            </Button>
          </>
        )}
      </PageHeader>
      {courses.isError ? (
        <ErrorBanner
          error={asApiError(courses.error)}
          onRetry={() => void courses.refetch()}
        />
      ) : (
        courses.isPending && (
          <Loading variant="skeleton" label="Loading course filters" />
        )
      )}
      <Box
        role="group"
        aria-label="Status"
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 4 }}
      >
        <Pill pressed={!filters.status} onClick={() => filter('status', '')}>
          All
        </Pill>
        {QUESTION_STATUSES.map((status, index) => (
          <Pill
            key={status}
            pressed={filters.status === status}
            onClick={() => filter('status', status)}
          >
            {PILL_LABEL[status]}
            {counts && ` · ${counts[index] ?? 0}`}
          </Pill>
        ))}
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 190px), 1fr))',
          gap: 3,
          mb: 4,
        }}
      >
        <TextField
          select
          label="Course"
          value={filters.courseId}
          onChange={(event) => filter('courseId', event.target.value)}
          slotProps={nativeSelect}
        >
          <option value="">All courses</option>
          {courses.data?.map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </TextField>
        <TextField
          select
          label="Topic"
          value={filters.topicId}
          disabled={!filters.courseId}
          onChange={(event) => filter('topicId', event.target.value)}
          slotProps={nativeSelect}
        >
          <option value="">All topics</option>
          {topics.map((topic) => (
            <option key={topic.id} value={topic.id}>
              {topic.name}
            </option>
          ))}
        </TextField>
        <TextField
          select
          label="Type"
          value={filters.type}
          onChange={(event) => filter('type', event.target.value)}
          slotProps={nativeSelect}
        >
          <option value="">All types</option>
          {QUESTION_TYPES.map((value) => (
            <option key={value} value={value}>
              {TYPE_LABEL[value]}
            </option>
          ))}
        </TextField>
        <TextField
          select
          label="Source"
          value={filters.source}
          onChange={(event) => filter('source', event.target.value)}
          slotProps={nativeSelect}
        >
          <option value="">All sources</option>
          {SOURCES.map((value) => (
            <option key={value} value={value}>
              {SOURCE_LABEL[value]}
            </option>
          ))}
        </TextField>
      </Box>
      {bank.isError ? (
        <ErrorBanner
          error={asApiError(bank.error)}
          onRetry={() => void bank.refetch()}
        />
      ) : bank.isPending ? (
        <Loading variant="skeleton" label="Loading question bank" />
      ) : bank.data.content.length === 0 ? (
        <EmptyState
          title="No questions found"
          message="Change the filters to find more questions."
        />
      ) : (
        <>
          <Box
            component="section"
            aria-label="Questions"
            aria-busy={bank.isFetching}
            sx={{ display: 'grid', gap: 4, mb: 4 }}
          >
            {bank.data.content.map((question) => (
              <QuestionCard
                key={question.id}
                question={question}
                editable={writableIds.has(question.courseId)}
              />
            ))}
          </Box>
          <Pagination page={bank.data} onNavigate={setPage} />
        </>
      )}
      {creating && (
        <QuestionDialog
          courses={writableCourses}
          courseId={canUseFilter ? (filters.courseId ?? '') : ''}
          topicId={canUseFilter ? (filters.topicId ?? '') : ''}
          onClose={() => setCreating(false)}
          onSaved={(question) => {
            setCreating(false);
            void saved(question);
          }}
        />
      )}
    </Box>
  );
}

function Pill({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Box
      component="button"
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      sx={{
        minHeight: 36,
        px: 4,
        font: 'inherit',
        fontWeight: 600,
        cursor: 'pointer',
        borderRadius: 18,
        border: 1,
        borderColor: pressed ? 'text.primary' : 'divider',
        bgcolor: pressed ? 'text.primary' : 'background.paper',
        color: pressed ? 'background.paper' : 'text.primary',
      }}
    >
      {children}
    </Box>
  );
}
