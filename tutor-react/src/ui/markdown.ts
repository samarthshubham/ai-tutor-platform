import DOMPurify from 'dompurify';
import { Marked } from 'marked';

const parser = new Marked({ async: false, renderer: { html: () => '' } });

export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(parser.parse(source, { async: false }));
}
