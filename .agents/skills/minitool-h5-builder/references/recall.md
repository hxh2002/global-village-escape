# 按需召回官方规范

先确认目标客户端和最低版本，再选择实际要实现的专题。一次拉取任务当前需要的章节，碰到新需求时再加读。CLI JSON 提供网页原文链接、目录修订号、正文修订号和 ETag。交付时引用实际用过的文档和正文修订号，同一任务内复用已读正文，新任务重新读取发布内容。

## 有 MiniTool CLI

```sh
redminitool docs urls --json
redminitool docs topics --json
# 目录包含下列专题键时，按当前任务选择需要的一组
redminitool docs get h5.rewrite h5.compat resource-rules h5.zip --json
redminitool docs get api.call api.client-version api.save-image --json
```

每个新任务先执行并阅读 `docs topics --json`，也可先用 `docs index --json` 阅读 llms.txt，再从真实目录确定专题并读取正文。同一任务已读目录后，后续可直接补读相关专题；CLI 在 `docs get` 内部请求 topics.json 不算 Agent 已先读目录。不清楚要调用哪个 API 时从目录选择 `api.index`，再按对应专题核对签名、版本、权限、错误码和降级。

遇到 `DOCS_TOPIC_NOT_FOUND` 时，先在同一站点重读 `docs topics --json`。按任务核对本次所需的所有 `data.topics` 键，纠正标识后再取一次正文。只有实际读到的章节才能用于核验对应 API 或兼容性结论。



## 受控能力

公开章节用于理解接入条件。执行受控能力前，按能力 ID 使用已接入的官方工具查询项目、身份和环境。调用由平台校验实时授权，C 端开放遵循 Invoke 审核和服务端配置。无法核验时保留基础路径。

查询不可用时按 [离线基线](offline-baseline.md) 和 [ZIP 打包与验收](zip-artifact-spec.md) 完成基础工作，明确待核验的 API 与兼容条件。
