import {
  conversationRecordSchema,
  type ConversationRecord,
} from '@wild-force/contracts/history';
import type { HistoryActor } from './service';

export type HistoryExportErrorCode = 'unauthorized' | 'invalid-history';

export class HistoryExportError extends Error {
  readonly code: HistoryExportErrorCode;

  constructor(code: HistoryExportErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'HistoryExportError';
    this.code = code;
  }
}

export type HistoryExportDocument = {
  format: 'wild-force-history';
  formatVersion: 1;
  accountId: string;
  exportedAt: string;
  conversations: readonly ConversationRecord[];
};

export type HistoryExportArtifact = {
  filename: string;
  mimeType: 'application/zip';
  bytes: Uint8Array;
  json: string;
  markdown: string;
};

const MAX_CONVERSATIONS = 100;
const MAX_TURNS = 10_000;
const ZIP_LOCAL_FILE_HEADER = 0x04034b50;
const ZIP_CENTRAL_DIRECTORY_HEADER = 0x02014b50;
const ZIP_END_OF_CENTRAL_DIRECTORY = 0x06054b50;

function invalid(message: string, cause?: unknown): never {
  throw new HistoryExportError('invalid-history', message, cause ? { cause } : undefined);
}

function assertIsoTimestamp(value: string, label: string) {
  if (!Number.isFinite(Date.parse(value))) invalid(`${label} 时间无效`);
}

function cloneConversation(value: ConversationRecord): ConversationRecord {
  return {
    ...value,
    turns: value.turns.map((turn) => ({
      ...turn,
      answerVersions: turn.answerVersions.map((version) => ({
        ...version,
        citations: version.citations.map((citation) => ({ ...citation })),
        ...(version.metadata ? { metadata: { ...version.metadata } } : {}),
      })),
    })),
  };
}

function escapeMarkdown(value: string) {
  return value.replace(/[\\`*_{}[\]()#+.!|>~-]/g, '\\$&');
}

function buildMarkdown(document: HistoryExportDocument) {
  const lines = [
    '# 野性力量历史导出',
    '',
    `导出时间：${document.exportedAt}`,
    `会话数量：${document.conversations.length}`,
    '',
    '> 本文件由野性力量生成，仅包含当前账号可见的会话内容。',
    '',
  ];

  if (document.conversations.length === 0) {
    lines.push('暂无可导出的会话。', '');
    return lines.join('\n');
  }

  for (const conversation of document.conversations) {
    lines.push(
      `## ${escapeMarkdown(conversation.title)}`,
      '',
      `- 创建时间：${conversation.createdAt}`,
      `- 更新时间：${conversation.updatedAt}`,
      `- 问答轮数：${conversation.turns.length}`,
      '',
    );
    if (conversation.turns.length === 0) {
      lines.push('暂无问答内容。', '');
      continue;
    }
    conversation.turns.forEach((turn, index) => {
      const selected = turn.answerVersions.find(
        (version) => version.answerVersionId === turn.selectedAnswerVersionId,
      )!;
      lines.push(
        `### ${index + 1}. ${escapeMarkdown(turn.question)}`,
        '',
        selected.answer,
        '',
        `回答结果：${selected.outcome}`,
      );
      if (selected.metadata) {
        lines.push(
          `资料版本：${selected.metadata.knowledgeVersion}`,
          `模型版本：${selected.metadata.modelVersion}`,
        );
      }
      if (selected.citations.length > 0) {
        lines.push('', '来源：');
        for (const citation of selected.citations) {
          lines.push(
            `- [${escapeMarkdown(citation.title)}](${citation.url}) · ${escapeMarkdown(citation.institution)}`,
          );
        }
      }
      lines.push('');
    });
  }
  return lines.join('\n');
}

function writeU16(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
}

function writeU32(target: Uint8Array, offset: number, value: number) {
  target[offset] = value & 0xff;
  target[offset + 1] = (value >>> 8) & 0xff;
  target[offset + 2] = (value >>> 16) & 0xff;
  target[offset + 3] = (value >>> 24) & 0xff;
}

function crc32(bytes: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    }
  }
  return (value ^ 0xffffffff) >>> 0;
}

function concat(parts: readonly Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function zipStore(entries: readonly { name: string; bytes: Uint8Array }[]) {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const checksum = crc32(entry.bytes);
    const local = new Uint8Array(30 + name.length + entry.bytes.length);
    writeU32(local, 0, ZIP_LOCAL_FILE_HEADER);
    writeU16(local, 4, 20);
    writeU16(local, 6, 0);
    writeU16(local, 8, 0);
    writeU16(local, 10, 0);
    writeU16(local, 12, 0);
    writeU32(local, 14, checksum);
    writeU32(local, 18, entry.bytes.length);
    writeU32(local, 22, entry.bytes.length);
    writeU16(local, 26, name.length);
    writeU16(local, 28, 0);
    local.set(name, 30);
    local.set(entry.bytes, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    writeU32(central, 0, ZIP_CENTRAL_DIRECTORY_HEADER);
    writeU16(central, 4, 20);
    writeU16(central, 6, 20);
    writeU16(central, 8, 0);
    writeU16(central, 10, 0);
    writeU16(central, 12, 0);
    writeU16(central, 14, 0);
    writeU32(central, 16, checksum);
    writeU32(central, 20, entry.bytes.length);
    writeU32(central, 24, entry.bytes.length);
    writeU16(central, 28, name.length);
    writeU16(central, 30, 0);
    writeU16(central, 32, 0);
    writeU16(central, 34, 0);
    writeU16(central, 36, 0);
    writeU32(central, 38, 0);
    writeU32(central, 42, offset);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length;
  }

  const centralDirectory = concat(centrals);
  const localFiles = concat(locals);
  const end = new Uint8Array(22);
  writeU32(end, 0, ZIP_END_OF_CENTRAL_DIRECTORY);
  writeU16(end, 4, 0);
  writeU16(end, 6, 0);
  writeU16(end, 8, entries.length);
  writeU16(end, 10, entries.length);
  writeU32(end, 12, centralDirectory.length);
  writeU32(end, 16, localFiles.length);
  writeU16(end, 20, 0);
  return concat([localFiles, centralDirectory, end]);
}

export function buildHistoryExport(input: {
  actor: HistoryActor;
  conversations: readonly ConversationRecord[];
  exportedAt: string;
}): HistoryExportArtifact {
  if (
    input.actor.kind !== 'account' ||
    !input.actor.accountId ||
    !input.actor.sessionId
  ) {
    throw new HistoryExportError('unauthorized', '游客不能导出历史');
  }
  assertIsoTimestamp(input.exportedAt, '导出');
  if (input.conversations.length > MAX_CONVERSATIONS) {
    invalid('可导出的会话数量超出上限');
  }

  const conversations: ConversationRecord[] = [];
  let turnCount = 0;
  for (const candidate of input.conversations) {
    let record: ConversationRecord;
    try {
      record = conversationRecordSchema.parse(candidate);
    } catch (cause) {
      invalid('历史记录内容无法验证', cause);
    }
    if (record.accountId !== input.actor.accountId) {
      throw new HistoryExportError('unauthorized', '账号无权导出该会话');
    }
    if (record.status === 'deleted') continue;
    turnCount += record.turns.length;
    if (turnCount > MAX_TURNS) invalid('可导出的问答轮次超出上限');
    conversations.push(cloneConversation(record));
  }

  conversations.sort(
    (left, right) =>
      Date.parse(right.updatedAt) - Date.parse(left.updatedAt) ||
      left.conversationId.localeCompare(right.conversationId),
  );
  const document: HistoryExportDocument = {
    format: 'wild-force-history',
    formatVersion: 1,
    accountId: input.actor.accountId,
    exportedAt: input.exportedAt,
    conversations,
  };
  const json = `${JSON.stringify(document, null, 2)}\n`;
  const markdown = buildMarkdown(document);
  const encoder = new TextEncoder();
  const bytes = zipStore([
    { name: 'wild-force-history.json', bytes: encoder.encode(json) },
    { name: 'wild-force-history.md', bytes: encoder.encode(markdown) },
  ]);
  const date = input.exportedAt.slice(0, 10);
  return {
    filename: `wild-force-history-${date}.zip`,
    mimeType: 'application/zip',
    bytes,
    json,
    markdown,
  };
}
