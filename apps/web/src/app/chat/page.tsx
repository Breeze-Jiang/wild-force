import type { Metadata } from 'next';
import { ChatWelcome } from '../../features/formal-shell/chat-welcome';
import { parseIdentityMode } from '../../features/formal-shell/contracts';

export const metadata: Metadata = {
  title: '阿野对话',
};

type ChatPageProps = {
  searchParams: Promise<{
    identity?: string | string[];
    demo?: string | string[];
  }>;
};

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const { demo, identity } = await searchParams;
  return (
    <ChatWelcome
      identity={parseIdentityMode(identity)}
      failFirstRequest={demo === 'failure'}
    />
  );
}
