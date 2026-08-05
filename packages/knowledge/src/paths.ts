import { existsSync } from 'node:fs';
import path from 'node:path';

export type KnowledgePaths = {
  knowledgeRoot: string;
  candidatesRoot: string;
  reviewsRoot: string;
  publishedRoot: string;
  sourceNotesRoot: string;
};

export function findRepositoryRoot(startDirectory: string): string {
  let current = path.resolve(startDirectory);

  while (true) {
    if (existsSync(path.join(current, 'pnpm-workspace.yaml'))) {
      return current;
    }

    const parent = path.dirname(current);
    if (parent === current) {
      throw new Error('Wild Force repository root could not be resolved.');
    }
    current = parent;
  }
}

export function resolveKnowledgePaths(repositoryRoot: string): KnowledgePaths {
  const knowledgeRoot = path.resolve(repositoryRoot, 'content', 'knowledge');

  return {
    knowledgeRoot,
    candidatesRoot: path.join(knowledgeRoot, 'candidates'),
    reviewsRoot: path.join(knowledgeRoot, 'reviews'),
    publishedRoot: path.join(knowledgeRoot, 'published'),
    sourceNotesRoot: path.join(knowledgeRoot, 'source-notes'),
  };
}
