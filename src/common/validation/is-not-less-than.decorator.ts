import { registerDecorator, ValidationArguments } from 'class-validator';

/**
 * Cross-field check for ranges: passes when either bound is missing,
 * otherwise requires `compare(value, otherValue) >= 0`.
 */
export function IsNotLessThan<T>(
  otherProperty: string,
  compare: (value: T, other: T) => number,
): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isNotLessThan',
      target: target.constructor,
      propertyName: String(propertyName),
      constraints: [otherProperty],
      options: { message: `$property must not be less than ${otherProperty}` },
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const other = (args.object as Record<string, unknown>)[otherProperty];
          return value == null || other == null || compare(value as T, other as T) >= 0;
        },
      },
    });
}
