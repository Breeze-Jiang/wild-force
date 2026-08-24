import { randomUUID } from 'node:crypto';
import {
  appendFile,
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import {
  candidateBundleSchema,
  reviewRecordSchema,
} from '@wild-force/contracts/knowledge';
import { stableJson } from '@wild-force/knowledge/fingerprint';
import { readCandidateBundle, readReviewRecords } from '@wild-force/knowledge/load';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import { validateCandidateBundle } from '@wild-force/knowledge/validate';

export class CliUsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CliUsageError';
  }
}

export class CliOperationalError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = 'CliOperationalError';
  }
}

export function compareCodePoints(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function parseExactArgs(argv, specification, usage) {
  const parsed = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const kind = specification[flag];
    if (!kind || Object.hasOwn(parsed, flag)) {
      throw new CliUsageError(usage);
    }
    if (kind === 'boolean') {
      parsed[flag] = true;
      continue;
    }
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new CliUsageError(usage);
    }
    parsed[flag] = value;
    index += 1;
  }
  return parsed;
}

export function requireStringFlag(parsed, flag, usage) {
  const value = parsed[flag];
  if (typeof value !== 'string' || value.length === 0) {
    throw new CliUsageError(usage);
  }
  return value;
}

export function requireExclusiveBooleanFlag(parsed, flags, usage) {
  const selected = flags.filter((flag) => parsed[flag] === true);
  if (selected.length !== 1) throw new CliUsageError(usage);
  return selected[0];
}

export function resolveRepositoryRoot(value = process.cwd()) {
  return path.resolve(value);
}

function isInsideRoot(root, target) {
  const relative = path.relative(root, target);
  return (
    relative === '' ||
    (!(
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ))
  );
}

async function nearestExistingPath(target, root) {
  let current = target;
  while (isInsideRoot(root, current)) {
    try {
      await lstat(current);
      return current;
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
        throw error;
      }
    }
    if (current === root) break;
    current = path.dirname(current);
  }
  throw new CliUsageError('Repository root does not exist.');
}

export async function resolveInsideRoot(repositoryRoot, inputPath, usage) {
  const root = resolveRepositoryRoot(repositoryRoot);
  const target = path.resolve(root, inputPath);
  if (!isInsideRoot(root, target)) {
    throw new CliUsageError(usage);
  }

  try {
    const [canonicalRoot, existingAncestor] = await Promise.all([
      realpath(root),
      nearestExistingPath(target, root),
    ]);
    const canonicalAncestor = await realpath(existingAncestor);
    if (!isInsideRoot(canonicalRoot, canonicalAncestor)) {
      throw new CliUsageError(usage);
    }
  } catch (error) {
    if (error instanceof CliUsageError) throw error;
    throw new CliUsageError(usage);
  }
  return target;
}

export function relativePortable(repositoryRoot, targetPath) {
  return path.relative(repositoryRoot, targetPath).split(path.sep).join('/');
}

async function pathExists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
}

export async function readStrictJson(filePath, parse, failureMessage) {
  try {
    const value = JSON.parse(await readFile(filePath, 'utf8'));
    return parse(value);
  } catch (error) {
    throw new CliOperationalError(failureMessage, { cause: error });
  }
}

export function mergeCandidateBundles(bundles, appendedReviews = []) {
  return candidateBundleSchema.parse({
    schemaVersion: '1',
    creators: bundles.flatMap(({ creators }) => creators),
    sources: bundles.flatMap(({ sources }) => sources),
    contentItems: bundles.flatMap(({ contentItems }) => contentItems),
    claims: bundles.flatMap(({ claims }) => claims),
    evidenceRelations: bundles.flatMap(
      ({ evidenceRelations }) => evidenceRelations,
    ),
    actionDemos: bundles.flatMap(({ actionDemos }) => actionDemos),
    creatorSupplements: bundles.flatMap(({ creatorSupplements = [] }) => creatorSupplements),
    reviews: [
      ...bundles.flatMap(({ reviews }) => reviews),
      ...appendedReviews,
    ],
  });
}

export async function loadCombinedCandidateBundle(repositoryRoot) {
  const paths = resolveKnowledgePaths(repositoryRoot);
  const [candidatesRoot, reviewsRoot] = await Promise.all([
    resolveInsideRoot(
      repositoryRoot,
      paths.candidatesRoot,
      'Knowledge paths must remain inside the repository root.',
    ),
    resolveInsideRoot(
      repositoryRoot,
      paths.reviewsRoot,
      'Knowledge paths must remain inside the repository root.',
    ),
  ]);
  let candidateFiles = [];
  try {
    candidateFiles = (await readdir(candidatesRoot, { withFileTypes: true }))
      .filter(
        (entry) => entry.isFile() && /-bundle\.json$/.test(entry.name),
      )
      .map((entry) => entry.name)
      .sort(compareCodePoints);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) {
      throw new CliOperationalError('Candidate knowledge could not be read.', {
        cause: error,
      });
    }
  }

  try {
    const bundles = await Promise.all(
      candidateFiles.map((fileName) =>
        readCandidateBundle(path.join(candidatesRoot, fileName)),
      ),
    );
    const reviewPath = path.join(reviewsRoot, 'reviews.jsonl');
    const reviews = (await pathExists(reviewPath))
      ? await readReviewRecords(reviewPath)
      : [];
    return mergeCandidateBundles(bundles, reviews);
  } catch (error) {
    throw new CliOperationalError('Candidate knowledge is missing or invalid.', {
      cause: error,
    });
  }
}

export async function writeJsonAtomic(targetPath, value) {
  await mkdir(path.dirname(targetPath), { recursive: true });
  if (await pathExists(targetPath)) {
    throw new CliOperationalError('Candidate destination already exists.');
  }
  const temporaryPath = `${targetPath}.tmp-${process.pid}-${randomUUID()}`;
  try {
    await writeFile(temporaryPath, `${stableJson(value)}\n`, {
      encoding: 'utf8',
      flag: 'wx',
    });
    await rename(temporaryPath, targetPath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

export async function appendReviewRecords(repositoryRoot, reviews) {
  if (reviews.length === 0) return;
  const { reviewsRoot: unresolvedReviewsRoot } =
    resolveKnowledgePaths(repositoryRoot);
  const reviewsRoot = await resolveInsideRoot(
    repositoryRoot,
    unresolvedReviewsRoot,
    'Knowledge paths must remain inside the repository root.',
  );
  await mkdir(reviewsRoot, { recursive: true });
  const parsed = reviews.map((review) => reviewRecordSchema.parse(review));
  await appendFile(
    path.join(reviewsRoot, 'reviews.jsonl'),
    `${parsed.map((review) => stableJson(review)).join('\n')}\n`,
    'utf8',
  );
}

export function assertCandidateGraph(bundle) {
  const errors = validateCandidateBundle(bundle);
  if (errors.length > 0) {
    throw new CliOperationalError('Candidate knowledge references are invalid.');
  }
}

export function writeJsonOutput(value) {
  process.stdout.write(`${stableJson(value)}\n`);
}

export async function executeCli(main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    if (error instanceof CliUsageError) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 2;
      return;
    }
    const message =
      error instanceof CliOperationalError
        ? error.message
        : 'Knowledge command failed.';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}
