import { ThemeProvider } from '@mui/material/styles';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';
import { tutorTheme } from '../ui/theme';

export function renderWithTheme(ui: ReactElement, options?: RenderOptions) {
  return render(
    <ThemeProvider theme={tutorTheme}>{ui}</ThemeProvider>,
    options,
  );
}
