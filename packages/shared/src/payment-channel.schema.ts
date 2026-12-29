import { z } from 'zod';
import { responseIdSchema } from './id.js';
import { shortNameSchema } from './text.js';

export const paymentChannelInputSchema = z.object({
  name: shortNameSchema.meta({ example: 'KBank' }),
});
export type PaymentChannelInput = z.infer<typeof paymentChannelInputSchema>;

export const paymentChannelSchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'KBank' }),
});
export type PaymentChannel = z.infer<typeof paymentChannelSchema>;
