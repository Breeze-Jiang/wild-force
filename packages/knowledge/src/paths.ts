import path from 'node:path';

export type KnowledgePaths = {
  knowledgeRoot: string;
  candidatesRoot: string;
  reviewsRoot: string;
  publishedRoot: string;
  sourceNotesRoot: string;
};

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
