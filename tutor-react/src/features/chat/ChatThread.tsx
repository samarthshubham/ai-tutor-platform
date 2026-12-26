import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import TextField from '@mui/material/TextField';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Link as RouterLink } from 'react-router';
import { chatApi } from '../../api/chat-api';
import { asApiError } from '../../api/errors';
import { queryKeys } from '../../api/query-keys';
import { EmptyState } from '../../ui/EmptyState';
import { ErrorBanner } from '../../ui/ErrorBanner';
import { Loading } from '../../ui/Loading';
import { Markdown } from '../../ui/Markdown';
import { SymbolIcon } from '../../ui/SymbolIcon';
import { radius } from '../../ui/theme';
import { visuallyHidden } from '../../ui/visually-hidden';
import { INTERRUPTED, replyError, type Turn } from './chat-turns';

const MAX_MESSAGE = 2000;

interface ChatThreadProps {
  conversationId: string;
  disabled: boolean;
  onStreamingChange: (streaming: boolean) => void;
  onActivity: () => void;
}

export function ChatThread({
  conversationId,
  disabled,
  onStreamingChange,
  onActivity,
}: ChatThreadProps) {
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: queryKeys.conversationHistory(conversationId),
    queryFn: () => chatApi.history(conversationId),
    staleTime: Infinity,
  });
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const request = useRef<AbortController | null>(null);
  const nextTurnId = useRef(0);
  const followTail = useRef(true);
  const transcript = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLButtonElement>(null);

  const leave = useEffectEvent(() => {
    if (request.current) {
      request.current.abort();
      onStreamingChange(false);
    }
    if (nextTurnId.current > 0) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.conversationHistory(conversationId),
        refetchType: 'none',
      });
    }
  });

  useEffect(() => () => leave(), []);

  useLayoutEffect(() => {
    const viewport = transcript.current;
    if (viewport && followTail.current) {
      viewport.scrollTop = viewport.scrollHeight;
    }
  }, [turns, history.data]);

  const updateLast = (changes: Partial<Turn>) =>
    setTurns((current) =>
      current.map((turn, index) =>
        index === current.length - 1 ? { ...turn, ...changes } : turn,
      ),
    );

  const setBusy = (busy: boolean) => {
    setStreaming(busy);
    onStreamingChange(busy);
  };

  const finish = (changes: Partial<Turn>) => {
    updateLast(changes);
    setBusy(false);
    onActivity();
  };

  const stream = async (prompt: string) => {
    const controller = new AbortController();
    request.current = controller;
    setAnnouncement('');
    setBusy(true);
    let reply = '';
    try {
      for await (const event of chatApi.send(
        conversationId,
        prompt,
        controller.signal,
      )) {
        if (event.event === 'token') {
          reply += event.data.text;
          updateLast({ reply });
          continue;
        }
        if (event.event === 'done') {
          finish({ status: 'done', sources: event.data.sources });
          setAnnouncement(reply);
        } else {
          finish({ status: 'error', error: event.data.message });
        }
        return;
      }
      if (!controller.signal.aborted) {
        finish({ status: 'error', error: INTERRUPTED });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        finish({ status: 'error', error: replyError(error) });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
      }
    }
  };

  const send = (): boolean => {
    const prompt = message.trim();
    if (!prompt || prompt.length > MAX_MESSAGE || disabled || streaming) {
      return false;
    }
    setMessage('');
    followTail.current = true;
    setTurns((current) => [
      ...current,
      {
        id: nextTurnId.current++,
        prompt,
        reply: '',
        status: 'streaming',
        sources: [],
      },
    ]);
    void stream(prompt);
    return true;
  };

  const stop = () => {
    request.current?.abort();
    finish({ status: 'stopped' });
  };

  const retry = (turn: Turn) => {
    if (disabled || streaming) {
      return;
    }
    updateLast({ reply: '', error: undefined, status: 'streaming' });
    action.current?.focus();
    void stream(turn.prompt);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    if (send()) {
      action.current?.focus();
    }
  };

  if (history.isPending) {
    return <Loading label="Loading messages…" />;
  }
  if (history.isError) {
    return (
      <ErrorBanner
        error={asApiError(history.error)}
        onRetry={() => void history.refetch()}
      />
    );
  }
  const blocked = !streaming && (disabled || !message.trim());

  return (
    <>
      <Box
        ref={transcript}
        role="region"
        aria-label="Messages"
        tabIndex={0}
        onScroll={(event) => {
          const viewport = event.currentTarget;
          followTail.current =
            viewport.scrollHeight -
              viewport.scrollTop -
              viewport.clientHeight <=
            4;
        }}
        sx={{
          flex: 1,
          minHeight: 320,
          maxHeight: '60vh',
          overflowY: 'auto',
          display: 'grid',
          alignContent: 'start',
          gap: 4,
          p: 5,
        }}
      >
        {history.data.length === 0 && turns.length === 0 && (
          <EmptyState
            title="No messages yet"
            message="Ask the tutor a question about this course."
          />
        )}
        {history.data.map((entry, index) =>
          entry.role === 'ASSISTANT' ? (
            <AssistantBubble key={index}>
              <Markdown source={entry.text} />
            </AssistantBubble>
          ) : (
            <StudentBubble key={index} text={entry.text} />
          ),
        )}
        {turns.map((turn, index) => (
          <Box key={turn.id} sx={{ display: 'contents' }}>
            <StudentBubble text={turn.prompt} />
            <AssistantBubble
              footer={
                turn.sources.length > 0 && (
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 2,
                    }}
                  >
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{ color: 'text.secondary', fontSize: 12 }}
                    >
                      Sources
                    </Box>
                    <Box
                      component="ul"
                      aria-label="Sources"
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 2,
                        m: 0,
                        p: 0,
                        listStyle: 'none',
                      }}
                    >
                      {turn.sources.map((source) => (
                        <li key={source.lessonId}>
                          <Link
                            component={RouterLink}
                            to={`/lessons/${source.lessonId}`}
                            underline="none"
                            sx={{
                              display: 'inline-block',
                              px: 3,
                              py: 1,
                              border: 1,
                              borderColor: 'divider',
                              borderRadius: `${radius.chip}px`,
                              fontSize: 13,
                            }}
                          >
                            {source.lessonTitle}
                          </Link>
                        </li>
                      ))}
                    </Box>
                  </Box>
                )
              }
            >
              {turn.reply ? (
                <Markdown source={turn.reply} />
              ) : (
                turn.status === 'streaming' && <span>Waiting for reply…</span>
              )}
              {turn.status === 'stopped' && (
                <Box component="p" sx={{ m: 0, color: 'text.secondary' }}>
                  Stopped
                </Box>
              )}
              {turn.status !== 'stopped' && turn.error && (
                <>
                  <Box
                    component="p"
                    role="alert"
                    sx={{ m: 0, color: 'error.main' }}
                  >
                    {turn.error}
                  </Box>
                  {index === turns.length - 1 && (
                    <Button disabled={disabled} onClick={() => retry(turn)}>
                      Retry
                    </Button>
                  )}
                </>
              )}
            </AssistantBubble>
          </Box>
        ))}
      </Box>
      <Box
        component="p"
        aria-live="polite"
        aria-atomic="true"
        sx={visuallyHidden}
      >
        {announcement}
      </Box>
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 3,
          px: 5,
          pt: 3,
          borderTop: 1,
          borderColor: 'divider',
        }}
      >
        <TextField
          label="Message"
          multiline
          minRows={2}
          fullWidth
          value={message}
          disabled={streaming}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={onKeyDown}
          slotProps={{
            htmlInput: { maxLength: MAX_MESSAGE, readOnly: disabled },
          }}
        />
        <Button
          ref={action}
          variant="contained"
          aria-disabled={blocked}
          onClick={() => (streaming ? stop() : blocked ? undefined : send())}
          sx={{ mt: 1, minWidth: 96, ...(blocked && { opacity: 0.6 }) }}
          startIcon={
            streaming ? (
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 10,
                  height: 10,
                  bgcolor: 'currentColor',
                  borderRadius: '2px',
                }}
              />
            ) : undefined
          }
        >
          {streaming ? 'Stop' : 'Send'}
        </Button>
      </Box>
      <Box
        component="p"
        sx={{ m: 0, px: 5, py: 3, color: 'text.secondary', fontSize: 12 }}
      >
        Answers come from your course lessons. Check with your teacher if
        something looks wrong.
      </Box>
    </>
  );
}

function StudentBubble({ text }: { text: string }) {
  return (
    <Box
      component="p"
      sx={{
        justifySelf: 'end',
        maxWidth: '80%',
        m: 0,
        px: 4,
        py: 3,
        bgcolor: 'primary.main',
        color: 'primary.contrastText',
        borderRadius: `${radius.dialog}px ${radius.dialog}px 4px ${radius.dialog}px`,
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
      }}
    >
      <Box component="span" sx={visuallyHidden}>
        You:{' '}
      </Box>
      {text}
    </Box>
  );
}

function AssistantBubble({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 3,
        maxWidth: '85%',
      }}
    >
      <Box
        component="span"
        aria-hidden="true"
        sx={{
          display: 'grid',
          placeItems: 'center',
          flex: 'none',
          width: 32,
          height: 32,
          borderRadius: '50%',
          bgcolor: 'rgba(var(--mui-palette-primary-mainChannel) / 0.12)',
          color: 'primary.main',
        }}
      >
        <SymbolIcon name="auto_awesome" />
      </Box>
      <Box sx={{ display: 'grid', gap: 2, minWidth: 0 }}>
        <Box
          component="article"
          aria-label="Tutor"
          sx={{
            px: 4,
            py: 3,
            bgcolor: 'action.hover',
            borderRadius: `4px ${radius.dialog}px ${radius.dialog}px ${radius.dialog}px`,
            overflowWrap: 'anywhere',
            '& p:first-of-type': { mt: 0 },
            '& p:last-of-type': { mb: 0 },
          }}
        >
          {children}
        </Box>
        {footer}
      </Box>
    </Box>
  );
}
