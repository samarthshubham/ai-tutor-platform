import { ValidatorFn } from '@angular/forms';

export function integerRange(min: number, max: number): ValidatorFn {
  return ({ value }) =>
    Number.isInteger(value) && value >= min && value <= max
      ? null
      : { range: true };
}
