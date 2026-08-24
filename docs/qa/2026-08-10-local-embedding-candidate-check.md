# 端侧 Embedding 候选核验记录

## 结论

当前只完成公开元数据核验，候选状态为 **Proposed / No-Go**。没有下载权重、没有引入 Transformers.js、没有创建本地向量索引，也没有改变正式 `/api/chat` 路径。

候选：`Xenova/multilingual-e5-small`（Transformers.js ONNX 转换仓库）

## 已确认的公开证据

| 项目 | 证据 | 结果 |
| --- | --- | --- |
| Transformers.js 适配 | [模型卡](https://huggingface.co/Xenova/multilingual-e5-small) 明确标注 `Transformers.js`、`ONNX`，并给出 `pipeline('feature-extraction', ...)` 用法 | 适合后续浏览器适配器评估 |
| 基础模型 | 转换仓库 README 声明基于 [`intfloat/multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small) | 需要固定转换仓库与基础模型的供应链关系 |
| Embedding 维度 | 基础模型 `config.json` 的 `hidden_size` 为 `384`；模型卡正文明确写 embedding size 为 384 | 与正式 PostgreSQL `vector(1536)` 不兼容，必须使用独立的 384 维本地索引 |
| 输入限制 | 基础模型卡声明最多 512 tokens；模型配置 `max_position_embeddings` 为 512 | 健身长文需切片，不能直接整篇编码 |
| 语言 | 基础模型卡列出 `zh` 和多语言支持 | 可作为中文检索候选，仍需项目检索评测 |
| 许可证元数据 | 基础模型卡 YAML 声明 `license: mit` | 转换仓库没有 `LICENSE` 文件，需在接入前完成许可证继承/再分发确认 |
| 固定版本 | Hugging Face API 在 2026-08-10 返回仓库 revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78` | 可满足不可变 revision 合同；接入时仍需锁定文件级指纹 |
| WebGPU 体积选项 | ONNX 文件树公开列出：`model_int8.onnx` 约 118 MB、`model_q4f16.onnx` 约 205 MB、`model_fp16.onnx` 约 235 MB，未量化模型更大 | 首次下载与内存压力较高，不能默认对所有设备启用 |
| 供应链扫描 | Hugging Face 文件元数据显示 ONNX 文件 VirusTotal 状态为 safe（扫描结果属于平台提供的辅助信号） | 不能替代项目自己的 SHA-256 与发布前复核 |

## 尚未确认的门槛

1. 转换权重与基础模型许可证的完整再分发边界；
2. 选用哪个量化文件以及其中文健身检索质量；
3. 文件级 SHA-256 与项目 `LocalInferenceModelManifest` 的完整记录；
4. WebGPU/CPU 浏览器矩阵、真实手机内存、电量和弱设备体验；
5. 中国大陆首次下载可达性、失败重试和缓存清除策略；
6. 384 维独立本地索引的构建、版本切换和与 1536 维服务端索引的隔离；
7. 是否允许缓存公开模型文件及用户告知、容量上限和清除入口。

## 接入前决策

- 该候选不能直接写入默认模型清单，也不能触发真实下载。
- 正式运行时继续使用 authority-core JSON 快照、关键词回退和服务端回答路径。
- 只有完成上述门槛并获得产品负责人批准后，才创建 384 维本地索引 manifest 和 Transformers.js Worker 适配器。

## 复核来源

- [Xenova/multilingual-e5-small 模型卡](https://huggingface.co/Xenova/multilingual-e5-small)
- [Xenova 转换仓库 README](https://huggingface.co/Xenova/multilingual-e5-small/raw/main/README.md)
- [Xenova 仓库 revision API](https://huggingface.co/api/models/Xenova/multilingual-e5-small?expand%5B%5D=sha)
- [Xenova ONNX 文件树 API](https://huggingface.co/api/models/Xenova/multilingual-e5-small/tree/main/onnx?recursive=true)
- [intfloat/multilingual-e5-small 基础模型卡](https://huggingface.co/intfloat/multilingual-e5-small/raw/main/README.md)
- [基础模型配置](https://huggingface.co/Xenova/multilingual-e5-small/raw/main/config.json)
