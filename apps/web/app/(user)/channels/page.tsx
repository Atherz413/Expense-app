import type { Metadata } from 'next';
import { ChannelList } from '@/components/channels/channel-list';
import { PageShell } from '@/components/layout/page-shell';

export const metadata: Metadata = { title: 'ช่องทางจ่าย' };

export default function ChannelsPage() {
  return (
    <PageShell title="ช่องทางจ่าย" width="list" back={{ href: '/home', icon: 'back' }}>
      <ChannelList />
    </PageShell>
  );
}
