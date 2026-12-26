import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { NavLink, useNavigate, useParams } from 'react-router';
import { chatApi } from '../../api/chat-api';
import { asApiError } from '../../api/errors';
import type { ChatConversation } from '../../api/models';
import { queryKeys } from '../../api/query-keys';
import { useConfirm } from '../../ui/confirm-context';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { MutationError } from '../../ui/MutationError';
import { PageHeader } from '../../ui/PageHeader';
import { StatusChip } from '../../ui/StatusChip';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { useAllCourses } from '../questions/use-all-courses';
import { ChatThread } from './ChatThread';

const mediumDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const courses = useAllCourses();
  const conversations = useQuery({
    queryKey: queryKeys.conversations,
    queryFn: chatApi.list,
  });
  const [choosingCourse, setChoosingCourse] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [streaming, setStreaming] = useState(false);
  const reloadConversations = () =>
    queryClient.invalidateQueries({
      queryKey: queryKeys.conversations,
      exact: true,
    });

  const create = useMutation({
    mutationFn: chatApi.create,
    onSuccess: ({ id }) => {
      setChoosingCourse(false);
      void reloadConversations();
      void navigate(`/chat/${id}`);
    },
  });
  const remove = useMutation({
    mutationFn: chatApi.delete,
    onSuccess: (_, id) => {
      queryClient.setQueryData<ChatConversation[]>(
        queryKeys.conversations,
        (items) => items?.filter((item) => item.id !== id),
      );
      if (conversationId === id) {
        void navigate('/chat');
      }
    },
  });
  const busy = create.isPending || remove.isPending;
  const courseTitle = (id: string) =>
    courses.data?.find((course) => course.id === id)?.title;
  const selected = conversations.data?.find(({ id }) => id === conversationId);

  const newConversation = () => {
    const available = courses.data ?? [];
    const only = available.length === 1 ? available[0] : undefined;
    if (only) {
      create.mutate(only.id);
    } else if (available.length > 1) {
      setCourseId('');
      setChoosingCourse(true);
    }
  };

  const confirmDelete = async (conversation: ChatConversation) => {
    const confirmed = await confirm({
      title: 'Delete conversation?',
      message: `This deletes “${conversation.title}” and its messages. It can't be undone.`,
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      icon: 'delete',
    });
    if (confirmed) {
      remove.mutate(conversation.id);
    }
  };

  return (
    <Box sx={{ maxWidth: 1180, mx: 'auto' }}>
      <PageHeader
        title="Tutor chat"
        subtitle="Ask about your lessons and get answers with sources."
      />
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: 'minmax(0, 1fr)',
            md: 'minmax(15rem, 1fr) minmax(0, 3fr)',
          },
          overflow: 'hidden',
          bgcolor: 'background.paper',
          border: 1,
          borderColor: 'divider',
          borderRadius: `${radius.card}px`,
        }}
      >
        <Box
          component="aside"
          sx={{
            display: 'grid',
            alignContent: 'start',
            gap: 3,
            p: 4,
            minWidth: 0,
            borderRight: { md: 1 },
            borderBottom: { xs: 1, md: 0 },
            borderColor: 'divider',
          }}
        >
          {courses.isPending ? (
            <Loading variant="skeleton" label="Loading courses…" />
          ) : courses.isError ? (
            <ErrorBanner
              error={asApiError(courses.error)}
              onRetry={() => void courses.refetch()}
            />
          ) : courses.data.length === 0 ? (
            <EmptyState
              title="No enrolled courses"
              message="Enroll in a course to start a conversation."
            />
          ) : (
            <>
              <Button
                variant="contained"
                startIcon={<SymbolIcon name="add" />}
                disabled={busy}
                onClick={newConversation}
              >
                New conversation
              </Button>
              {choosingCourse && (
                <Box
                  component="form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (courseId) {
                      create.mutate(courseId);
                    }
                  }}
                  sx={{ display: 'grid', gap: 2 }}
                >
                  <TextField
                    select
                    id="chat-course"
                    label="Course"
                    value={courseId}
                    onChange={(event) => setCourseId(event.target.value)}
                  >
                    {courses.data.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.title}
                      </MenuItem>
                    ))}
                  </TextField>
                  <Box sx={{ display: 'flex', gap: 2 }}>
                    <Button
                      type="submit"
                      variant="contained"
                      disabled={!courseId || busy}
                    >
                      Start
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() => setChoosingCourse(false)}
                    >
                      Cancel
                    </Button>
                  </Box>
                </Box>
              )}
            </>
          )}
          <MutationError mutation={create} />
          <MutationError mutation={remove} />
          {conversations.isPending ? (
            <Loading variant="skeleton" label="Loading conversations…" />
          ) : conversations.isError ? (
            <ErrorBanner
              error={asApiError(conversations.error)}
              onRetry={() => void conversations.refetch()}
            />
          ) : conversations.data.length === 0 ? (
            <EmptyState
              title="No conversations yet"
              message="New conversations appear here."
            />
          ) : (
            <nav aria-label="Conversations">
              <Box
                component="ul"
                sx={{ display: 'grid', gap: 1, m: 0, p: 0, listStyle: 'none' }}
              >
                {conversations.data.map((conversation) => {
                  const course = courseTitle(conversation.courseId);
                  return (
                    <Box
                      component="li"
                      key={conversation.id}
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1fr) auto',
                        alignItems: 'center',
                        gap: 1,
                      }}
                    >
                      <Box
                        component={NavLink}
                        to={`/chat/${conversation.id}`}
                        sx={{
                          display: 'grid',
                          gap: '2px',
                          minHeight: 56,
                          px: 3,
                          py: 2,
                          color: 'text.primary',
                          textDecoration: 'none',
                          borderRadius: `${radius.control}px`,
                          overflowWrap: 'anywhere',
                          '&:hover': { bgcolor: 'action.hover' },
                          '&[aria-current="page"]': {
                            bgcolor:
                              'rgba(var(--mui-palette-primary-mainChannel) / 0.12)',
                          },
                        }}
                      >
                        <Box
                          component="span"
                          sx={{ fontWeight: 600, fontSize: 14 }}
                        >
                          {conversation.title}
                        </Box>
                        <Box
                          component="span"
                          sx={{ color: 'text.secondary', fontSize: 12 }}
                        >
                          {course ? `${course} · ` : ''}
                          {mediumDate.format(new Date(conversation.createdAt))}
                        </Box>
                      </Box>
                      <Button
                        aria-label={`Delete ${conversation.title}`}
                        disabled={
                          busy ||
                          (conversationId === conversation.id && streaming)
                        }
                        onClick={() => void confirmDelete(conversation)}
                      >
                        Delete
                      </Button>
                    </Box>
                  );
                })}
              </Box>
            </nav>
          )}
        </Box>
        <Box
          component="section"
          aria-label="Conversation"
          sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}
        >
          {selected && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 2,
                px: 5,
                py: 4,
                borderBottom: 1,
                borderColor: 'divider',
              }}
            >
              <Box component="h2" sx={{ m: 0, fontSize: 16, fontWeight: 600 }}>
                {selected.title}
              </Box>
              {courseTitle(selected.courseId) && (
                <StatusChip>{courseTitle(selected.courseId)}</StatusChip>
              )}
            </Box>
          )}
          {conversationId ? (
            <ChatThread
              key={conversationId}
              conversationId={conversationId}
              disabled={busy}
              onStreamingChange={setStreaming}
              onActivity={() => void reloadConversations()}
            />
          ) : (
            <EmptyState
              title="Open a conversation"
              message="Start a new conversation or pick one from the list."
            />
          )}
        </Box>
      </Box>
    </Box>
  );
}
