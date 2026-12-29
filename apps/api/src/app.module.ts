import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { CategoryModule } from './category/category.module';
import { ClientIpThrottlerGuard, throttlerOptions } from './common/throttling';
import { DashboardModule } from './dashboard/dashboard.module';
import { validateEnv } from './config/env';
import { HealthModule } from './health/health.module';
import { LineModule } from './line/line.module';
import { PaymentChannelModule } from './payment-channel/payment-channel.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReceiptModule } from './receipt/receipt.module';
import { RecurringModule } from './recurring/recurring.module';
import { TransactionModule } from './transaction/transaction.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ThrottlerModule.forRoot(throttlerOptions),
    ScheduleModule.forRoot(),
    PrismaModule,
    HealthModule,
    AuthModule,
    CategoryModule,
    PaymentChannelModule,
    TransactionModule,
    RecurringModule,
    DashboardModule,
    ReceiptModule,
    LineModule,
    AdminModule,
  ],
  // ทำงานตามลำดับนี้กับทุก endpoint
  providers: [
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
