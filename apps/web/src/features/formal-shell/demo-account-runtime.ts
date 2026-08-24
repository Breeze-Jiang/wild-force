'use client';

import { createAuthService } from '@wild-force/auth/service';
import { createInMemoryAuthRepositories } from '@wild-force/auth/repository';
import { createHistoryService } from '@wild-force/history/service';
import { createInMemoryHistoryRepositories } from '@wild-force/history/repository';
import { createFeedbackService } from '@wild-force/feedback/service';
import {
  createInMemoryFeedbackRepositories,
  type FeedbackRecord,
} from '@wild-force/feedback/repository';
import type { FeedbackSubmission } from '@wild-force/contracts/feedback';
import {
  buildHistoryExport,
  type HistoryExportArtifact,
} from '@wild-force/history/export';
import {
  createFormalSessionRuntime,
  type FormalSessionRuntime,
  type FormalSessionSnapshot,
} from './formal-session-runtime';
import type { ConversationTurn } from '@wild-force/contracts/history';

const DEMO_IDENTIFIER = 'demo@wildforce.local';
const DEMO_ACCOUNT_ID = 'account-demo';
const DEMO_SESSION_ID = 'session-demo';
const DEMO_TOKEN = 'token-demo';

const runtime: FormalSessionRuntime = createFormalSessionRuntime({
  auth: createAuthService(
    createInMemoryAuthRepositories({
      allowlistedIdentifiers: [DEMO_IDENTIFIER],
    }),
  ),
  history: createHistoryService(createInMemoryHistoryRepositories()),
});
const feedbackRepositories = createInMemoryFeedbackRepositories();
const feedbackService = createFeedbackService(feedbackRepositories);

let ensurePromise: Promise<FormalSessionSnapshot> | null = null;

function now(): string {
  return new Date().toISOString();
}

async function initializeDemoAccountSession(): Promise<FormalSessionSnapshot> {
  const snapshot = await runtime.signIn({
    accountId: DEMO_ACCOUNT_ID,
    identifier: DEMO_IDENTIFIER,
    tokenDigest: DEMO_TOKEN,
    sessionId: DEMO_SESSION_ID,
    now: now(),
  });
  if (snapshot.status === 'account' && snapshot.conversations.length === 0) {
    await runtime.createConversation({
      conversationId: 'conversation-demo',
      title: '新手训练频率',
      createdAt: now(),
    });
  }
  return runtime.getState();
}

export async function ensureDemoAccountSession(): Promise<FormalSessionSnapshot> {
  if (!ensurePromise) {
    const pending = initializeDemoAccountSession().catch(async (error) => {
      // A prior browser/test context can leave the process-local demo session
      // with a stale repository record. Reset that state once and retry so a
      // fresh demo entry is deterministic without masking real failures.
      runtime.signOut();
      const snapshot = await initializeDemoAccountSession();
      if (snapshot.status !== 'account') throw error;
      return snapshot;
    });
    const tracked: Promise<FormalSessionSnapshot> = pending.catch((error) => {
      if (ensurePromise === tracked) ensurePromise = null;
      throw error;
    });
    ensurePromise = tracked;
  }
  return ensurePromise;
}

export function signOutDemoAccount(): FormalSessionSnapshot {
  ensurePromise = null;
  return runtime.signOut();
}

export function getDemoAccountSnapshot(): FormalSessionSnapshot {
  return runtime.getState();
}

export async function createDemoConversation(input: {
  conversationId: string;
  title: string;
  createdAt: string;
}): Promise<FormalSessionSnapshot> {
  await runtime.createConversation(input);
  return runtime.getState();
}

export async function appendDemoConversationTurn(input: {
  conversationId: string;
  turn: ConversationTurn;
  updatedAt: string;
}): Promise<FormalSessionSnapshot> {
  await runtime.appendTurn(input);
  return runtime.getState();
}

export async function renameDemoConversation(input: {
  conversationId: string;
  title: string;
  updatedAt: string;
}): Promise<FormalSessionSnapshot> {
  await runtime.renameConversation(input);
  return runtime.getState();
}

export async function removeDemoConversation(input: {
  conversationId: string;
  deletedAt: string;
}): Promise<FormalSessionSnapshot> {
  await runtime.removeConversation(input);
  return runtime.getState();
}

export async function exportDemoAccountHistory(input: {
  exportedAt?: string;
} = {}): Promise<HistoryExportArtifact> {
  const snapshot = runtime.getState();
  const actor = snapshot.status === 'account' ? snapshot.actor : { kind: 'guest' as const };
  return buildHistoryExport({
    actor,
    conversations: snapshot.status === 'account' ? snapshot.conversations : [],
    exportedAt: input.exportedAt ?? now(),
  });
}

export async function submitDemoFeedback(
  submission: FeedbackSubmission,
): Promise<FeedbackRecord> {
  const snapshot = runtime.getState();
  const actor = snapshot.status === 'account' ? snapshot.actor : { kind: 'guest' as const };
  return feedbackService.submit({
    actor,
    submission,
    submittedAt: submission.submittedAt,
  });
}

export async function findDemoFeedback(
  feedbackId: string,
): Promise<FeedbackRecord | null> {
  return feedbackRepositories.feedbacks.findById(feedbackId);
}

export { runtime as demoAccountRuntime };
