# PubMed 元数据核验记录

## 核验范围

2026-08-07 通过 NCBI 官方 E-utilities `esummary.fcgi` 对候选包中的 16 条 PubMed 来源进行只读元数据比对。核验项目为 PMID、标题、期刊和排序出版日期；该检查不替代适用人群、证据强度、利益冲突或最终人工发布审核。

## 结果

16 条最终均完成元数据核对，标题、期刊和年份与候选包记录一致。首轮请求中有 3 条返回 HTTP 429，随后通过低频的官方 E-utilities 页面读取和 PubMed 页面读取完成复核：

- 19204579 — ACSM progression models — 2009
- 21694556 — ACSM exercise prescription — 2011
- 27433992 — Schoenfeld training volume — 2017
- 33497853 — Grgic failure training — 2022
- 28834797 — Schoenfeld loads — 2017
- 19996770 — Fradkin warm-up — 2010
- 26039963 — AASM/SRS sleep consensus — 2015
- 28698222 — Morton protein supplementation — 2018
- 26920240 — Thomas nutrition and athletic performance — 2016
- 28642676 — ISSN protein — 2017
- 33388079 — ISSN caffeine — 2021
- 29540367 — IOC supplements — 2018
- 29755363 — Dupuy recovery — 2018
- 28933024 — Grgic rest intervals — 2018
- 26400696 — McGowan warm-up — 2015
- 28615996 — ISSN creatine — 2017

## 发布边界

这份记录只证明元数据可由官方页面或接口复核；来源仍保持 `candidate`，官方内容仍保持 `candidate`，不会因此自动进入活动快照。正式发布前仍需人工确认适用范围、摘录与证据关系，并追加真实审核记录。
