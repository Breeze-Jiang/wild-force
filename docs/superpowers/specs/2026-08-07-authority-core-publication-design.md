# 野性力量 authority-core 初始快照设计

## 决策

新增独立的 `authority-core` 发布剖面，用于先发布经审核的权威健身资料核心集合。现有默认发布剖面保持不变，继续要求创作者作品、动作演示和完整主题/动作覆盖。

## 目标

- 让阿野可以先基于权威官方资料、指南、立场声明和研究内容回答基础健身问题。
- 将抖音创作者内容保留为后续补充材料，不进入核心回答证据链。
- 保留严格合同、审核记录、证据关系、快照指纹、原子切换和失败关闭行为。

## authority-core 包含范围

允许进入核心快照：

- `source` 起源的权威来源和官方内容；
- `ordinary` 风险等级的已审核结论；
- 指向已发布官方内容的 Tier A/B `supports` 或 `qualifies` 关系；
- 与健康成年新手力量训练、恢复、基础饮食、蛋白质和常见补剂相关的已审核主题。

明确排除：

- 创作者记录、创作者内容和动作演示；
- 医学高风险内容、广告/商业内容、不可访问内容；
- `candidate`、`rejected`、`retired` 或缺少最新人工审核动作的记录。

## 发布剖面接口

`packages/knowledge/src/publication-profile.ts` 提供：

- `PublicationProfile = 'full' | 'authority-core'`；
- `validateAuthorityCoreBundle(bundle)`；
- `getPublicationValidation(bundle, profile)`，默认 profile 为 `full`；
- `projectBundleForProfile(bundle, profile)`，核心剖面只投影官方来源链。

`publishSnapshot` 接收可选 `profile`，缺省为 `full`，并把剖面写入快照 manifest。这样活动快照可以选择对应的校验器，避免核心快照被错误地按全量创作者门槛判定为损坏。

## CLI

- `knowledge:validate -- --candidate` 保持全量门槛；
- `knowledge:validate -- --candidate --profile authority-core` 校验核心门槛；
- `knowledge:publish -- --version YYYY-MM-DD.N --profile authority-core` 发布核心剖面；
- 未传 profile 时保持现有全量行为。

## 验收标准

1. 全量 profile 的现有测试和失败门槛不变。
2. 完整 synthetic fixture 在 authority-core profile 下可发布，但投影快照不包含任何 creator/actionDemo 记录。
3. 核心剖面拒绝医学高风险、商业、不可访问、候选或无审核官方内容。
4. 核心剖面至少需要 25 条 admitted Tier A/B 来源、13 个已审核普通结论，且每条结论具备两份独立来源证据或合规单指南理由。
5. 失败发布不改变既有 active 指针；成功发布仍生成不可变版本和指纹。
6. 当前真实候选包在来源和官方内容尚未完成逐条审核前，命令仍明确 No-Go，不伪造正式活动快照。

## 后续更新

逐条完成来源和官方内容审核后，使用 `authority-core` profile 发布首个真实活动快照；创作者补充则另行建立 `creator-supplement` 流程并经过独立审核。
