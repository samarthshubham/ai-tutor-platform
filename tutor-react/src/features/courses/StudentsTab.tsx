import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { GroupTitle, Rows } from './Rows';
import { toolbar } from './toolbar';

type EnrollmentChange = { kind: 'enroll' | 'remove'; studentId: string };

export function StudentsTab({
  courseId,
  writable,
}: {
  courseId: string;
  writable: boolean;
}) {
  const queryClient = useQueryClient();
  const students = useQuery({
    queryKey: queryKeys.courseStudents(courseId),
    queryFn: () => courseApi.students(courseId),
  });
  const change = useMutation({
    mutationFn: ({ kind, studentId }: EnrollmentChange) =>
      kind === 'enroll'
        ? courseApi.enroll(courseId, studentId)
        : courseApi.remove(courseId, studentId),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.courseStudents(courseId),
      }),
  });
  const enrolled = (id: string) =>
    students.data?.some((student) => student.id === id) ?? false;

  return (
    <>
      {writable && (
        <StudentSearch
          courseId={courseId}
          enrolled={enrolled}
          disabled={change.isPending || students.isFetching}
          onEnroll={(studentId) => change.mutate({ kind: 'enroll', studentId })}
        />
      )}
      <MutationError mutation={change} />
      <div>
        <GroupTitle>Enrolled students</GroupTitle>
        {students.isPending ? (
          <Loading variant="skeleton" label="Loading enrolled students…" />
        ) : students.isError ? (
          <ErrorBanner
            error={asApiError(students.error)}
            onRetry={() => void students.refetch()}
          />
        ) : students.data.length === 0 ? (
          <EmptyState
            title="No students enrolled"
            message="Enrolled students will appear here."
          />
        ) : (
          <Rows label="Enrolled students">
            {students.data.map((student) => (
              <li key={student.id}>
                <Box component="span" sx={{ flex: 1 }}>
                  {student.displayName}
                </Box>
                {writable && (
                  <Button
                    disabled={change.isPending}
                    aria-label={`Remove ${student.displayName}`}
                    onClick={() =>
                      change.mutate({ kind: 'remove', studentId: student.id })
                    }
                  >
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </Rows>
        )}
      </div>
    </>
  );
}

interface StudentSearchProps {
  courseId: string;
  enrolled: (id: string) => boolean;
  disabled: boolean;
  onEnroll: (studentId: string) => void;
}

function StudentSearch({
  courseId,
  enrolled,
  disabled,
  onEnroll,
}: StudentSearchProps) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const matches = useQuery({
    queryKey: queryKeys.studentSearch(courseId, query),
    queryFn: () => courseApi.searchStudents(courseId, query),
    enabled: query !== '',
  });

  const search = () => {
    const next = draft.trim();
    if (!next) {
      return;
    }
    if (next === query) {
      void matches.refetch();
    }
    setQuery(next);
  };

  return (
    <>
      <Box
        component="form"
        aria-label="Find a student"
        onSubmit={(event) => {
          event.preventDefault();
          search();
        }}
        sx={toolbar}
      >
        <TextField
          label="Student name or username"
          required
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }}
          sx={{ flex: '1 1 16rem' }}
        />
        <Button
          type="submit"
          variant="outlined"
          disabled={!draft.trim() || matches.isFetching}
        >
          Find students
        </Button>
      </Box>
      {matches.isFetching ? (
        <Loading variant="skeleton" label="Finding students…" />
      ) : matches.isError ? (
        <ErrorBanner
          error={asApiError(matches.error)}
          onRetry={() => void matches.refetch()}
        />
      ) : matches.data?.length === 0 ? (
        <EmptyState
          title="No matching students"
          message="Try a different name or username."
        />
      ) : matches.data ? (
        <Rows label="Matching students">
          {matches.data.map((student) => (
            <li key={student.id}>
              <Box component="span" sx={{ flex: 1 }}>
                {student.displayName}
              </Box>
              <Button
                aria-label={`Enroll ${student.displayName}`}
                disabled={disabled || enrolled(student.id)}
                onClick={() => onEnroll(student.id)}
              >
                {enrolled(student.id) ? 'Enrolled' : 'Enroll'}
              </Button>
            </li>
          ))}
        </Rows>
      ) : null}
    </>
  );
}
