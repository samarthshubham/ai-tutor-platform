import type { UseFormRegisterReturn } from 'react-hook-form';

export function textField({ ref, ...registration }: UseFormRegisterReturn) {
  return { ...registration, inputRef: ref };
}
