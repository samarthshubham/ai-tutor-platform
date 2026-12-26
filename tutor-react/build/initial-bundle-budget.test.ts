import { initialJavaScriptBytes } from './initial-bundle-budget';

describe('initialJavaScriptBytes', () => {
  it('counts the entry and its static imports, not lazy chunks or assets', () => {
    expect(
      initialJavaScriptBytes({
        'index.js': {
          type: 'chunk',
          isEntry: true,
          imports: ['vendor.js'],
          code: 'a'.repeat(100),
        },
        'vendor.js': {
          type: 'chunk',
          imports: ['index.js'],
          code: 'b'.repeat(50),
        },
        'page.js': {
          type: 'chunk',
          imports: ['vendor.js'],
          code: 'c'.repeat(1000),
        },
        'index.css': { type: 'asset' },
      }),
    ).toBe(150);
  });

  it('counts multi-byte characters as bytes', () => {
    expect(
      initialJavaScriptBytes({
        'index.js': { type: 'chunk', isEntry: true, code: '…' },
      }),
    ).toBe(3);
  });
});
