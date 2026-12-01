import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IsMoneyAmount } from './is-money-amount.decorator';

class AmountHolder {
  @IsMoneyAmount()
  amount!: unknown;
}

const isValid = (amount: unknown) =>
  validateSync(plainToInstance(AmountHolder, { amount })).length === 0;

describe('IsMoneyAmount', () => {
  it.each(['1', '0.0001', '250.50', '999999999999999.9999'])('accepts %s', (amount) => {
    expect(isValid(amount)).toBe(true);
  });

  it.each([
    ['zero', '0'],
    ['zero with decimals', '0.0000'],
    ['negative', '-5'],
    ['more than 4 fractional digits', '1.00001'],
    ['more than 15 integer digits', '1000000000000000'],
    ['exponent notation', '1e3'],
    ['a JSON number', 100],
    ['an empty string', ''],
  ])('rejects %s', (_case, amount) => {
    expect(isValid(amount)).toBe(false);
  });
});
