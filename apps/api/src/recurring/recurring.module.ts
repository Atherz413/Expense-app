import { Module } from '@nestjs/common';
import { RecurringCron } from './recurring-cron';
import { RecurringItemController } from './recurring-item.controller';
import { RecurringItemService } from './recurring-item.service';
import { RecurringOccurrenceController } from './recurring-occurrence.controller';
import { RecurringOccurrenceService } from './recurring-occurrence.service';

@Module({
  controllers: [RecurringItemController, RecurringOccurrenceController],
  providers: [RecurringItemService, RecurringOccurrenceService, RecurringCron],
})
export class RecurringModule {}
