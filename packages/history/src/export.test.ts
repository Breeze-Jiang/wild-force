import { describe, expect, it } from 'vitest';
import type { ConversationRecord } from '@wild-force/contracts/history';
import { buildHistoryExport, HistoryExportError } from './export';

const actor = { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' };
const createdAt = '2026-08-11T10:00:00.000Z';
const exportedAt = '2026-08-11T12:00:00.000Z';

function record(
  conversationId = 'conversation-1',
  accountId = 'account-1',
  status: 'active' | 'deleted' = 'active',
): ConversationRecord {
  const updatedAt = status === 'deleted' ? '2026-08-11T10:05:00.000Z' : '2026-08-11T11:00:00.000Z';
  return {
    conversationId,
    accountId,
    title: '训练频率',
    status,
    createdAt,
    updatedAt,
    deletedAt: status === 'deleted' ? updatedAt : null,
    turns: status === 'active'
      ? [{
          turnId: 'turn-1',
          question: '新手一周练几次？',
          answerVersions: [{
            answerVersionId: 'answer-1', ordinal: 0,
            answer: '可以从每周 2–3 次开始。',
            citations: [{
              sourceId: 'source-1', institution: 'ACSM', title: 'Resistance Training Guidelines',
              url: 'https://example.com/acsm', supportedClaim: '训练频率应与恢复能力匹配。',
            }],
            outcome: 'answered',
            metadata: { modelVersion: 'demo-model-v1', knowledgeVersion: '2026-08-07.1' },
            createdAt: '2026-08-11T10:30:00.000Z',
          }],
          selectedAnswerVersionId: 'answer-1',
          createdAt: '2026-08-11T10:30:00.000Z',
        }]
      : [],
  };
}

function readU16(bytes: Uint8Array, offset: number) {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readU32(bytes: Uint8Array, offset: number) {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16) |
    ((bytes[offset + 3] ?? 0) << 24)
  ) >>> 0;
}

function readStoreZip(bytes: Uint8Array) {
  const decoder = new TextDecoder();
  const entries: Record<string, string> = {};
  let offset = 0;
  while (offset + 4 <= bytes.length && readU32(bytes, offset) === 0x04034b50) {
    const method = readU16(bytes, offset + 8);
    const compressedSize = readU32(bytes, offset + 18);
    const nameLength = readU16(bytes, offset + 26);
    const extraLength = readU16(bytes, offset + 28);
    expect(method).toBe(0);
    const nameStart = offset + 30;
    const name = decoder.decode(bytes.slice(nameStart, nameStart + nameLength));
    const dataStart = nameStart + nameLength + extraLength;
    entries[name] = decoder.decode(bytes.slice(dataStart, dataStart + compressedSize));
    offset = dataStart + compressedSize;
  }
  return entries;
}

describe('history export', () => {
  it('rejects guests before creating an archive', () => {
    expect(() => buildHistoryExport({ actor: { kind: 'guest' }, conversations: [], exportedAt }))
      .toThrowError(new HistoryExportError('unauthorized', '游客不能导出历史'));
  });

  it('rejects a conversation owned by another account', () => {
    expect(() => buildHistoryExport({ actor, conversations: [record('conversation-2', 'account-2')], exportedAt }))
      .toThrowError(expect.objectContaining({ code: 'unauthorized' }));
  });

  it('omits deleted conversations and exports empty history safely', () => {
    const artifact = buildHistoryExport({ actor, conversations: [record('conversation-deleted', 'account-1', 'deleted')], exportedAt });
    expect(JSON.parse(artifact.json).conversations).toEqual([]);
    expect(artifact.markdown).toContain('暂无可导出的会话');
    expect(readStoreZip(artifact.bytes)).toMatchObject({
      'wild-force-history.json': artifact.json,
      'wild-force-history.md': artifact.markdown,
    });
  });

  it('creates deterministic JSON and readable Markdown entries', () => {
    const artifact = buildHistoryExport({ actor, conversations: [record()], exportedAt });
    const document = JSON.parse(artifact.json);
    expect(document).toMatchObject({
      format: 'wild-force-history',
      formatVersion: 1,
      accountId: 'account-1',
      exportedAt,
    });
    expect(artifact.filename).toBe('wild-force-history-2026-08-11.zip');
    expect(artifact.markdown).toContain('## 训练频率');
    expect(artifact.markdown).toContain('https://example.com/acsm');
    expect(readStoreZip(artifact.bytes)['wild-force-history.json']).toBe(artifact.json);
  });
});
