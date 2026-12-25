import Box from '@mui/material/Box';
import { renderMarkdown } from './markdown';

export function Markdown({ source }: { source: string }) {
  return (
    <Box
      className="markdown"
      sx={{ overflowWrap: 'anywhere', overflowX: 'auto' }}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(source) }}
    />
  );
}
