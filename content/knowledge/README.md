# 阿野知识库工作流

知识库按固定顺序流转：`导入 -> 校验 -> 审核 -> 发布 -> 索引`。

## 内容边界

- `candidates/authoritative-bundle.json`：官方机构、指南和科学文献候选。只有审核通过的内容可以进入 `published/`。
- `candidates/creator-bundle.json`：抖音等创作者内容的独立补充队列。它可以补充动作演示和器械使用说明，但不会直接成为权威结论。
- `source-notes/`：只保存来源元数据、短摘录和审核笔记，不复制受版权保护的全文。
- `reviews/`：审核记录和发布前证据；每条高风险结论必须说明适用人群、限制和审核人。

## 常用命令

在仓库根目录执行：

```cmd
corepack pnpm knowledge:import -- --input content/knowledge/candidates/<file>.json --repository-root .
corepack pnpm knowledge:validate
corepack pnpm knowledge:review
corepack pnpm knowledge:publish
corepack pnpm knowledge:index-local
```

发布前必须确认：来源 URL 可追溯、内容有适用人群、结论有证据关系；疼痛、伤病、疾病、用药和补剂风险内容必须进入更严格审核。定期更新使用：

```cmd
corepack pnpm knowledge:update-plan --as-of YYYY-MM-DD
```

更新计划只生成待处理清单，不会自动抓取、自动审核或自动发布。任何创作者视频都应保留原链接，前端以封面、标题、博主和说明展示并跳转原页。
