import type { Metadata } from 'next';
import { ImportView } from '@/components/Collection/Import/ImportView';
import { AuthedPage } from '@/components/Page';

export const metadata: Metadata = { title: 'Import cards | bindrr' };

export default async function Page() {
  return <AuthedPage>{() => <ImportView />}</AuthedPage>;
}
