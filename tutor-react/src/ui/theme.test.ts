import { controlHeight, fontFamily, radius, tutorTheme } from './theme';

describe('tutorTheme', () => {
  it('uses the design seeds in light and dark', () => {
    const { light, dark } = tutorTheme.colorSchemes;

    expect(light?.palette.primary.main).toBe('#4f46e5');
    expect(light?.palette.secondary.main).toBe('#0f766e');
    expect(light?.palette.background.default).toBe('#f6f7fb');
    expect(dark?.palette.primary.main).toBe('#9a9bfa');
    expect(dark?.palette.background.default).toBe('#0d0f1e');
  });

  it('applies the type scale and Inter', () => {
    const { typography } = tutorTheme;

    expect(typography.fontFamily).toBe(fontFamily);
    expect(typography.h1).toMatchObject({ fontSize: 28, fontWeight: 700 });
    expect(typography.h2).toMatchObject({ fontSize: 18, fontWeight: 600 });
    expect(typography.body1).toMatchObject({ fontSize: 14, fontWeight: 400 });
    expect(typography.button).toMatchObject({
      fontSize: 12,
      fontWeight: 600,
      textTransform: 'none',
    });
  });

  it('uses the shape scale and 44 px controls', () => {
    const overrides = tutorTheme.components;

    expect(radius).toEqual({ chip: 8, control: 12, card: 16, dialog: 20 });
    expect(tutorTheme.shape.borderRadius).toBe(12);
    expect(overrides?.MuiButton?.styleOverrides?.root).toMatchObject({
      minHeight: controlHeight,
    });
    expect(overrides?.MuiCard?.defaultProps?.variant).toBe('outlined');
    expect(overrides?.MuiDialog?.styleOverrides?.paper).toMatchObject({
      borderRadius: 20,
    });
    expect(tutorTheme.spacing(4)).toBe('calc(4 * var(--mui-spacing, 4px))');
  });
});
