import { expect, it } from 'vitest';
import { emptyLocalDatabase } from '../../scripts/reset-database';

it.each([
  'postgresql://owner:pw@db.example.test:5432/icf_dev',
  'postgresql://owner:pw@localhost:5432/icf_production',
])('refuses to erase %s', async (url) => {
  await expect(emptyLocalDatabase(url)).rejects.toThrow('Only a local database');
});
