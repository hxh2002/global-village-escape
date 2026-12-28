# 检查并更新本次 Skill 组合

普通开发任务默认使用所跟踪来源的最新可用内容。本流程只更新本次实际使用的 Skill，保护本地修改，并尊重明确固定的版本与测评快照。

## 1. 确定范围与来源

先读项目使用指引和 skills-lock.json，选出 CLI 基础 Skill 与当前业务 Skill。不要把锁文件中的所有第三方 Skill 无差别更新。

需要按新意图寻找业务能力时，先按 [远端发现与意图匹配](commands.md#远端发现与意图匹配) 查询真实 `skill list`；下表只是组合示例，不替代当前目录描述、来源和用户明确指定的范围。

| 任务 | 典型组合 |
| --- | --- |
| 通用 H5 | minitool-cli、minitool-h5-builder |
| 官方创作发布 | 上述两项加 minitool-official-publish-bar |
| 年度诗篇 | 上述基础两项加 minitool-official-annual-poem |

后续 check/update 不传 --source，沿用各项锁记录的来源与 ref。跟踪分支表示可以检查该分支最新内容；固定 tag/commit 只检查对应固定内容，不擅自切到 main、beta 或其他来源。缺少安装或锁记录时先报告并按本次口令重新 Setup，不能冒充已可追踪。

## 2. 检查真实远端版本

以下以通用 H5 为例，其他场景替换为完整组合，在目标项目根目录执行；其他目录使用 --project 指定已有项目：

```sh
redminitool skill check --skill minitool-cli minitool-h5-builder --json
```

读取 data.skills 的每一项。version 是本地版本，remoteVersion 是有更新时可用的远端声明版本；updateAvailable 判断实际内容变化，不能只比较显示文案。

| 结果 | 下一步 |
| --- | --- |
| 全部 up-to-date，updateAvailable=false | 复用本次跟踪来源的当前内容，不声称发生升级 |
| updateAvailable=true、没有 local-modified，且任务允许更新 | 核对可用的新旧版本后更新同一组合 |
| 任一项 local-modified | 默认不更新整个组合；列出修改项并保留文件与锁记录。只想更新未修改项时须有明确范围，不能静默缩小组合 |
| not-installed 或锁记录缺失 | 按原口令补齐 Setup；不得把缺项当作最新 |
| remoteVersionError、网络失败或版本未声明 | 报告无法确认远端版本；保留已有内容与真实更新状态，不编造版本或回执 |
| 远端版本低于本地、来源或 ref 与要求不符 | 报告回退或来源问题，保留当前安装，不自动降级或换源 |

用户明确固定版本或正在验证发布快照时，即使远端分支后来发生变化也不自动更新；在结果中注明本次验证的是哪一版。

## 3. 普通任务有更新时执行更新

远端版本已核对、整个所选组合无本地修改且没有版本锁定时，直接更新；无需为了这次常规更新重复询问。保持原来源和 ref：

```sh
redminitool skill update --skill minitool-cli minitool-h5-builder --json
redminitool skill check --skill minitool-cli minitool-h5-builder --json
```

核对真实退出码、ok 和逐项状态。只有 update 成功且文件与锁记录对应，才能报告更新成功。分支在检查后继续变化时，以实际安装内容为准，报告前后版本，不无限重试。

同版本号内容改变时，说明版本号未变，核对 computedHash；不要虚构一个更高版本号。更新失败保留原始错误，不自动 --force、不删除安装目录、不改锁文件绕过检查。

## 4. 重读并验证更新结果

```sh
cat .agents/skills/minitool-cli/SKILL.md
cat .agents/skills/minitool-h5-builder/SKILL.md
cat skills-lock.json
redminitool setup --client codex --mode skill --skill minitool-cli minitool-h5-builder --check --json
```

这是 Codex 路径示例，其他 Agent 使用安装回执中的实际路径和实际 --client。逐项记录旧版 → 新版、来源/ref、安装路径和 computedHash；元数据缺失或 Setup 检查异常如实报告，不自行修饰为成功。重新读取更新后的 CLI 基础 Skill 和本次业务 Skill，再按最新指引发现文档目录、选择正文、开始实现。

## 5. 本地修改与显式覆盖

```sh
# 仅在已备份且用户明确允许覆盖这一项后执行
redminitool skill update --skill minitool-official-publish-bar --force --json
```

覆盖范围必须明确。普通“尽量使用最新版”不等于授权丢弃本地修改；不能给整个组合默认追加 --force。
