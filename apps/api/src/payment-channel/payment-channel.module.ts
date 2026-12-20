import { Module } from '@nestjs/common';
import { PaymentChannelController } from './payment-channel.controller';
import { PaymentChannelService } from './payment-channel.service';

@Module({ controllers: [PaymentChannelController], providers: [PaymentChannelService] })
export class PaymentChannelModule {}
