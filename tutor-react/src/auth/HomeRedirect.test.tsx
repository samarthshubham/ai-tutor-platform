import { demoUser, renderRoutes } from '../test/session';
import { HomeRedirect } from './HomeRedirect';

const routes = [
  { path: '/', element: <HomeRedirect /> },
  { path: '*', element: <p>page</p> },
];

describe('HomeRedirect', () => {
  afterEach(() => sessionStorage.clear());

  it.each([
    ['ADMIN', '/admin/users'],
    ['TEACHER', '/courses'],
    ['TUTOR', '/students'],
    ['STUDENT', '/courses'],
    ['PARENT', '/students'],
  ] as const)('lands %s on its first menu item', (role, path) => {
    const { router } = renderRoutes(routes, { user: demoUser(role) });

    expect(router.state.location.pathname).toBe(path);
  });

  it('returns to the page saved before sign-in, once', () => {
    sessionStorage.setItem('tp.returnUrl', '/questions?status=DRAFT');

    const { router } = renderRoutes(routes);

    expect(router.state.location.pathname).toBe('/questions');
    expect(router.state.location.search).toBe('?status=DRAFT');
    expect(sessionStorage.getItem('tp.returnUrl')).toBeNull();
  });

  it.each(['//evil.example', 'https://evil.example', '/'])(
    'ignores the unsafe return URL %s',
    (url) => {
      sessionStorage.setItem('tp.returnUrl', url);

      const { router } = renderRoutes(routes);

      expect(router.state.location.pathname).toBe('/courses');
    },
  );
});
