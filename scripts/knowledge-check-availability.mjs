import {
  executeCli,
  parseExactArgs,
  readStrictJson,
  requireStringFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';
import { checkKnowledgeUrl } from './knowledge-availability-lib.mjs';

const usage = 'Usage: knowledge:availability -- --input <json>';

function parseAvailabilityInput(value) {
  if (
    value === null ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== 1 ||
    !Object.hasOwn(value, 'urls') ||
    !Array.isArray(value.urls) ||
    value.urls.length === 0 ||
    value.urls.length > 100
  ) {
    throw new TypeError('Invalid availability input.');
  }
  const urls = value.urls.map((input) => {
    if (typeof input !== 'string') throw new TypeError('Invalid URL.');
    const url = new URL(input);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new TypeError('Only HTTP(S) URLs are accepted.');
    }
    return url.href;
  });
  if (new Set(urls).size !== urls.length) {
    throw new TypeError('Duplicate URLs are not accepted.');
  }
  return { urls };
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--input': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot();
  const inputPath = await resolveInsideRoot(
    repositoryRoot,
    requireStringFlag(parsed, '--input', usage),
    usage,
  );
  const input = await readStrictJson(
    inputPath,
    parseAvailabilityInput,
    'Availability input is missing or invalid.',
  );
  const results = [];
  for (const url of input.urls) {
    results.push(await checkKnowledgeUrl(url));
  }
  writeJsonOutput({ results });
  if (results.some(({ status }) => status !== 'available')) {
    process.exitCode = 1;
  }
});
