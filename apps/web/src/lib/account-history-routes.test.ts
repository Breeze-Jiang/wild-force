import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runtime: { status: 'disabled' as const },
  list: vi.fn(async () => new Response('list')),
  create: vi.fn(async () => new Response('create')),
  rename: vi.fn(async () => new Response('rename')),
  remove: vi.fn(async () => new Response(null, { status: 204 })),
  append: vi.fn(async () => new Response('append')),
  appendVersion: vi.fn(async () => new Response('append-version')),
  selectVersion: vi.fn(async () => new Response('select-version')),
}));

vi.mock('./account-history-route-runtime', () => ({
  getAccountHistoryRouteRuntime: () => mocks.runtime,
}));

vi.mock('./account-history-runtime', () => ({
  handleAccountHistoryList: mocks.list,
  handleAccountHistoryCreate: mocks.create,
  handleAccountHistoryRename: mocks.rename,
  handleAccountHistoryDelete: mocks.remove,
  handleAccountHistoryAppendTurn: mocks.append,
  handleAccountHistoryAppendVersion: mocks.appendVersion,
  handleAccountHistorySelectVersion: mocks.selectVersion,
}));

import * as collectionRoute from '../app/api/history/route';
import * as resourceRoute from '../app/api/history/[conversationId]/route';
import * as turnsRoute from '../app/api/history/[conversationId]/turns/route';
import * as versionsRoute from '../app/api/history/[conversationId]/turns/[turnId]/versions/route';
import * as selectionRoute from '../app/api/history/[conversationId]/turns/[turnId]/selection/route';

describe('account history route adapters', () => {
  beforeEach(() => vi.clearAllMocks());

  it('keeps collection GET and delegates collection POST', async () => {
    const getRequest = new Request('http://localhost:3000/api/history');
    const postRequest = new Request('http://localhost:3000/api/history', {
      method: 'POST',
    });

    await expect(collectionRoute.GET(getRequest)).resolves.toHaveProperty('status', 200);
    await expect(collectionRoute.POST(postRequest)).resolves.toHaveProperty('status', 200);
    expect(mocks.list).toHaveBeenCalledWith(getRequest, mocks.runtime);
    expect(mocks.create).toHaveBeenCalledWith(postRequest, mocks.runtime);
  });

  it('passes conversation and turn params to answer-version handlers', async () => {
    const post = new Request('http://localhost/api/history/conversation-1/turns/turn-1/versions', { method: 'POST' });
    const patch = new Request('http://localhost/api/history/conversation-1/turns/turn-1/selection', { method: 'PATCH' });
    const context = { params: Promise.resolve({ conversationId: 'conversation-1', turnId: 'turn-1' }) };
    await versionsRoute.POST(post, context);
    await selectionRoute.PATCH(patch, context);
    expect(mocks.appendVersion).toHaveBeenCalledWith(post, 'conversation-1', 'turn-1', mocks.runtime);
    expect(mocks.selectVersion).toHaveBeenCalledWith(patch, 'conversation-1', 'turn-1', mocks.runtime);
  });

  it('passes decoded resource params to PATCH and DELETE handlers', async () => {
    const patchRequest = new Request('http://localhost:3000/api/history/conversation-1', {
      method: 'PATCH',
    });
    const deleteRequest = new Request('http://localhost:3000/api/history/conversation-1', {
      method: 'DELETE',
    });
    const context = { params: Promise.resolve({ conversationId: 'conversation-1' }) };

    await resourceRoute.PATCH(patchRequest, context);
    await resourceRoute.DELETE(deleteRequest, context);
    expect(mocks.rename).toHaveBeenCalledWith(
      patchRequest,
      'conversation-1',
      mocks.runtime,
    );
    expect(mocks.remove).toHaveBeenCalledWith(
      deleteRequest,
      'conversation-1',
      mocks.runtime,
    );
  });

  it('passes decoded resource params to the turn append handler', async () => {
    const request = new Request(
      'http://localhost:3000/api/history/conversation-1/turns',
      { method: 'POST' },
    );

    await turnsRoute.POST(request, {
      params: Promise.resolve({ conversationId: 'conversation-1' }),
    });
    expect(mocks.append).toHaveBeenCalledWith(
      request,
      'conversation-1',
      mocks.runtime,
    );
  });
});
