import { useEffect, useEffectEvent } from 'react';
import type { PracticeSession } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import { awaitsGrade } from './practice-status';

export const GRADE_POLL_INTERVAL = 5_000;

export function useGradeUpdates(
  sessionId: string,
  watching: boolean,
  onSession: (session: PracticeSession) => void,
): void {
  const deliver = useEffectEvent(onSession);

  useEffect(() => {
    if (!watching) {
      return;
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = async () => {
      const session = await practiceApi.session(sessionId);
      if (!controller.signal.aborted) {
        deliver(session);
      }
      return session;
    };
    const poll = () => {
      timer = setTimeout(() => {
        read()
          .then((session) => {
            if (!controller.signal.aborted && awaitsGrade(session)) {
              poll();
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) {
              poll();
            }
          });
      }, GRADE_POLL_INTERVAL);
    };
    const listen = async () => {
      try {
        for await (const event of practiceApi.events(
          sessionId,
          controller.signal,
        )) {
          void event;
          if (!awaitsGrade(await read())) {
            return;
          }
        }
      } catch {
        // The stream is optional; polling below keeps grades arriving.
      }
      if (!controller.signal.aborted) {
        poll();
      }
    };
    void listen();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [sessionId, watching]);
}
