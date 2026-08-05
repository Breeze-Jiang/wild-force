# 野性力量首批权威来源候选审核记录

## 结论

截至 2026-08-06，首批权威语料已形成可供人工逐条审核的候选包：

- 25 个真实权威来源候选；
- 25 个对应内容条目；
- 13 个面向健康成年新手的候选结论；
- 37 条 Tier A/B 证据关系；
- 0 条人工审核记录；
- 0 个正式发布快照。

当前发布判断：**No-Go**。

原因不是数据结构失败，而是来源、内容、结论和证据关系仍保持候选状态，尚未由真实审核人批准；两名抖音创作者的身份、公开作品数量和 7 个动作演示门槛也尚未满足。不得把本记录或自动校验结果视为人工批准。

## 本批适用范围

只覆盖健康成年新手的一般信息：训练频率、训练量、训练强度、渐进负荷、动作学习、组间休息、热身、睡眠、恢复、减脂、增肌、蛋白质和常见运动补剂。

明确排除：疼痛、急性伤病、疾病、孕期、未成年人、用药、康复处方和任何需要个体化治疗或医疗诊断的情形。

## 候选来源清单

### 身体活动与力量训练

1. source-who-2020-physical-activity
2. source-hhs-2018-physical-activity
3. source-who-2024-physical-activity-fact-sheet
4. source-acsm-2009-progression-models
5. source-acsm-2011-exercise-prescription
6. source-schoenfeld-2017-training-volume
7. source-grgic-2018-rest-intervals
8. source-grgic-2022-failure-training
9. source-schoenfeld-2017-loads
10. source-fradkin-2010-warm-up
11. source-mcgowan-2015-warm-up

### 睡眠与恢复

12. source-nhlbi-2022-sleep
13. source-aasm-srs-2015-sleep-consensus
14. source-dupuy-2018-recovery

### 体重管理与营养

15. source-niddk-body-weight-planner
16. source-niddk-2024-weight-loss-program
17. source-who-2026-healthy-diet
18. source-morton-2018-protein-supplementation
19. source-thomas-2016-nutrition-performance
20. source-ahrq-2024-protein-requirements
21. source-issn-2017-protein

### 常见运动补剂

22. source-issn-2017-creatine
23. source-issn-2021-caffeine
24. source-ioc-2018-supplements
25. source-ais-group-a-supplements

每个来源都有独立的 content/knowledge/source-notes/<source-id>.md，保存来源元数据、最小必要摘录、项目摘要、适用范围和存储决定。候选包只保存元数据、短摘录和项目摘要，不保存受版权保护的完整期刊正文。

## 现场核验方式

- 通过 NCBI E-utilities 现场核验 16 个 PubMed/PMC 条目的标题、作者或机构、标识符和摘要：19204579、21694556、27433992、28933024、33497853、28834797、19996770、26400696、26039963、26920240、28698222、28642676、28615996、33388079、29540367、29755363。
- 下载 WHO 2020 和 HHS 2018 官方 PDF，并分别目视核对 WHO 第 12 页和 HHS 第 8 页的成年人肌力活动建议。
- 对 WHO、NHLBI、NIDDK、AHRQ 与 AIS 官方页面保存规范 URL、页面标题、最小摘录、适用范围和最后核验时间。
- 每个 SourceRecord.contentFingerprint 对应本地来源笔记的 SHA-256；25 个来源指纹互不重复。
- 抖音内容不参与本批权威来源计数，也不能独立支撑科学结论。

## 被排除或暂不采用的候选

- CDC 页面：现场返回 Access Denied，无法确认正文。
- NIH ODS：遭遇 Cloudflare challenge，当前无法稳定核验。
- EFSA：遭遇 Cloudflare challenge，当前无法稳定核验。
- 中国政府旧链接：只返回通用政府页，无法确认目标正文。
- NCBI Bookshelf NBK56068：原候选链接不对应目标材料；蛋白质不确定性改用 AHRQ 2024 NBK614621。

遇到登录、验证码、反爬或无法确认标题、版本、适用范围的页面时，流程必须停止并记录缺口，不通过记忆补写。

## 自动校验结果

契约测试命令：

    corepack pnpm test packages/contracts/src/knowledge.test.ts

结果：1 个测试文件通过，40 个测试通过，退出码 0。

候选包发布前校验命令：

    corepack pnpm knowledge:validate --candidate

结果：退出码 1，符合当前 No-Go 预期。错误只包括正式发布缺口：

- 已准入权威来源 0/25；
- 两名指定创作者各 0/20 个合格候选作品、0/10 个已发布作品；
- 两名创作者记录尚未准入；
- 13 个主题均无已发布结论；
- 7 个动作均无已发布演示。

输出中没有 DUPLICATE_ID、DANGLING_REFERENCE 或 EVIDENCE_TIER_MISMATCH，说明候选包的 ID、引用图和 Tier A/B 对应关系通过结构检查。该结果不代表内容已经得到人工批准。

## 人工审核清单

1. 打开原始页面，核实标题、版本或发布日期、机构和 URL。
2. 对照来源笔记，核实摘录没有改变原意。
3. 检查候选结论的人群、条件、排除项和证据强度是否保守准确。
4. 检查每条结论至少有两份独立 Tier A/B 证据；单指南例外必须书面记录原因。
5. 核实版权和最小存储边界。
6. 使用真实姓名或可追责的审核身份记录 approve、restrict、reject 或 correct。

只有审核完成后，才可把相应来源改为 admitted、内容与结论推进到发布状态并新增审核记录。自动化系统或 AI 不得填写成人工审核人。

## 下一步

先生成逐条候选审核报告供产品负责人查看。完成明确人工决定后，再进入两名抖音创作者的受控导入；若没有足量公开分享链接，应继续输出缺口，不登录、不绕过验证码、不伪造作品。
