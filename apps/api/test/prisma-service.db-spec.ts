import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

test('the app connects with DATABASE_URL and closes the connection on shutdown', async () => {
  const app = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const prisma = app.get(PrismaService);
  const disconnect = jest.spyOn(prisma, '$disconnect');

  const rows = await prisma.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  expect(rows).toEqual([{ name: 'expense_test' }]);

  await app.close();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
