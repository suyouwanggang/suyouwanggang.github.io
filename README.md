<p align="center">
  <img src="assets/favicon.svg" width="88" height="88" alt="易趋灵犀 EasyTrack Mind">
</p>

<h1 align="center">易趋灵犀 EasyTrack Mind</h1>
<p align="center"><strong>易趋 EasyTrack 出品的本地 AI 智能体工作台 —— 一个原生可执行文件，灵犀一点，想法直接落地。</strong></p>

<p align="center">
  <a href="https://suyouwanggang.github.io/"><img src="https://img.shields.io/badge/官网-推广与下载页-2f6fed" alt="官网"></a>
  <a href="https://suyouwanggang.github.io/docs/index.html"><img src="https://img.shields.io/badge/文档-使用与配置指南-0ea5e9" alt="文档"></a>
  <a href="https://github.com/suyouwanggang/suyouwanggang.github.io/releases"><img src="https://img.shields.io/badge/版本-v1.0.0-6c5ce7" alt="版本"></a>
  <br>
  <img src="https://img.shields.io/badge/平台-Windows%20%7C%20Linux-0ea5e9" alt="平台">
  <img src="https://img.shields.io/badge/运行时-GraalVM%20Native-6c5ce7" alt="运行时">
  <img src="https://img.shields.io/badge/交付-单个原生可执行文件-22c55e" alt="交付">
  <img src="https://img.shields.io/badge/数据-本地%20SQLite%20%2B%20本地目录-f59e0b" alt="数据">
  <img src="https://img.shields.io/badge/协议-MCP%20%7C%20A2A-ec4899" alt="协议">
</p>

---

**易趋灵犀（EasyTrack Mind）** 是易趋 EasyTrack 推出的**本地运行 AI 智能体工作台（AI Agent 平台）**：基于易趋 AI 引擎 `et-ai`，用 GraalVM Native Image 编译成**一个原生可执行文件**，前端资源与运行时全部内嵌，数据存本地 SQLite。**不用装 JVM、不用 Docker、不用外部数据库**，解压即用，模型 API Key、对话、记忆、技能、文件都留在你自己的电脑里。

它面向个人独立版、企业 AI 中台、深度集成进易趋 EasyTrack 三种交付形态，共享同一套引擎内核——本仓库发布的是**个人独立版**。

> 想把大模型变成能干事的事：查资料、读文件、写脚本、生成 PPT / PDF、调接口、跑定时任务、管项目数据——而且数据不出本机。这就是易趋灵犀。

## 目录

- [核心亮点](#核心亮点)
- [界面实录](#界面实录)
- [操作实录](#操作实录)
- [易趋 EasyTrack、et-ai 与易趋灵犀](#易趋-easytracket-ai-与易趋灵犀)
- [七类能力形态](#七类能力形态)
- [一次请求如何被处理](#一次请求如何被处理)
- [下载与快速开始](#下载与快速开始)
- [校验发布包](#校验发布包)
- [授权说明](#授权说明)
- [常见问题](#常见问题)
- [相关链接](#相关链接)

## 核心亮点

| 亮点 | 说明 |
|---|---|
| **单文件原生可执行** | GraalVM Native Image 编译，Windows / Linux 一个文件启动；不依赖 JVM、Docker、Node 或外部数据库 |
| **本地优先，数据可控** | 只监听本机，SQLite 与工作目录可备份、可迁移；对话、记忆、文件与凭据都在本地，模型接口由你自选（BYOK） |
| **完整的 AI Agent 能力** | 多轮对话、工具调用、子智能体、Skill、脚本型 API、插件扩展、确认卡片、定时任务、运行监控，一个工作台全部具备 |
| **七类能力统一调度** | API、Tool、Agent、Skill、MCP、A2A、脚本统一注册、按意图检索与分派，对话与外部系统复用同一套能力 |
| **开放协议生态** | 原生支持接入 MCP 工具服务器与远程 A2A 智能体，不锁定单一模型或工具生态 |
| **可审计、可确认** | 有副作用的动作先发确认卡片；执行日志、请求快照、监控指标可回查 |
| **干净分发** | 不携带供应商 Key 与本机个人数据；关闭调试信息，无 PDB / `.debug` 节 / 符号表 |

## 界面实录

所有截图均为本机全新实例的真实界面：

<table>
  <tr>
    <td align="center"><img src="assets/screens/login.webp" alt="登录入口"><br><sub>登录入口</sub></td>
    <td align="center"><img src="assets/screens/tools.webp" alt="工具矩阵"><br><sub>工具矩阵</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="assets/screens/sub-agent-agents.webp" alt="AI 智能体"><br><sub>AI 智能体</sub></td>
    <td align="center"><img src="assets/screens/confirm-card.webp" alt="确认卡片"><br><sub>确认卡片</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="assets/screens/monitor-dashboard.webp" alt="运行监控"><br><sub>运行监控</sub></td>
    <td align="center"><img src="assets/screens/schedule-list.webp" alt="定时任务"><br><sub>定时任务</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="assets/screens/mcp-list.webp" alt="MCP 服务器"><br><sub>MCP 服务器</sub></td>
    <td align="center"><img src="assets/screens/a2a-servers.webp" alt="A2A 远程智能体"><br><sub>A2A 远程智能体</sub></td>
  </tr>
</table>

更多界面与每个特性的完整介绍见推广站「界面实录」「特性」与文档中心。

## 操作实录

以下视频录制自真实运行的易趋灵犀界面（测试数据，4–5 倍速剪辑），完整呈现从输入一句需求到交付结果的过程：

![项目进度分析：一句话汇总本月负责的项目进度，标出风险并给出下周建议](assets/demos/demo-report.gif)

<table>
  <tr>
    <td align="center"><a href="assets/demos/demo-report.mp4"><img src="assets/demos/demo-report.webp" alt="项目进度分析操作实录"></a><br><sub>项目进度分析 · 12 秒（MP4）</sub></td>
    <td align="center"><a href="assets/demos/demo-todo.mp4"><img src="assets/demos/demo-todo.webp" alt="待办与逾期整理操作实录"></a><br><sub>待办与逾期整理 · 18 秒（MP4）</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="assets/demos/demo-gantt.mp4"><img src="assets/demos/demo-gantt.webp" alt="甘特图与延期风险操作实录"></a><br><sub>甘特图与延期风险 · 11 秒（MP4）</sub></td>
    <td align="center"><a href="assets/demos/demo-ppt.mp4"><img src="assets/demos/demo-ppt.webp" alt="生成周会 PPT 操作实录"></a><br><sub>生成周会 PPT · 48 秒（MP4）</sub></td>
  </tr>
</table>

也可以在推广站 [操作实录](https://suyouwanggang.github.io/#demos) 中在线观看全部视频。

## 易趋 EasyTrack、et-ai 与易趋灵犀

- **易趋 EasyTrack**：企业级项目管理平台，长期服务于项目组合、研发管理、合同、工时、预算与协同等企业场景。
- **易趋 AI 引擎 et-ai**：沉淀在企业平台中的 AI 内核，负责对话主循环、拦截器链、能力注册与分发、确认与留痕。
- **易趋灵犀 EasyTrack Mind**：把 et-ai 产品化交付的形态，共享同一套引擎能力：可作为单文件独立版在个人电脑本地运行（本仓库当前提供的版本），也可作为企业 AI 中台部署，或深度集成进易趋 EasyTrack。

一句话：易趋 EasyTrack 提供企业级业务土壤与产品体系，et-ai 是其中沉淀出的 AI 引擎，易趋灵犀把这套引擎以独立版、企业 AI 中台或 EasyTrack 深度集成等形态交付落地。

## 七类能力形态

统一注册到能力注册中心，供模型按意图检索与调度：

| 形态 | 说明 |
|---|---|
| **API** | 以 `apiCode` 标识的可调用接口，既服务对话，也可被外部系统或脚本复用 |
| **Tool** | 封装单一动作的本地工具，覆盖文件、检索、生成、数据处理等 |
| **Agent** | 带角色与任务边界的执行单元；复杂任务可拆给子 Agent，支持后台运行与结果回传 |
| **Skill** | 用目录、说明与脚本沉淀的可复用流程，例如 PPT 生成、PDF 处理、Mermaid 图表 |
| **MCP** | 通过 Model Context Protocol 接入外部工具服务器，发现并调用其工具 |
| **A2A** | 通过 Agent-to-Agent 协议连接远程智能体，把任务委派给外部 Agent |
| **脚本** | 把 Python 等脚本封装为 API，注册后与内置能力同等参与检索与调度 |

## 一次请求如何被处理

1. **会话与上下文**：接收消息，装配系统提示词、历史会话、记忆与业务上下文，记录请求快照。
2. **理解与规划**：模型识别意图与约束，判断直接回答还是调用能力，并规划步骤。
3. **能力检索**：按意图在七类已注册能力中检索候选，取回参数定义与调用方式。
4. **确认与执行**：有副作用的动作先下发确认卡片，确认后由分派器路由到执行器。
5. **观测与回流**：执行结果、错误与日志回填上下文，模型继续推理、纠偏或补充调用。
6. **交付与留痕**：以流式回答、文件或网页应用交付结果，执行记录与监控指标可回查。

模型只负责思考，拦截器、注册中心与分派器负责秩序、路由与执行。

### 开发与扩展点

- **声明工具**：用 `@Tool` 声明工具名与用途，用 `@ToolParam` 描述参数、必填与别名，启动后进入工具注册表。
- **暴露平台 API**：通过 `@AiApiFunction` 或自定义 API 配置注册 `apiCode`，供对话与外部调用共享。
- **编写 Skill**：在技能目录中放置说明与脚本，启动扫描后注册为可复用流程。
- **接入协议生态**：在管理页配置 MCP 服务器或 A2A 远程智能体，纳入同一检索与调度链路。

## 下载与快速开始

### 下载 v1.0.0

| 平台 | 文件 | 链接 |
|---|---|---|
| Windows x64 | `pm-ai-win-x64.zip` | <https://github.com/suyouwanggang/suyouwanggang.github.io/releases/latest/download/pm-ai-win-x64.zip> |
| Linux x64（glibc ≥ 2.34） | `pm-ai-linux-x64.tar.gz` | <https://github.com/suyouwanggang/suyouwanggang.github.io/releases/latest/download/pm-ai-linux-x64.tar.gz> |

### 快速开始

**Windows**

1. 解压 `pm-ai-win-x64.zip`
2. 双击 `run.bat`（默认监听 8000，被占用时自动顺延到 8010）
3. 浏览器访问 <http://localhost:8000/pm/>，按页面提示登录并配置模型 API Key

**Linux**

```bash
tar -xzf pm-ai-linux-x64.tar.gz
cd pm-ai-linux-x64
./run.sh
# 浏览器访问 http://localhost:8000/pm/
```

首次启动时初始管理员账号会改为当前系统用户名（或保留 `admin`），默认密码 `admin123`，首次登录会提示修改。模型 API Key 需在「管理后台 → 模型接入」自行配置，随包不携带任何供应商密钥。

包内结构：

- `pm-ai.exe` / `pm-ai`：原生主程序，包含运行时、引擎与内嵌前端
- `run.bat` / `run.sh`：启动脚本
- `data/`：本地 SQLite 数据目录，保存会话、记忆与配置
- `ai-data-root/`：运行时数据目录，保存文件与技能资源等
- `license/`：授权目录，公开包内置试用授权

升级时保留 `data/`、`ai-data-root/` 与 `license/` 即可保留会话与配置。

## 校验发布包

Releases 中提供 `SHA256SUMS.txt`、`SHA256SUMS.txt.asc` 与发布公钥 `pm-ai-release-key.asc`。

发布公钥指纹：

```text
679829F19AFCF57309AD1E385D817847771C01F2
```

```bash
gpg --import pm-ai-release-key.asc
gpg --verify SHA256SUMS.txt.asc SHA256SUMS.txt
sha256sum -c SHA256SUMS.txt
```

Windows 可使用 `certutil -hashfile pm-ai-win-x64.zip SHA256` 核对摘要。

## 授权说明

包内附带通用试用授权 `license/license.lic`，不绑定机器，有效期 2026-12-23 至 2027-02-21（60 天），覆盖日常对话、Skill、定时任务、AIGC、插件等常用能力。试用到期或需要正式授权，请联系发布者获取正式授权文件并替换程序目录 `license/` 下的 `license.lic`。

## 常见问题

**易趋灵犀是什么？**
易趋灵犀（EasyTrack Mind）是易趋 EasyTrack 出品的本地 AI 智能体工作台，把大模型、工具调用、Skill、MCP / A2A、定时任务与运行监控装进一个原生可执行文件，在本机运行。

**需要安装 Java、Docker 或数据库吗？**
不需要。程序已内置运行时与前端，数据使用本地 SQLite，Windows / Linux 解压即用。

**会把我电脑里的数据上传吗？**
不会。服务仅监听本机，对话、记忆、文件与配置保存在本地；只有你主动配置的模型接口或外部 MCP / A2A 服务会收到对应请求。

**可以用哪些大模型？**
在「管理后台 → 模型接入」配置自己的模型接口与 API Key，随包不携带任何供应商密钥。

**和易趋 EasyTrack 是什么关系？**
易趋灵犀是易趋 AI 引擎的产品化形态，共享同一套引擎能力：既能以单文件独立版本地运行，也可作为企业 AI 中台部署，或深度集成进易趋 EasyTrack。

**能接入外部工具和远程智能体吗？**
能。支持 MCP 工具服务器与 A2A 远程智能体，以及 Skill、脚本型 API、插件扩展。

## 相关链接

- 推广与下载页：<https://suyouwanggang.github.io/>
- 文档中心：<https://suyouwanggang.github.io/docs/index.html>
- GitHub Releases：<https://github.com/suyouwanggang/suyouwanggang.github.io/releases>
- 易趋 EasyTrack 官网：<https://www.etppm.com/>

---

<sub>关键词：易趋灵犀、EasyTrack Mind、易趋 EasyTrack、本地 AI 智能体、AI Agent 工作台、AI 智能体平台、私有化 AI、本地部署大模型、单文件绿色版、免安装、GraalVM Native Image、MCP、A2A、Agent、Skill、Tool、项目管理 AI、企业 AI 中台、数据本地存储、BYOK。</sub>
