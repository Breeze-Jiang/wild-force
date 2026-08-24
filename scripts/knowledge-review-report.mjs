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

  lines.push('## 权威来源逐条核验', '', '> 以下清单用于确认来源元数据、官方内容条目和证据关系；`candidate` 不得进入活动快照。', '');
  for (const source of [...bundle.sources].sort((left, right) =>
    compareCodePoints(left.id, right.id),
  )) {
    const sourceContent = bundle.contentItems
      .filter(
        (content) =>
          content.origin.kind === 'source' &&
          content.origin.sourceId === source.id,
      )
      .sort((left, right) => compareCodePoints(left.id, right.id));
    const sourceContentIds = new Set(sourceContent.map(({ id }) => id));
    const claimIds = bundle.evidenceRelations
      .filter(({ contentItemId }) => sourceContentIds.has(contentItemId))
      .map(({ claimId }) => claimId)
      .filter((claimId, index, ids) => ids.indexOf(claimId) === index)
      .sort(compareCodePoints);
    lines.push(
      `### ${safeText(source.id)}`,
      '',
      bullet('机构', source.authorsOrInstitution.join('；')),
      bullet('标题', source.title),
      bullet('类型 / Tier', `${source.kind} / ${source.tier}`),
      bullet('原始链接', source.originalUrl),
      bullet('发布日期或版本', source.publicationLabel ?? '未提供'),
      bullet('当前审核状态', source.reviewState),
      bullet('来源指纹', source.contentFingerprint),
      bullet('对应官方内容', sourceContent.map(({ id }) => id).join('；') || '无'),
      bullet('对应结论', claimIds.join('；') || '无'),
      '',
      '- [ ] 对照原始页面，确认机构、标题、日期、链接和版本',
      '- [ ] 确认适用人群、地域、许可边界和最近核验时间',
      '- [ ] 确认官方内容条目与来源页面一致',
      '- [ ] 确认证据关系的支持范围和 Tier 标记',
      '- [ ] 选择 admitted / rejected / retired，并记录人工审核人和理由',
      '',
    );
  }

  lines.push(
    '## 创作者身份逐条核验',
    '',
    '> 创作者资料仅用于补充参考。未完成身份、专业范围和商业分离审核前，不得发布其作品或动作演示。',
    '',
  );
  for (const creator of [...bundle.creators].sort((left, right) =>
    compareCodePoints(left.id, right.id),
  )) {
    const creatorWorks = bundle.contentItems
      .filter(
        (content) =>
          content.origin.kind === 'creator' &&
          content.origin.creatorId === creator.id,
      )
      .sort((left, right) => compareCodePoints(left.id, right.id));
    lines.push(
      `### ${safeText(creator.id)} / ${safeText(creator.displayedName)}`,
      '',
      bullet('平台', creator.platform),
      bullet('平台账号标识', creator.displayedPlatformId),
      bullet('当前准入状态', creator.admissionState),
      bullet('商业内容分离状态', creator.commercialSeparation),
      bullet('专业资料', creator.professionalReferences.join('；') || '未提供'),
      bullet('已核验主题范围', creator.reviewedTopicScopes.join('；') || '未提供'),
      bullet('候选作品数量', creatorWorks.length),
      bullet('限制原因', creator.restrictionReasons.join('；') || '无'),
      '',
      '- [ ] 对照官方主页或平台公开身份，记录核验方式和日期',
      '- [ ] 核实专业背景、可覆盖主题和不适用范围',
      '- [ ] 核实商业合作、带货或利益冲突的分离规则',
      '- [ ] 选择 admitted / restricted / rejected，并记录审核人和理由',
      '',
    );
  }

  lines.push(
    '## 创作者作品逐条核验',
    '',
    '> 每条作品必须单独对照原作品；公开文案只能作为候选摘要，不能替代视频内容或权威证据。',
    '',
  );
  for (const content of [...bundle.contentItems]
    .filter(({ origin, contentKind }) => origin.kind === 'creator' && contentKind === 'creator-work')
    .sort((left, right) => compareCodePoints(left.id, right.id))) {
    const creator =
      content.origin.kind === 'creator'
        ? creatorById.get(content.origin.creatorId)
        : undefined;
    lines.push(
      `### ${safeText(content.id)}`,
      '',
      bullet('创作者', creator?.displayedName ?? '未知'),
      bullet('标题', content.title),
      bullet('原始链接', content.originalUrl),
      bullet('内容状态', content.reviewState),
      bullet('可访问性', content.availability),
      bullet('摘录方式', content.extractionMethod),
      bullet('广告内容', content.commercialContent ? '是' : '否'),
      bullet('风险等级', content.risk),
      bullet('摘要', content.summaryZh),
      bullet('内容指纹', content.contentFingerprint),
      bullet('自动警告', warningsFor(content, creator)),
      '',
      '- [ ] 打开原作品，核实标题、作者、发布时间和公开可访问性',
      '- [ ] 对照完整视频/字幕，确认摘要没有遗漏或改写关键条件',
      '- [ ] 核实动作、训练量、术语和安全提示是否与权威资料冲突',
      '- [ ] 核实广告、带货、合作或利益冲突，并记录分离结论',
      '- [ ] 选择 published / reviewed / restricted / rejected / retired，并记录审核人和理由',
      '',
    );
  }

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
