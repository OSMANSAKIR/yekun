import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AccountMovementRow,
  CurrencyFlowRow,
  FailureReasonRow,
  PeriodFlowRow,
  PeriodicQuery,
  ReconciliationRow,
  ReportRange,
  StatusCountsRow,
} from './report.types';

/**
 * Money in = deposits, money out = withdrawals: transfers move money inside the system,
 * so they are reported as volume. COUNT is cast to int because bigint is not JSON-serializable.
 */
const FLOW_METRICS = Prisma.sql`
  COALESCE(SUM(amount) FILTER (WHERE type = 'DEPOSIT'), 0)    AS "totalIn",
  COALESCE(SUM(amount) FILTER (WHERE type = 'WITHDRAWAL'), 0) AS "totalOut",
  COALESCE(SUM(amount) FILTER (WHERE type = 'TRANSFER'), 0)   AS "transferVolume",
  (COUNT(*) FILTER (WHERE type = 'DEPOSIT'))::int    AS "depositCount",
  (COUNT(*) FILTER (WHERE type = 'WITHDRAWAL'))::int AS "withdrawalCount",
  (COUNT(*) FILTER (WHERE type = 'TRANSFER'))::int   AS "transferCount"`;

/** Half-open [from, to); a missing bound means unbounded. Served by the created_at index. */
const inRange = (column: Prisma.Sql, range: ReportRange) => Prisma.sql`
  ${column} >= COALESCE(${range.from ?? null}::timestamptz, '-infinity')
  AND ${column} < COALESCE(${range.to ?? null}::timestamptz, 'infinity')`;

const createdAt = Prisma.sql`created_at`;

/**
 * First and last period start of a periodic report, as wall-clock times of the report's time zone. An open
 * start falls back to the first successful transaction, an open end to now; `to` itself is exclusive.
 */
const periodBounds = ({ unit, timezone, range }: PeriodicQuery) => Prisma.sql`
  SELECT date_trunc(${unit}, COALESCE(${range.from ?? null}::timestamptz, MIN(created_at)) AT TIME ZONE ${timezone}) AS first,
         date_trunc(${unit}, (COALESCE(${range.to ?? null}::timestamptz, now()) - interval '1 microsecond') AT TIME ZONE ${timezone}) AS last
  FROM transactions
  WHERE status = 'SUCCESS'`;

const periodStep = (unit: PeriodicQuery['unit']) => Prisma.sql`('1 ' || ${unit})::interval`;

/** A ledger line's effect on its account's balance. */
const SIGNED_AMOUNT = Prisma.sql`CASE direction WHEN 'CREDIT' THEN amount ELSE -amount END`;

@Injectable()
export class ReportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  summary(range: ReportRange): Promise<CurrencyFlowRow[]> {
    return this.prisma.$queryRaw<CurrencyFlowRow[]>`
      SELECT currency, ${FLOW_METRICS}
      FROM transactions
      WHERE status = 'SUCCESS' AND ${inRange(createdAt, range)}
      GROUP BY currency
      ORDER BY currency`;
  }

  async countPeriods(query: PeriodicQuery): Promise<number> {
    const [{ periods }] = await this.prisma.$queryRaw<{ periods: number }[]>`
      WITH bounds AS (${periodBounds(query)})
      SELECT count(*)::int AS periods
      FROM bounds, generate_series(bounds.first, bounds.last, ${periodStep(query.unit)})`;
    return periods;
  }

  /**
   * Every period × currency combination, empty periods included as zeros (generate_series), so clients get
   * a continuous series. Periods are calendar days, ISO weeks (Monday) or months of the report's time zone;
   * periodStart is the instant that period begins (e.g. 21:00 UTC for an Istanbul day). Currencies are
   * those with a successful transaction in the range.
   */
  periodic(query: PeriodicQuery): Promise<PeriodFlowRow[]> {
    const { unit, timezone, range } = query;
    return this.prisma.$queryRaw<PeriodFlowRow[]>`
      WITH bounds AS (${periodBounds(query)}),
      periods AS (
        SELECT generate_series(bounds.first, bounds.last, ${periodStep(unit)}) AS local_start FROM bounds
      ),
      flows AS (
        SELECT date_trunc(${unit}, created_at AT TIME ZONE ${timezone}) AS local_start, currency, ${FLOW_METRICS}
        FROM transactions
        WHERE status = 'SUCCESS' AND ${inRange(createdAt, range)}
        GROUP BY 1, 2
      ),
      currencies AS (SELECT DISTINCT currency FROM flows)
      SELECT p.local_start AT TIME ZONE ${timezone} AS "periodStart",
             c.currency,
             COALESCE(f."totalIn", 0) AS "totalIn",
             COALESCE(f."totalOut", 0) AS "totalOut",
             COALESCE(f."transferVolume", 0) AS "transferVolume",
             COALESCE(f."depositCount", 0) AS "depositCount",
             COALESCE(f."withdrawalCount", 0) AS "withdrawalCount",
             COALESCE(f."transferCount", 0) AS "transferCount"
      FROM periods p
      CROSS JOIN currencies c
      LEFT JOIN flows f ON f.local_start = p.local_start AND f.currency = c.currency
      ORDER BY 1, 2`;
  }

  /**
   * Built from the ledger. The opening balance is the sum of all earlier lines rather than the
   * balance_after of the "last" line, which would depend on ordering ties between timestamps.
   */
  async accountMovement(accountId: string, range: ReportRange): Promise<AccountMovementRow> {
    const [row] = await this.prisma.$queryRaw<AccountMovementRow[]>`
      SELECT
        COALESCE(SUM(${SIGNED_AMOUNT}) FILTER (
          WHERE created_at < COALESCE(${range.from ?? null}::timestamptz, '-infinity')), 0) AS "openingBalance",
        COALESCE(SUM(amount) FILTER (WHERE direction = 'CREDIT' AND ${inRange(createdAt, range)}), 0) AS "totalIn",
        COALESCE(SUM(amount) FILTER (WHERE direction = 'DEBIT' AND ${inRange(createdAt, range)}), 0) AS "totalOut",
        (COUNT(*) FILTER (WHERE direction = 'CREDIT' AND ${inRange(createdAt, range)}))::int AS "creditCount",
        (COUNT(*) FILTER (WHERE direction = 'DEBIT' AND ${inRange(createdAt, range)}))::int AS "debitCount"
      FROM ledger_entries
      WHERE account_id = ${accountId}::uuid
        AND created_at < COALESCE(${range.to ?? null}::timestamptz, 'infinity')`;
    return row;
  }

  /**
   * Stored balances against the ledger, per currency, in one statement: a single snapshot, so a
   * transfer committing meanwhile is either fully counted or not at all. Comparing every account
   * (mismatchedAccounts) also catches errors that cancel each other out in the currency total.
   */
  reconciliation(): Promise<ReconciliationRow[]> {
    return this.prisma.$queryRaw<ReconciliationRow[]>`
      SELECT a.currency,
             SUM(a.balance) AS "totalBalance",
             COALESCE(SUM(l.balance), 0) AS "ledgerBalance",
             SUM(a.balance) - COALESCE(SUM(l.balance), 0) AS difference,
             (COUNT(*) FILTER (WHERE a.balance <> COALESCE(l.balance, 0)))::int AS "mismatchedAccounts",
             (COUNT(*) FILTER (WHERE a.status = 'ACTIVE'))::int AS "activeAccounts",
             (COUNT(*) FILTER (WHERE a.status = 'PASSIVE'))::int AS "passiveAccounts"
      FROM accounts a
      LEFT JOIN (
        SELECT account_id, SUM(${SIGNED_AMOUNT}) AS balance
        FROM ledger_entries
        GROUP BY account_id
      ) l ON l.account_id = a.id
      GROUP BY a.currency
      ORDER BY a.currency`;
  }

  async statusStatistics(
    range: ReportRange,
  ): Promise<{ byType: StatusCountsRow[]; failureReasons: FailureReasonRow[] }> {
    const [byType, failureReasons] = await this.prisma.$transaction([
      this.prisma.$queryRaw<StatusCountsRow[]>`
        SELECT type,
               (COUNT(*) FILTER (WHERE status = 'SUCCESS'))::int AS success,
               (COUNT(*) FILTER (WHERE status = 'FAILED'))::int  AS failed,
               (COUNT(*) FILTER (WHERE status = 'PENDING'))::int AS pending
        FROM transactions
        WHERE ${inRange(createdAt, range)}
        GROUP BY type
        ORDER BY type`,
      this.prisma.$queryRaw<FailureReasonRow[]>`
        SELECT failure_reason AS "failureReason", COUNT(*)::int AS count
        FROM transactions
        WHERE status = 'FAILED' AND ${inRange(createdAt, range)}
        GROUP BY failure_reason
        ORDER BY count DESC, failure_reason`,
    ]);
    return { byType, failureReasons };
  }
}
