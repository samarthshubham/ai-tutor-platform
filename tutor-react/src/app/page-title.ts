import { useMatches } from 'react-router';

export interface RouteHandle {
  title: string;
}

function hasTitle(handle: unknown): handle is RouteHandle {
  return (
    typeof handle === 'object' &&
    handle !== null &&
    typeof (handle as Record<string, unknown>)['title'] === 'string'
  );
}

export function usePageTitle(): string {
  const titled = useMatches()
    .map((match) => match.handle)
    .filter(hasTitle);
  return titled.at(-1)?.title ?? 'Home';
}
