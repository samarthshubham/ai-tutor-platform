import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { Page } from '../api/models';

interface PaginationProps {
  page: Page<unknown>;
  onNavigate: (page: number) => void;
}

export function Pagination({ page, onNavigate }: PaginationProps) {
  if (page.totalPages <= 1 && page.page === 0) {
    return null;
  }
  return (
    <Box
      component="nav"
      aria-label="Pagination"
      sx={{ display: 'flex', alignItems: 'center', gap: 3, mt: 4 }}
    >
      <Button
        disabled={page.page === 0}
        onClick={() => onNavigate(page.page - 1)}
      >
        Previous page
      </Button>
      <span>
        Page {page.page + 1} of {page.totalPages}
      </span>
      <Button
        disabled={page.page + 1 >= page.totalPages}
        onClick={() => onNavigate(page.page + 1)}
      >
        Next page
      </Button>
    </Box>
  );
}
