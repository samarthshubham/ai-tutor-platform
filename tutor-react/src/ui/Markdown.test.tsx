import { screen } from '@testing-library/react';
import { renderWithTheme } from '../test/render';
import { Markdown } from './Markdown';
import { renderMarkdown } from './markdown';

describe('Markdown', () => {
  it('renders headings, emphasis and lists', () => {
    renderWithTheme(
      <Markdown
        source={'# Plants\n\nLeaves are **green**.\n\n- light\n- water'}
      />,
    );

    expect(
      screen.getByRole('heading', { level: 1, name: 'Plants' }),
    ).toBeInTheDocument();
    expect(screen.getByText('green').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('drops raw HTML blocks such as script tags', () => {
    const html = renderMarkdown('Before\n\n<script>alert(1)</script>\n\nAfter');

    expect(html).not.toContain('<script');
    expect(html).toContain('After');
  });

  it('removes event handler attributes from inline HTML', () => {
    const html = renderMarkdown('<img src="x" onerror="alert(1)"> text');

    expect(html).not.toContain('onerror');
  });

  it('removes javascript: links', () => {
    const html = renderMarkdown('[click](javascript:alert(1))');

    expect(html).not.toContain('javascript:');
  });

  it('keeps safe links', () => {
    renderWithTheme(<Markdown source="[Lesson](https://example.com/lesson)" />);

    expect(screen.getByRole('link', { name: 'Lesson' })).toHaveAttribute(
      'href',
      'https://example.com/lesson',
    );
  });
});
