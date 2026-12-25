import { zodResolver } from '@hookform/resolvers/zod';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { courseApi } from '../../api/course-api';
import type { Course, Topic } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { MutationError } from '../../ui/MutationError';
import { textField } from '../../ui/form';
import { Rows } from './Rows';
import { toolbar } from './toolbar';

const topicName = z.string().trim().min(1).max(200);
const addSchema = z.object({ name: topicName });
const editSchema = z.object({
  name: topicName,
  position: z.number().int().min(1).max(2_147_483_647),
});

type TopicChange =
  | { kind: 'add'; name: string }
  | { kind: 'update'; topic: Topic }
  | { kind: 'delete'; id: string };

function changeTopic(courseId: string, change: TopicChange) {
  switch (change.kind) {
    case 'add':
      return courseApi.addTopic(courseId, change.name);
    case 'update':
      return courseApi.updateTopic(change.topic);
    case 'delete':
      return courseApi.deleteTopic(change.id);
  }
}

export function TopicsTab({
  course,
  writable,
}: {
  course: Course;
  writable: boolean;
}) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const add = useForm({
    mode: 'onChange',
    resolver: zodResolver(addSchema),
    defaultValues: { name: '' },
  });
  const change = useMutation({
    mutationFn: (next: TopicChange) => changeTopic(course.id, next),
    onSuccess: async (_, next) => {
      if (next.kind === 'add') {
        add.reset();
      }
      if (next.kind === 'update') {
        setEditingId(null);
      }
      await queryClient.invalidateQueries({
        queryKey: queryKeys.course(course.id),
      });
    },
  });

  return (
    <>
      {writable && (
        <Box
          component="form"
          aria-label="Add a topic"
          noValidate
          onSubmit={(event) =>
            void add.handleSubmit(({ name }) =>
              change.mutate({ kind: 'add', name }),
            )(event)
          }
          sx={toolbar}
        >
          <TextField
            label="New topic name"
            required
            slotProps={{ htmlInput: { maxLength: 200 } }}
            sx={{ flex: '1 1 16rem' }}
            {...textField(add.register('name'))}
          />
          <Button
            type="submit"
            variant="contained"
            disabled={!add.formState.isValid || change.isPending}
          >
            Add topic
          </Button>
        </Box>
      )}
      <MutationError mutation={change} />
      {course.topics.length === 0 ? (
        <EmptyState
          title="No topics"
          message="Topics for this course will appear here."
        />
      ) : (
        <Rows label="Topics in order" ordered>
          {course.topics.map((topic) => (
            <li key={topic.id}>
              {writable && editingId === topic.id ? (
                <EditTopicForm
                  topic={topic}
                  busy={change.isPending}
                  onSave={(updated) =>
                    change.mutate({ kind: 'update', topic: updated })
                  }
                  onCancel={() => {
                    setEditingId(null);
                    change.reset();
                  }}
                />
              ) : (
                <>
                  <Box component="span" sx={{ flex: 1 }}>
                    {topic.position}. {topic.name}
                  </Box>
                  {writable && (
                    <Box sx={{ display: 'flex', gap: 2 }}>
                      <Button
                        disabled={change.isPending}
                        aria-label={`Edit ${topic.name}`}
                        onClick={() => {
                          setEditingId(topic.id);
                          change.reset();
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        disabled={change.isPending}
                        aria-label={`Delete ${topic.name}`}
                        onClick={() =>
                          change.mutate({ kind: 'delete', id: topic.id })
                        }
                      >
                        Delete
                      </Button>
                    </Box>
                  )}
                </>
              )}
            </li>
          ))}
        </Rows>
      )}
    </>
  );
}

interface EditTopicFormProps {
  topic: Topic;
  busy: boolean;
  onSave: (topic: Topic) => void;
  onCancel: () => void;
}

function EditTopicForm({ topic, busy, onSave, onCancel }: EditTopicFormProps) {
  const { register, handleSubmit, formState } = useForm({
    mode: 'onChange',
    resolver: zodResolver(editSchema),
    defaultValues: { name: topic.name, position: topic.position },
  });
  return (
    <Box
      component="form"
      aria-label={`Edit ${topic.name}`}
      noValidate
      onSubmit={(event) =>
        void handleSubmit((fields) => onSave({ id: topic.id, ...fields }))(
          event,
        )
      }
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 2,
        alignItems: 'center',
        width: 1,
        py: 2,
      }}
    >
      <TextField
        label="Topic name"
        required
        slotProps={{ htmlInput: { maxLength: 200 } }}
        sx={{ flex: '1 1 16rem' }}
        {...textField(register('name'))}
      />
      <TextField
        label="Position"
        type="number"
        required
        slotProps={{ htmlInput: { min: 1 } }}
        sx={{ width: '8rem' }}
        {...textField(register('position', { valueAsNumber: true }))}
      />
      <Button
        type="submit"
        variant="contained"
        disabled={!formState.isValid || busy}
      >
        Save topic
      </Button>
      <Button disabled={busy} onClick={onCancel}>
        Cancel
      </Button>
    </Box>
  );
}
