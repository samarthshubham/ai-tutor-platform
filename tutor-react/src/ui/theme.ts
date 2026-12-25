import { createTheme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface CssThemeVariables {
    enabled: true;
  }
}

export const radius = { chip: 8, control: 12, card: 16, dialog: 20 } as const;
export const controlHeight = 44;
export const fontFamily = 'Inter, sans-serif';

export const tutorTheme = createTheme({
  cssVariables: { colorSchemeSelector: 'media' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#4f46e5', contrastText: '#ffffff' },
        secondary: { main: '#0f766e', contrastText: '#ffffff' },
        background: { default: '#f6f7fb', paper: '#ffffff' },
        text: { primary: '#14162b', secondary: '#585d78' },
        divider: '#e2e4ef',
      },
    },
    dark: {
      palette: {
        primary: { main: '#9a9bfa', contrastText: '#0d0f1e' },
        secondary: { main: '#5cd6c6', contrastText: '#0d0f1e' },
        background: { default: '#0d0f1e', paper: '#151830' },
        text: { primary: '#eceefb', secondary: '#a3a8c7' },
        divider: '#2b3150',
      },
    },
  },
  shape: { borderRadius: radius.control },
  spacing: 4,
  typography: {
    fontFamily,
    h1: { fontSize: 28, lineHeight: '36px', fontWeight: 700 },
    h2: { fontSize: 18, lineHeight: '24px', fontWeight: 600 },
    body1: { fontSize: 14, lineHeight: '20px', fontWeight: 400 },
    body2: { fontSize: 14, lineHeight: '20px', fontWeight: 400 },
    button: {
      fontSize: 12,
      lineHeight: '16px',
      fontWeight: 600,
      textTransform: 'none',
    },
    caption: { fontSize: 12, lineHeight: '16px', fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { minHeight: controlHeight, borderRadius: radius.control },
      },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: radius.card } },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: radius.chip, height: 24 } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: radius.dialog } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { minHeight: controlHeight, borderRadius: radius.control },
      },
    },
  },
});
