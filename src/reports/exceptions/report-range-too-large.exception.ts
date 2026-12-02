import { HttpStatus } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';

export class ReportRangeTooLargeException extends DomainException {
  constructor(periods: number, max: number) {
    super(
      'REPORT_RANGE_TOO_LARGE',
      `The range spans ${periods} periods; at most ${max} fit in one report. Narrow the range or use a longer period.`,
      HttpStatus.BAD_REQUEST,
    );
  }
}
