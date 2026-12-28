# CLI 命令与真实回执

命令以本次安装版本的 `--help` 为准。`--project` 指向已存在的项目目录，省略时使用当前目录；多 Skill 命令显式传完整组合。下列示例在目标项目根目录执行。

## 安装与接入

仅在 CLI 缺失或版本不符时，按本次口令给定的 npm 包、精确版本和 registry 安装，不用 latest 替代。npm 来源与 Skill Git 来源分别核对。

```sh
redminitool --version
redminitool setup --help
redminitool skill --help
redminitool docs --help
```

先确认命令存在再运行上述命令。首次安装 Skill 沿用口令中的完整 `--source`（包含 ref），例如：

```sh
redminitool setup --client codex --mode skill --skill minitool-cli minitool-h5-builder --source '<本次口令的Git来源及ref>' --json
redminitool setup --client codex --mode skill --skill minitool-cli minitool-h5-builder --check --json
```

`--client` 使用实际 Agent 的 codex、claude、cursor 或 vscode。`setup` 安装基础和所选场景 Skill，并更新项目使用指引；`skill install --agent codex` 只安装明确选择的 Skill。`setup --dry-run` 只预览本地计划，不证明远端可以安装。

安装目录、skills-lock.json 和项目 Agent 指引只服务开发侧，不是应用配置或上线资源；接入不要求改写 package.json、业务入口、构建/发布脚本，也不把 Skill 维护脚本接进 CI。已有构建会扫描这些目录时先说明冲突并按原工程的开发文件隔离方式处理，不用删除业务文件或放宽发布校验来让 Setup 通过。

检查 `ok`、`status`、逐项 `data.skills` 的名称、版本、路径和来源，并读取实际 SKILL.md 与 skills-lock.json。重复 Setup 保留锁定来源；发现同名独立副本或本地修改先报告，不移除用户文件补救。

## 远端发现与意图匹配

在不知道应使用哪些 Skill、用户要求推荐，或需求超出现有组合时，先读远端目录：

```sh
# 未显式指定来源时，沿用环境变量或 CLI 默认来源
redminitool skill list --json

# 已约定来源时，保留同一 Git 来源及分支、标签或提交
redminitool skill list --source '<本次约定的Git来源及ref>' --json
```

当前 `list` 支持 `--source` 与 `--github-transport`，`--json` 为 CLI 全局参数；没有关键词查询参数。Agent 根据返回内容匹配意图，不编造 `--query`、`--search` 或 `list --project`。实际参数以当前版本 `skill list --help` 为准。

来源解析顺序是 `--source` → `REDMINITOOL_SKILL_SOURCE` → CLI 默认维护仓库；`list` 不读取项目 skills-lock.json 来决定来源。已有项目应从原口令或锁记录取得 source/sourceUrl 及 ref 后显式传入；多个来源分别查询。npm registry 和文档 `--env` 不决定 Skill Git 来源。

公开 GitHub 仓库的 `setup`、`skill list/install/check/update` 默认使用 `auto`。让 CLI 先直连；遇到 DNS 解析、连接失败或超时会自动通过 skills-cn 的 Git 代理重试一次。如果已经确认项目网络无法直连，可对原命令指定通道，例如：

```sh
redminitool skill list --source 'https://github.com/red-minitool/minitool-public-skill.git#main' --github-transport skills-cn --json
```

示例中的仓库及 ref 以本次口令为准。检查或更新已安装组合时只加通道参数，沿用锁记录。私有 GitHub 仓库使用 `--github-transport direct`。SSH 地址及其他 Git 托管平台的仓库沿用直连。自动重试仍失败时报告两条通道的实际错误。鉴权失败、缺少 ref 或 Skill 等错误按原原因处理。

核对真实退出码和 `ok=true`，读取以下字段：

| 字段 | 用途 |
| --- | --- |
| `data.source.input/url/ref/commit` | 本次实际查询来源与提交；保留可用信息，不补造缺失字段 |
| `data.total`、`data.skills` | 可发现的远端清单；不是本地已安装清单 |
| `skills[].name`、`description` | 安装用的真实名称，以及匹配业务意图的职责和边界 |
| `skills[].version` | 远端声明版本，可能为 null；不按版本高低替代用途匹配 |
| `skills[].path` | 仓库内相对目录，可能为 null；不是项目安装路径 |

选择时先明确用户要完成的功能，再阅读相关 description，组合互补能力；已有项目只补本次缺少的项。以下是选择思路，实际以当前来源返回的名称、描述和用户指定范围为准：

| 用户意图 | 匹配思路 |
| --- | --- |
| 开发或改写离线 H5、交付 ZIP | CLI 基础 Skill + 描述覆盖 H5 改写与离线交付的业务 Skill |
| 年度诗篇素材发布、从笔记恢复作品 | 在基础开发能力上补描述明确覆盖年度诗篇发布与客态还原的 Skill |
| 查询选图、保存图片或发笔记的通用 API | 使用 CLI 发现文档专题并读取正文；不因 API 名称相同就选择年度诗篇等特定业务 Skill |
| 适配官方发布底栏 | 匹配描述覆盖底栏组件与动作接线的 Skill；未列出时报告发现范围，核对用户已指定名称的发布状态，不拿其他发布类 Skill 代替 |

给出所选真实名称、对应用户目标的理由及完整组合。用户只问推荐时停在说明与命令预览；已要求开发或接入时，在授权项目内补齐安装并检查。例如实际目录匹配到 CLI 基础与 H5 Builder 后：

```sh
redminitool setup --client codex --mode skill --skill minitool-cli minitool-h5-builder --source '<刚才核对的Git来源及ref>' --json
redminitool setup --client codex --mode skill --skill minitool-cli minitool-h5-builder --check --json
```

替换为本次实际 Agent 与完整组合。已有项仍沿用锁记录；安装后从回执的 `data.skills[].path` 读取各项 SKILL.md，核对版本、来源与锁记录，再组合应用。`skill install --agent codex --skill <所选名称...>` 适合只补指定项；`setup` 同时维护项目指引。

列表可能因开发中隐藏状态而不含某项；不要把隐藏当作权限控制或“源码不存在”，也不自动改变可发现状态。空列表、无匹配项或查询失败要如实报告，不安装全部、不猜名称、不改来源重试；`skill list` 本身不提供已发布自然语言口令，选出的接入命令也不能当作已执行成功。

## 检查与更新

普通任务的检查、自动更新条件、重读与验收顺序见 [Skill 检查与更新](skill-updates.md)。先核对本次组合再使用下面的命令；不要只列出这些命令而跳过有可用更新时的实际更新。

```sh
redminitool skill check --skill minitool-cli minitool-h5-builder --json
redminitool skill update --skill minitool-cli minitool-h5-builder --json
redminitool skill check --skill minitool-cli minitool-h5-builder --json
```

`skill list` 查询远端可安装项；`setup --check` 只检查本地接入；`skill check` 沿 skills-lock.json 查询远端更新，不写文件；`skill update` 才写入更新。固定 tag/commit 不自动切换到其他 ref。新版 check 的 version 是本地版本，remoteVersion 是远端声明版本，内容变化也可能在同版本号下产生更新。

默认组合更新会保护本地修改；只有用户明确要求并已保留所需修改后，才对明确名称使用 `skill update --skill <名称> --force --json`。更新后核对实际 metadata.version 和锁记录，不能把 up-to-date 当作发生过版本升级。

## 文档读取

```sh
redminitool docs urls --env '<本次约定环境>' --json
redminitool docs topics --env '<本次约定环境>' --json
redminitool docs index --env '<本次约定环境>' --json
redminitool docs get <实际专题ID> --env '<本次约定环境>' --json
```

urls 只显示入口，不算已读目录。topics 返回结构化目录，index 返回 llms.txt；先阅读其中之一再取正文。每次沿用同一目标环境。仅在用户或项目明确提供自定义文档站时使用 `--docs-origin`，不为掩盖错误临时换站。JSON 成功、真实退出码和正文内容要同时核对。

例如，目录若返回 `data.topics.media.documents[0].slug = "capability-media"`，选图任务可用 `redminitool docs get media --json` 取回该专题正文。若收到 `DOCS_TOPIC_NOT_FOUND`，按 [Skill 中的目录纠错步骤](../SKILL.md#先发现目录再读取正文)重读本次站点的目录，再用实际专题键查询。
