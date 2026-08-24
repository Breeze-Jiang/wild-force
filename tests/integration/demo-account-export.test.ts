import { beforeEach, describe, expect, it } from 'vitest';
import {
  ensureDemoAccountSession,
  exportDemoAccountHistory,
  getDemoAccountSnapshot,
  removeDemoConversation,
  signOutDemoAccount,
} from '../../apps/web/src/features/formal-shell/demo-account-runtime';

const exportedAt = '2026-08-11T02:00:00.000Z';

describe('demo account history export adapter', () => {
  beforeEach(() => {
    signOutDemoAccount();
  });

  it('exports only the active account history', async () => {
    await ensureDemoAccountSession();
    const artifact = await exportDemoAccountHistory({ exportedAt });
    const document = JSON.parse(artifact.json);
    expect(artifact.filename).toBe('wild-force-history-2026-08-11.zip');
    expect(document.accountId).toBe('account-demo');
    expect(document.conversations).toHaveLength(1);
    expect(document.conversations[0].conversationId).toBe('conversation-demo');
  });

  it('rejects guest export without producing an artifact', async () => {
    await expect(exportDemoAccountHistory({ exportedAt })).rejects.toMatchObject({
      code: 'unauthorized',
    });
  });

  it('omits a conversation immediately after the account deletes it', async () => {
    const snapshot = await ensureDemoAccountSession();
    expect(snapshot.status).toBe('account');
    if (snapshot.status !== 'account') return;
    const conversation = snapshot.conversations[0];
    expect(conversation).toBeDefined();
    if (!conversation) return;
    const deletedAt = new Date(Date.parse(conversation.updatedAt) + 60_000).toISOString();
    await removeDemoConversation({
      conversationId: conversation.conversationId,
      deletedAt,
    });
    const artifact = await exportDemoAccountHistory({ exportedAt });
    expect(JSON.parse(artifact.json).conversations).toEqual([]);
    expect(getDemoAccountSnapshot()).toMatchObject({ status: 'account', conversations: [] });
  });
});
