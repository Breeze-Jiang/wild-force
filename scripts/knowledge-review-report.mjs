import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  relativePortable,
  requireStringFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:review -- --output <md>';

function safeText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('`', '｀')
    .replaceAll('\r', ' ')
    .replaceAll('\n', ' ');
}

function bullet(label, value) {
  return `- ${label}：${safeText(value)}`;
}

function warningsFor(content, creator) {
  const warnings = [];
  if (content.commercialContent) warnings.push('包含或疑似包含商业内容');
  if (content.risk === 'medical-high-risk') warnings.push('医学高风险内容');
  if (content.availability !== 'available') {
    warnings.push(`原始内容状态：${content.availability}`);
  }
  if (creator && !['admitted', 'restricted'].includes(creator.admissionState)) {
    warnings.push(`创作者身份尚未准入：${creator.admissionState}`);
  }
  return warnings.length > 0 ? warnings.join('；') : '无自动警告，仍需人工复核';
}

function buildReport(bundle) {
  const contentById = new Map(
    bundle.contentItems.map((content) => [content.id, content]),
  );
  const creatorById = new Map(
    bundle.creators.map((creator) => [creator.id, creator]),
  );
  const claims = [...bundle.claims].sort((left, right) =>
    compareCodePoints(left.id, right.id),
  );
  const lines = [
    '# 野性力量知识审核报告',
    '',
    '> 本报告只用于人工审核。候选内容不会自动发布，创作者观点不能独立作为科学结论。',
    '',
    `- 候选结论：${claims.length}`,
    `- 权威来源：${bundle.sources.length}`,
    `- 创作者记录：${bundle.creators.length}`,
    '',
  ];

  for (const claim of claims) {
    const relations = bundle.evidenceRelations
      .filter(({ claimId }) => claimId === claim.id)
      .sort((left, right) => compareCodePoints(left.id, right.id));
    lines.push(
      `## ${safeText(claim.id)}`,
      '',
      bullet('拟展示观点', claim.statementZh),
      bullet('主题', claim.topic),
      bullet('适用人群', claim.population.join('；')),
      bullet('风险', claim.risk),
      bullet('当前发布状态', claim.publicationState),
      '',
      '### 原始链接与摘录来源',
      '',
    );

    if (relations.length === 0) {
      lines.push('- 无证据关系，必须保持候选状态。', '');
    }
    for (const relation of relations) {
      const content = contentById.get(relation.contentItemId);
      if (!content) {
        lines.push(`- 缺失内容引用：${safeText(relation.contentItemId)}`, '');
        continue;
      }
      const creator =
        content.origin.kind === 'creator'
          ? creatorById.get(content.origin.creatorId)
          : undefined;
      lines.push(
        bullet('内容 ID', content.id),
        bullet('原始链接', content.originalUrl),
        bullet('摘录来源', content.extractionMethod),
        bullet('摘录', content.excerpt ?? '未提供公开摘录'),
        bullet('项目摘要', content.summaryZh),
        bullet('广告/风险/身份警告', warningsFor(content, creator)),
        '',
      );
    }

    lines.push('### 证据关系', '');
    for (const relation of relations) {
      lines.push(
        bullet('关系', `${relation.relation} / Tier ${relation.evidenceTier}`),
        bullet('支持范围', relation.supportedScope),
        bullet('最小证据摘录', relation.evidenceExcerpt),
        bullet('审核备注', relation.reviewerNote),
        '',
      );
    }
    lines.push(
      '### 审核动作清单',
      '',
      '- [ ] 对照原始页面或原作品',
      '- [ ] 核实标题、身份、日期与适用范围',
      '- [ ] 核实广告、利益冲突与高风险边界',
      '- [ ] 核实 Tier A/B 支持、限定或冲突关系',
      '- [ ] 选择 approve / restrict / reject / correct / retire',
      '',
    );
  }
  return `${lines.join('\n')}\n`;
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--output': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot();
  const outputPath = await resolveInsideRoot(
    repositoryRoot,
    requireStringFlag(parsed, '--output', usage),
    usage,
  );
  if (path.extname(outputPath).toLowerCase() !== '.md') {
    throw new Error('Review output must be Markdown.');
  }
  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const temporaryPath = `${outputPath}.tmp-${process.pid}-${randomUUID()}`;
  await mkdir(path.dirname(outputPath), { recursive: true });
  try {
    await writeFile(temporaryPath, buildReport(bundle), {
      encoding: 'utf8',
      flag: 'wx',
    });
    await rename(temporaryPath, outputPath);
  } finally {
    await rm(temporaryPath, { force: true });
  }
  writeJsonOutput({
    status: 'written',
    output: relativePortable(repositoryRoot, outputPath),
    claimCount: bundle.claims.length,
  });
});
