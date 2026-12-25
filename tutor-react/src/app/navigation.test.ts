import { ROLES } from '../api/models';
import { initials, landingPath, ROLE_NAVIGATION } from './navigation';

describe('navigation', () => {
  it('gives every role at least one item with an icon', () => {
    for (const role of ROLES) {
      expect(ROLE_NAVIGATION[role].length).toBeGreaterThan(0);
      expect(ROLE_NAVIGATION[role].every((item) => item.icon)).toBe(true);
    }
  });

  it('lands each role on its first item', () => {
    expect(landingPath('ADMIN')).toBe('/admin/users');
    expect(landingPath('PARENT')).toBe('/students');
  });

  it('builds initials from the first two names', () => {
    expect(initials('Tara Teacher')).toBe('TT');
    expect(initials('  ada  lovelace byron ')).toBe('AL');
    expect(initials('Ünal')).toBe('Ü');
    expect(initials('')).toBe('');
  });
});
