import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { AccountsController } from './accounts.controller';
import { AccountsRepository } from './accounts.repository';
import { AccountsService } from './accounts.service';
import { CustomerAccountsController } from './customer-accounts.controller';

@Module({
  imports: [CustomersModule],
  controllers: [CustomerAccountsController, AccountsController],
  providers: [AccountsService, AccountsRepository],
  exports: [AccountsService],
})
export class AccountsModule {}
