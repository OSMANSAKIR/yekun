import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AccountTransactionsController } from './account-transactions.controller';
import { TransactionHistoryRepository } from './transaction-history.repository';
import { TransactionHistoryService } from './transaction-history.service';
import { TransactionsController } from './transactions.controller';
import { TransactionsRepository } from './transactions.repository';
import { TransactionsService } from './transactions.service';

@Module({
  imports: [AccountsModule],
  controllers: [TransactionsController, AccountTransactionsController],
  providers: [
    TransactionsService,
    TransactionsRepository,
    TransactionHistoryService,
    TransactionHistoryRepository,
  ],
})
export class TransactionsModule {}
