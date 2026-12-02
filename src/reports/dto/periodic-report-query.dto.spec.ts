// Decorator metadata is normally loaded by Nest; this spec builds the DTO without it.
import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PeriodicReportQueryDto } from './periodic-report-query.dto';

const parse = (query: Record<string, string>) => {
  const dto = plainToInstance(PeriodicReportQueryDto, query);
  return { dto, violations: validateSync(dto).map((error) => error.property) };
};

describe('PeriodicReportQueryDto', () => {
  it('defaults to UTC, so existing clients keep their buckets', () => {
    const { dto, violations } = parse({ period: 'daily' });

    expect(violations).toEqual([]);
    expect(dto.timezone).toBe('UTC');
  });

  it.each(['UTC', 'Europe/Istanbul'])('accepts the whitelisted time zone %s', (timezone) => {
    expect(parse({ period: 'weekly', timezone }).violations).toEqual([]);
  });

  it.each(['Europe/Berlin', 'utc', "UTC'; DROP TABLE transactions; --", '+03:00'])(
    'rejects any other time zone: %s',
    (timezone) => {
      expect(parse({ period: 'weekly', timezone }).violations).toEqual(['timezone']);
    },
  );
});
