# MiniTool CLI 接入

现有小工具命令入口是 `redminitool`。使用已安装版本的 `--help` 核实可用命令和参数。

| 需求 | 入口 |
| --- | --- |
| 本地模拟器 | `redminitool dev --dir ./dist` |
| 创服工作台 | `redminitool inspect --no-open --json`，从 stderr 的 `INSPECT_READY` 取工作台地址 |
| 查询能力配置或版本 | `redminitool config`、`redminitool status --app-id <id>`、`redminitool history --app-id <id>` |
| 校验上传命令 | `redminitool upload --file ./app.zip --type pkg --dry-run --json` |
| 校验预览或提审参数 | `redminitool preview --file ./preview.json --dry-run`、`redminitool submit --file ./submit.json --dry-run` |

用户只要求生成 ZIP 时，在本地完成产物与校验即可。平台操作使用目标环境与已授权的账号，实际上传、创建预览或送审前核对用户授权和产物。项目内配置及外部能力的实际权限以平台回读为准。

在线章节使用 [召回命令](recall.md)。`docs get --json` 回显实际正文修订号，可作为交付引用。

Skill 在独立的 `minitool-public-skill` 仓库维护，通过 Vercel Skills 的 Git 链路独立更新。使用支持 Git 下发的 CLI 时，运行 `redminitool skill install --source https://github.com/red-minitool/minitool-public-skill.git#main --agent codex --json` 安装，再用 `redminitool skill check --json` 检查、`redminitool skill update --json` 更新。Git 来源、ref、目录和内容摘要由 Vercel Skills 写入 `skills-lock.json`；已有安装沿用该记录，无需为 Skill 内容更新重新发布 CLI。

安装时可用 `--source <git-url>#<ref>` 指定可访问的 Git 来源及分支或标签，也可设置 `REDMINITOOL_SKILL_SOURCE`。CLI 的 npm 内外源只控制 CLI 包及依赖的下载，不控制 Skill Git 来源。

`redminitool setup --client codex` 通过同一 Vercel Skills Git 链路安装 Skill，并生成项目使用指引；首次安装可加 `--source <git-url>#<ref>`。后续使用 `skill check/update` 沿锁文件来源更新。旧随包副本或手动安装未记录 Git 来源时，先备份并移除旧副本，再重新安装；不要直接覆盖本地修改。开发分支安装时显式指定 `#beta`。

## 核对 Skill 更新结果

在已安装 Skill 的项目中运行 `redminitool skill check --json`。`data.status` 为 `update-available` 表示锁定来源有内容更新，为 `up-to-date` 表示当前内容一致；出现 `local-modified` 时先备份本地改动并核对差异。

先用 `redminitool skill update --help` 确认 CLI 支持本地修改保护。支持该功能的 CLI 默认阻止覆盖本地修改；备份后确实需要恢复远端内容时，显式指定 `--force`，运行 `redminitool skill update --force --json`。远端无版本变化时也可强制恢复已修改的内容。`local-modified` 与 `updateAvailable: true` 可以同时出现，分别表示本地修改和远端更新。

需要更新时运行 `redminitool skill update --json`，核对回执中的实际版本、安装目录的 `SKILL.md` 和本次变更文件，以及 `skills-lock.json` 的内容摘要。更新成功后再次运行 `redminitool skill check --json`，确认变为 `up-to-date`。没有实际版本变化时，不将该结果描述为完成了版本升级。

检查和更新沿用锁文件记录的 Git 来源与 ref。固定到提交或未变动标签的安装不会跟随其他分支的新提交；确认测试分支与实际安装来源一致后，再判断远端更新是否可见。
