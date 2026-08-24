import type { Metadata } from 'next';
import { ModelSettingsPage } from '../../../../features/formal-shell/model-settings-page';

export const metadata: Metadata = { title: '模型配置 · 野性力量' };

type ModelSettingsRouteProps = {
  searchParams: Promise<{ identity?: string | string[] }>;
};

export default async function ModelSettingsRoute({ searchParams }: ModelSettingsRouteProps) {
  const { identity } = await searchParams;
  return <ModelSettingsPage identity={identity === 'account' ? 'account' : 'guest'} />;
}
