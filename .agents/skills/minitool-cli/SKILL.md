---
name: minitool-cli
description: >-
  使用 MiniTool CLI 按用户意图发现、选择和管理小红书小工具 Skill，并为开发、改写、平台 API 接入和兼容性核对召回官方文档。按任务选择所需组合，检查并更新后再发现文档目录、按需读取正文；保留本地修改与明确的版本锁定。
compatibility: MiniTool CLI with docs and skill commands; Node.js >=22.20.0 and Git for Skill installation.
metadata:
  version: "0.0.2"
---

# MiniTool CLI 与官方文档召回

本 Skill 负责工具使用与文档发现。H5 交付、年度诗篇、发布底栏等业务约束由本次实际安装的对应 Skill 提供，不把平台 API 手册复制到这里。

## 项目写入边界

Skill 是开发者代码的改写指引，不是项目构建器。`setup` 在授权接入时管理 Skill 安装、锁记录与 Agent 使用指引；这些是开发侧文件，不应复制到业务源码、静态资源或上线包。保留已有项目指引和业务文件，不为读取 Skill 另写全局规则、构建脚本、依赖或发布门禁。`docs` 与 `skill list/check` 的读取不需要生成项目文件；不能据此运行构建、打包、上传或发布。业务 Skill 的必要源码与资源改动沿用原工程机制，不能让线上运行依赖 SKILL.md、skills-lock.json 或额外的 Skill 规则文件。

## 开始任务

1. 以本次口令或项目配置确定 CLI 精确版本、文档环境、npm 源及 Skill Git 来源。已安装且版本符合要求时复用；只在命令存在时读取版本。参数不明确先读对应命令的 `--help`。安装、检查与更新见 [命令与回执](references/commands.md)。
2. 任务未指定 Skill 组合、用户要求寻找合适能力，或新需求超出现有组合时，按下方流程执行 `skill list` 并阅读描述，匹配所需 Skill，形成对应的接入命令。用户已明确指定的安装名单与来源优先。
3. 普通开发、改写或能力咨询任务按 [Skill 检查与更新](references/skill-updates.md) 检查选定组合，满足条件时更新，再重新读取本 Skill 及更新过的业务 Skill。缺少的项在用户授权的开发或接入范围内先补齐安装；默认尽量使用当前跟踪分支的最新可用内容，不把“已经安装”当作无需更新。
4. 读取本次任务需要的已安装业务 Skill，按其职责组合应用。涉及功能实现或平台能力结论前，执行下方的“先发现、再读取”。只做 CLI 安装或 Skill 版本管理时不必拉取无关 API 文档。

公开 GitHub Skill 默认先直连，CLI 确认网络不可达时自动通过 skills-cn 重试一次。已确认当前网络无法直连时，保留原口令的仓库、ref 和 Skill 组合，按[命令与回执](references/commands.md)选择 `--github-transport skills-cn`。私有仓库使用 `direct`。遇到权限、ref、Skill 内容或本地修改错误，报告原错误；旧 CLI 先用子命令的 `--help` 核对参数支持。

## 按用户意图发现并选择 Skill

```sh
redminitool skill list --json
redminitool skill list --source '<本次约定的Git来源及ref>' --json
```

第一条适用于未指定来源的发现任务；项目或口令已约定来源时使用第二条。列表不会自动沿用项目锁文件，须保留原来源及 ref，详细字段与示例见 [远端发现与意图匹配](references/commands.md#远端发现与意图匹配)。

- 读取 `data.skills` 的真实 `name` 和 `description`，结合用户目标、输入输出及适用边界，选择完成任务所需的最小组合。`minitool-cli` 负责工具与文档召回，业务 Skill 按职责补充；不把整个目录都安装或加载。
- 例如离线 H5 开发匹配 H5 Builder；年度诗篇的素材发布与客态恢复才匹配对应业务 Skill。普通“保存图片”“发笔记”API 咨询先查官方文档，不能仅凭关键词套用年度诗篇或底栏规范。
- `skill list` 返回可安装 Skill，不返回自然语言口令模板，也不表示已安装。选定后用真实名称构造 `setup --skill <完整组合>` 接入命令，安装与检查成功后，按回执路径读取各项 SKILL.md 及所需参考。
- 仅询问可用能力或推荐时，给出选择理由和接入命令即可，不写项目。明确的组合、来源和版本锁定保持不变；需要新增能力但超出既定范围时先说明缺口。
- 没有匹配项或存在会影响方案的歧义时如实说明、确认目标，不猜 Skill 名称或偷偷换源。默认列表可能隐藏开发中的 Skill；对用户明确给定但未列出的名称，按原来源及发布状态核对，不据此断言不存在。

## 优先使用最新可用 Skill

- 从本次口令、项目指引与 skills-lock.json 确定作用范围：`minitool-cli` 加上当前任务要用的业务 Skill。每条 check/update 显式传这些名称，不把其他无关 Skill 一起更新。
- 先 `skill check --skill <本次完整组合> --json`。逐项看 status、updateAvailable、本地 version 和可用的 remoteVersion。普通任务中，远端有更新、所选项没有本地修改且没有明确版本锁定时，执行同组合 `skill update`，再 check 复查。
- 更新后实际读取 SKILL.md 的 metadata.version，并核对 skills-lock.json 的 source/ref/skillPath/computedHash。基础 Skill 自身更新后，重新读取它的 SKILL.md 和当前任务需要的引用；不要继续使用更新前已加载的旧指引。
- 用户明确固定的 Skill 版本、tag/commit 或正式测评快照按指定内容执行，不为追新改变被验证对象。专门的更新测评按用例允许的步骤执行。安装回执中记录过某版本本身不等于用户禁止升级。
- 本地修改导致 local-modified 时保留文件和锁记录，报告哪些项阻挡更新，不自动 --force。多源组合逐项沿用锁记录，不为了找到更新切源或切分支。远端声明版本低于本地时报告可能的来源回退，不自动降级。
- 无更新就复用当前内容；同版本号有内容更新时可按来源更新并核对摘要，但如实说明“版本号未变、内容已更新”。远端查询失败时说明无法确认最新，保留已安装内容，按业务 Skill 允许的范围继续或停止，不能宣称已是最新。
- 一次任务做一轮检查，更新后复查一次；分支持续变化时记录本次实际版本，不无限追逐新提交。Skill 更新不要求同时升级 CLI npm 包。

## 先发现目录，再读取正文

每个新任务在首次读取功能正文、给出平台 API 结论或编写实现前，必须先取得并阅读当前目标站点的目录内容。优先执行：

```sh
redminitool docs topics --env '<本次约定环境>' --json
```

将占位符替换为本次口令或项目约定的文档环境，并先核对当前 CLI 支持的环境值；不擅自切换环境、来源或自定义地址。

也可先执行 `redminitool docs index --env '<本次约定环境>' --json` 阅读 llms.txt。它是 Agent 的发现入口，不是只给人看的导航；若其中没有 CLI 专题 ID，再读取 topics 取得映射，不猜测 ID。只有网页读取工具时，从已核验官方站点的 llms.txt 或专题目录选择链接，读取相应 Markdown 正文。

根据目录说明和文档标题选择相关专题。取 `docs topics --json` 回执中 `data.topics` 的键作为专题 ID；该专题下的 `documents[].slug` 标识单篇文档。用专题 ID 调用：

```sh
redminitool docs get <目录中实际存在的专题ID> --env '<本次约定环境>' --json
```

- 先看目录内容，再决定专题；不能仅请求目录却不读取结果，也不能把 `docs get` 内部请求 topics.json 算作 Agent 已先读目录。
- 不清楚 API 名称时，从目录选择 API 总览，再读取具体 API、通用调用约定和版本兼容章节。不要只凭 Skill 中的旧示例或已有记忆直接实现。
- 正文核对参数、返回值、最低客户端版本、权限、失败和降级条件；只批量拉取当前任务需要的章节，不下载整站。
- 同一任务、同一站点可复用已经读过的目录与正文；出现新需求时按目录补读。换环境或开始新任务时重新发现。
- 首次 `docs get` 返回 `DOCS_TOPIC_NOT_FOUND` 时，保留错误回执，在同一环境重新执行 `redminitool docs topics --json` 读取 topics.json。用目录中实际匹配的专题键纠正参数，再调用一次 `docs get`。取回非空正文后继续任务；目录没有匹配项或纠正后仍失败时，报告实际结果。任务明确限制重试时，遵循该限制。
- 目录读取失败、正文为空或遇到其他错误时，报告真实命令与回执。按任务约定处理服务不可用或降级，并列出未核验项。

## 交付证据

保留发现目录的实际调用与返回、所选专题 ID、正文 URL、目录和正文修订及必要的规范引用。说明哪条规范影响了实现。调用和读取发生的先后顺序以真实工具记录为准，不用最终自述、占位回执或 CLI 内部请求代替。

当前 Skill/docs 版 CLI 不提供登录、上传、提审或 MCP 能力。只操作用户授权的安装、项目文件和更新；检查发现本地 Skill 修改时不自动使用 `--force`。
