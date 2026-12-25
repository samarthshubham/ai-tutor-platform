import Box from '@mui/material/Box';

export function SymbolIcon({ name }: { name: string }) {
  return (
    <Box
      component="span"
      className="material-symbols-outlined"
      data-symbol={name}
      aria-hidden="true"
      sx={{ '&::before': { content: 'attr(data-symbol)' } }}
    />
  );
}
