import { Route } from '@angular/router';
import { Role, ROLES } from '@tutor-web/api';
import { HOME_ITEM, navigationFor, ROLE_NAVIGATION } from './navigation';

describe('navigationFor', () => {
  const routes = (...paths: string[]): Route[] =>
    paths.map((path) => ({ path }));

  it('should list the role items whose route exists, in the design order', () => {
    expect(
      navigationFor('ADMIN', routes('admin/users', 'courses', 'home')),
    ).toEqual([
      { label: 'Users', path: '/admin/users', icon: 'group' },
      { label: 'Courses', path: '/courses', icon: 'book' },
    ]);
  });

  it.each(ROLES)(
    'should fall back to Home for %s while no route of the role exists',
    (role) => {
      expect(navigationFor(role, routes('home', 'forbidden'))).toEqual([
        HOME_ITEM,
      ]);
    },
  );

  it.each([
    ['ADMIN', ['group', 'fact_check', 'book', 'monitoring']],
    ['TEACHER', ['book', 'quiz', 'monitoring']],
    ['TUTOR', ['group', 'quiz']],
    ['STUDENT', ['book', 'edit', 'bar_chart', 'chat_bubble']],
    ['PARENT', ['family_restroom']],
  ] satisfies [Role, string[]][])(
    'should show the icons for %s in navigation order',
    (role, icons) => {
      const everything = Object.values(ROLE_NAVIGATION)
        .flat()
        .map((item) => item.path.slice(1));

      expect(
        navigationFor(role, routes(...everything)).map((item) => item.icon),
      ).toEqual(icons);
    },
  );
});
