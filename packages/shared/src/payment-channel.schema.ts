import { z } from 'zod';
import { shortNameSchema } from './text.js';

export const paymentChannelInputSchema = z.object({ name: shortNameSchema });
export type PaymentChannelInput = z.infer<typeof paymentChannelInputSchema>;

export const paymentChannelSchema = z.object({ id: z.uuid(), name: z.string() });
export type PaymentChannel = z.infer<typeof paymentChannelSchema>;
