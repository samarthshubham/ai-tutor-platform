import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { User } from '../../api/models';
import { pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { AdminUsersPage } from './AdminUsersPage';

const person = (id: string, displayName: string, role: User['role']): User => ({
  ...demoUser(role),
  id,
  displayName,
  username: displayName.split(' ')[0]?.toLowerCase() ?? id,
});

const sam = person('st-1', 'Sam Student', 'STUDENT');
const sid = person('st-2', 'Sid Student', 'STUDENT');
const pat = person('pa-1', 'Pat Parent', 'PARENT');
const uma = person('tu-1', 'Uma Tutor', 'TUTOR');
const ada = person('ad-1', 'Ada Admin', 'ADMIN');
const everyone = [ada, sam, sid, pat, uma];

function serve() {
  const queries: URLSearchParams[] = [];
  let guardianLinks = [{ id: 'g-1', parentId: pat.id, studentId: sam.id }];
  const tutorAssignments = [{ id: 't-1', tutorId: uma.id, studentId: sam.id }];
  server.use(
    http.get('*/api/users', ({ request }) => {
      const params = new URL(request.url).searchParams;
      queries.push(params);
      const role = params.get('role');
      const q = (params.get('q') ?? '').toLowerCase();
      const users = everyone.filter(
        (user) =>
          (!role || user.role === role) &&
          user.displayName.toLowerCase().includes(q),
      );
      return HttpResponse.json(pageOf(users));
    }),
    http.get('*/api/guardian-links', ({ request }) => {
      const params = new URL(request.url).searchParams;
      const links = guardianLinks.filter(
        (link) =>
          (!params.get('parentId') ||
            link.parentId === params.get('parentId')) &&
          (!params.get('studentId') ||
            link.studentId === params.get('studentId')),
      );
      return HttpResponse.json(pageOf(links));
    }),
    http.get('*/api/tutor-assignments', ({ request }) => {
      const params = new URL(request.url).searchParams;
      const links = tutorAssignments.filter(
        (link) =>
          (!params.get('tutorId') || link.tutorId === params.get('tutorId')) &&
          (!params.get('studentId') ||
            link.studentId === params.get('studentId')),
      );
      return HttpResponse.json(pageOf(links));
    }),
    http.post('*/api/guardian-links', async ({ request }) => {
      const body = (await request.json()) as {
        parentId: string;
        studentId: string;
      };
      const link = { id: `g-${guardianLinks.length + 2}`, ...body };
      guardianLinks = [...guardianLinks, link];
      return HttpResponse.json(link, { status: 201 });
    }),
    http.delete('*/api/guardian-links/:id', ({ params }) => {
      guardianLinks = guardianLinks.filter(({ id }) => id !== params['id']);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { queries };
}

function renderPage(path = '/admin/users') {
  return renderRoutes([{ path: '/admin/users', element: <AdminUsersPage /> }], {
    user: demoUser('ADMIN'),
    initialEntries: [path],
  });
}

const usersTable = () => screen.getByRole('table', { name: 'Users' });
const findUsersTable = () => screen.findByRole('table', { name: 'Users' });

describe('AdminUsersPage', () => {
  it('lists users with role chips and link summaries', async () => {
    serve();
    renderPage();

    const row = (await screen.findByText('Sam Student')).closest('tr');
    expect(row).not.toBeNull();
    const cells = within(row as HTMLElement);
    expect(cells.getByText('sam')).toBeInTheDocument();
    expect(cells.getByText('Student').closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'success',
    );
    expect(await cells.findByText('1 guardian · 1 tutor')).toBeInTheDocument();
    const table = within(usersTable());
    expect(await table.findByText('1 child')).toBeInTheDocument();
    expect(table.getByText('1 student')).toBeInTheDocument();
    expect(table.getByText('No links')).toBeInTheDocument();
    const adminRow = table.getByText('Ada Admin').closest('tr') as HTMLElement;
    expect(within(adminRow).getByText('—')).toBeInTheDocument();
    expect(within(adminRow).queryByRole('button')).toBeNull();
  });

  it('filters by role and search and keeps the filters in the URL', async () => {
    const api = serve();
    const { router } = renderPage();

    await screen.findByText('Sam Student');
    const group = screen.getByRole('group', { name: 'Filter by role' });
    expect(
      within(group).getByRole('button', { name: 'All roles' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(
      within(group).getByRole('button', { name: 'Parent' }),
    );

    await waitFor(() => expect(screen.queryByText('Sam Student')).toBeNull());
    expect(
      within(await findUsersTable()).getByText('Pat Parent'),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('?role=PARENT');

    await userEvent.click(
      within(group).getByRole('button', { name: 'All roles' }),
    );
    await userEvent.type(
      screen.getByRole('searchbox', { name: 'Search name or username' }),
      'sid',
    );
    await waitFor(() => expect(router.state.location.search).toBe('?q=sid'));
    await waitFor(() => expect(screen.queryByText('Sam Student')).toBeNull());
    expect(
      within(await findUsersTable()).getByText('Sid Student'),
    ).toBeInTheDocument();
    expect(api.queries.at(-1)?.get('q')).toBe('sid');
  });

  it('follows the URL when the user goes back', async () => {
    serve();
    const { router } = renderPage();

    await screen.findByText('Sam Student');
    const search = screen.getByRole('searchbox', {
      name: 'Search name or username',
    });
    await userEvent.type(search, 'sid');
    await waitFor(() => expect(router.state.location.search).toBe('?q=sid'));
    await act(() => router.navigate(-1));

    await waitFor(() => expect(search).toHaveValue(''));
    expect(await screen.findByText('Sam Student')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(router.state.location.search).toBe('');
  });

  it('reads the filters from the URL', async () => {
    serve();
    renderPage('/admin/users?role=TUTOR&q=uma');

    expect(await screen.findByText('Uma Tutor')).toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: 'Search name or username' }),
    ).toHaveValue('uma');
    expect(screen.getByRole('button', { name: 'Tutor' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('adds and removes a guardian link and refreshes the summary', async () => {
    serve();
    renderPage();

    await screen.findByText('Sid Student');
    const sidRow = within(usersTable())
      .getByText('Sid Student')
      .closest('tr') as HTMLElement;
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Manage links of Sid Student',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Links of Sid Student',
    });
    const guardians = await within(dialog).findByRole('region', {
      name: 'Parents and guardians',
    });
    expect(within(guardians).getByText('None yet.')).toBeInTheDocument();
    expect(
      within(guardians).getByRole('button', { name: 'Add' }),
    ).toBeDisabled();

    await userEvent.click(
      within(guardians).getByRole('combobox', { name: 'Add parent' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Pat Parent' }),
    );
    await userEvent.click(
      within(guardians).getByRole('button', { name: 'Add' }),
    );

    expect(await within(guardians).findByRole('listitem')).toHaveTextContent(
      'Pat Parent',
    );
    expect(await within(sidRow).findByText('1 guardian')).toBeInTheDocument();

    await userEvent.click(
      within(guardians).getByRole('button', { name: 'Remove Pat Parent' }),
    );
    expect(await within(guardians).findByText('None yet.')).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await within(sidRow).findByText('No links')).toBeInTheDocument();
  });

  it('shows the sections for parents and tutors', async () => {
    serve();
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Manage links of Pat Parent' }),
    );
    let dialog = await screen.findByRole('dialog');
    const children = await within(dialog).findByRole('region', {
      name: 'Children',
    });
    expect(
      await within(children).findByText('Sam Student'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Close' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await userEvent.click(
      screen.getByRole('button', { name: 'Manage links of Uma Tutor' }),
    );
    dialog = await screen.findByRole('dialog');
    const students = await within(dialog).findByRole('region', {
      name: 'Assigned students',
    });
    expect(
      await within(students).findByText('Sam Student'),
    ).toBeInTheDocument();
  });

  it('shows a link error inside the dialog with retry', async () => {
    serve();
    let fails = true;
    server.use(
      http.post('*/api/guardian-links', () => {
        if (fails) {
          fails = false;
          return HttpResponse.json(
            { code: 'CONFLICT', message: 'Already linked.' },
            { status: 409 },
          );
        }
        return HttpResponse.json(
          { id: 'g-9', parentId: pat.id, studentId: sid.id },
          { status: 201 },
        );
      }),
    );
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Manage links of Sid Student',
      }),
    );
    const guardians = await screen.findByRole('region', {
      name: 'Parents and guardians',
    });
    await userEvent.click(
      within(guardians).getByRole('combobox', { name: 'Add parent' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Pat Parent' }),
    );
    await userEvent.click(
      within(guardians).getByRole('button', { name: 'Add' }),
    );

    const dialog = screen.getByRole('dialog');
    expect(
      await within(dialog).findByText('Already linked.'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Retry' }),
    );
    await waitFor(() =>
      expect(within(dialog).queryByText('Already linked.')).toBeNull(),
    );
  });

  it('shows empty, error and summary error states', async () => {
    serve();
    server.use(http.get('*/api/users', () => HttpResponse.json(pageOf([]))));
    const { unmount } = renderPage();
    expect(await screen.findByText('No users found')).toBeInTheDocument();
    unmount();

    serve();
    let calls = 0;
    server.use(
      http.get('*/api/users', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Users are down.' },
              { status: 500 },
            )
          : HttpResponse.json(pageOf([sam]));
      }),
      http.get('*/api/tutor-assignments', () =>
        HttpResponse.json(
          { code: 'ERROR', message: 'Links are down.' },
          { status: 500 },
        ),
      ),
    );
    renderPage();
    expect(await screen.findByText('Users are down.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Links are down.')).toBeInTheDocument();
    expect(within(usersTable()).getByText('Unavailable')).toBeInTheDocument();
  });
});
