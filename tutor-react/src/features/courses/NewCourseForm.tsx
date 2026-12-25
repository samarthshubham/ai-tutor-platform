import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { courseApi } from '../../api/course-api';
import { asApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { userApi } from '../../api/user-api';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { textField } from '../../ui/form';

function courseSchema(admin: boolean) {
  return z.object({
    title: z.string().trim().min(1).max(200),
    subject: z.string().trim().min(1).max(100),
    gradeLevel: z.number().int().min(1).max(12),
    description: z.string().max(2000),
    teacherId: admin ? z.string().min(1) : z.string(),
  });
}

type CourseForm = z.infer<ReturnType<typeof courseSchema>>;

interface NewCourseFormProps {
  admin: boolean;
  onCancel: () => void;
}

export function NewCourseForm({ admin, onCancel }: NewCourseFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState, setValue } = useForm<CourseForm>({
    mode: 'onChange',
    resolver: zodResolver(courseSchema(admin)),
    defaultValues: {
      title: '',
      subject: '',
      gradeLevel: 1,
      description: '',
      teacherId: '',
    },
  });
  const create = useMutation({
    mutationFn: courseApi.create,
    onSuccess: async (course) => {
      await queryClient.invalidateQueries({ queryKey: ['courses'] });
      await navigate(`/courses/${course.id}`);
    },
  });

  const submit = handleSubmit((fields) =>
    create.mutate({
      ...fields,
      teacherId: admin ? fields.teacherId : null,
      description: fields.description || null,
    }),
  );

  return (
    <Paper
      component="form"
      aria-label="New course"
      noValidate
      onSubmit={(event) => void submit(event)}
      sx={{ display: 'grid', gap: 2, mb: 6, p: 4 }}
    >
      <TextField
        label="Course title"
        required
        slotProps={{ htmlInput: { maxLength: 200 } }}
        {...textField(register('title'))}
      />
      <TextField
        label="Subject"
        required
        slotProps={{ htmlInput: { maxLength: 100 } }}
        {...textField(register('subject'))}
      />
      <TextField
        label="Grade level"
        type="number"
        required
        slotProps={{ htmlInput: { min: 1, max: 12 } }}
        {...textField(register('gradeLevel', { valueAsNumber: true }))}
      />
      <TextField
        label="Description"
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: 2000 } }}
        {...textField(register('description'))}
      />
      {admin && (
        <TeacherPicker
          teacherField={textField(register('teacherId'))}
          onSearch={() => setValue('teacherId', '', { shouldValidate: true })}
        />
      )}
      <MutationError mutation={create} />
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <Button
          type="submit"
          variant="contained"
          disabled={!formState.isValid || create.isPending}
        >
          Create course
        </Button>
        <Button disabled={create.isPending} onClick={onCancel}>
          Cancel
        </Button>
      </Box>
    </Paper>
  );
}

interface TeacherPickerProps {
  teacherField: ReturnType<typeof textField>;
  onSearch: () => void;
}

function TeacherPicker({ teacherField, onSearch }: TeacherPickerProps) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState<string | null>(null);
  const userQuery = { role: 'TEACHER' as const, q: query ?? '' };
  const teachers = useQuery({
    queryKey: queryKeys.users(userQuery),
    queryFn: () => userApi.list(userQuery),
    enabled: query !== null,
  });

  const search = () => {
    const next = draft.trim();
    onSearch();
    if (next === query) {
      void teachers.refetch();
    }
    setQuery(next);
  };

  return (
    <>
      <Box
        sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}
      >
        <TextField
          label="Teacher name or username"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }}
          sx={{ flex: '1 1 16rem' }}
        />
        <Button
          variant="outlined"
          disabled={!draft.trim() || teachers.isFetching}
          onClick={search}
        >
          Find teachers
        </Button>
      </Box>
      {teachers.isFetching ? (
        <Loading variant="skeleton" label="Finding teachers…" />
      ) : teachers.error ? (
        <ErrorBanner
          error={asApiError(teachers.error)}
          onRetry={() => void teachers.refetch()}
        />
      ) : teachers.data?.content.length === 0 ? (
        <EmptyState
          title="No matching teachers"
          message="Try a different name or username."
        />
      ) : teachers.data ? (
        <TextField
          select
          label="Teacher"
          required
          defaultValue=""
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          sx={{ maxWidth: 'max-content' }}
          {...teacherField}
        >
          <option value="">Choose a teacher</option>
          {teachers.data.content.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              {teacher.displayName} ({teacher.username})
            </option>
          ))}
        </TextField>
      ) : null}
    </>
  );
}
