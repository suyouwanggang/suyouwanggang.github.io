# 易趋灵犀 EasyTrack Mind

易趋 EasyTrack 出品的个人独立版 AI 智能体工作台：基于易趋 AI 引擎 `et-ai`，用 GraalVM Native Image 编译为原生可执行文件，前端内嵌、SQLite 存储，无需安装 Java、Docker 或外部数据库。

- 易趋 EasyTrack 官网：<https://www.etppm.com/>
- 推广与下载页：<https://suyouwanggang.github.io/>
- GitHub Releases：<https://github.com/suyouwanggang/suyouwanggang.github.io/releases>

## 易趋 EasyTrack、et-ai 与易趋灵犀

- **易趋 EasyTrack**：企业级项目管理平台，长期服务于项目组合、研发管理、合同、工时、预算与协同等企业场景。
- **易趋 AI 引擎 et-ai**：沉淀在企业平台中的 AI 内核，负责对话主循环、拦截器链、能力注册与分发、确认与留痕。
- **易趋灵犀 EasyTrack Mind**：把 et-ai 产品化交付的形态，共享同一套引擎能力：可作为单文件独立版在个人电脑本地运行（本仓库当前提供的版本），也可作为企业 AI 中台部署，或深度集成进易趋 EasyTrack。

一句话：易趋 EasyTrack 提供企业级业务土壤与产品体系，et-ai 是其中沉淀出的 AI 引擎，易趋灵犀把这套引擎以独立版、企业 AI 中台或 EasyTrack 深度集成等形态交付落地。

## 下载 v1.0.0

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

## 引擎流程

1. **会话与上下文**：接收消息，装配系统提示词、历史会话、记忆与业务上下文，记录请求快照。
2. **理解与规划**：模型识别意图与约束，判断直接回答还是调用能力，并规划步骤。
3. **能力检索**：按意图在七类已注册能力中检索候选，取回参数定义与调用方式。
4. **确认与执行**：有副作用的动作先下发确认卡片，确认后由分派器路由到执行器。
5. **观测与回流**：执行结果、错误与日志回填上下文，模型继续推理、纠偏或补充调用。
6. **交付与留痕**：以流式回答、文件或网页应用交付结果，执行记录与监控指标可回查。

### 开发与扩展点

- **声明工具**：用 `@Tool` 声明工具名与用途，用 `@ToolParam` 描述参数、必填与别名，启动后进入工具注册表。
- **暴露平台 API**：通过 `@AiApiFunction` 或自定义 API 配置注册 `apiCode`，供对话与外部调用共享。
- **编写 Skill**：在技能目录中放置说明与脚本，启动扫描后注册为可复用流程。
- **接入协议生态**：在管理页配置 MCP 服务器或 A2A 远程智能体，纳入同一检索与调度链路。

## 特性

- **单文件原生可执行**：GraalVM Native Image 编译，无 JVM / Docker 依赖；前端资源内嵌在二进制中
- **本地优先**：服务仅监听本机，SQLite 与本地工作目录可备份、可迁移
- **完整 Agent 能力**：多轮对话、工具调用、Skill、脚本型 API、插件扩展、定时任务与运行监控
- **开放协议**：支持接入 MCP 服务器与远程 A2A 智能体
- **干净分发**：不携带供应商 Key 与本机个人数据；关闭调试信息，无 PDB / `.debug` 节 / 符号表

## 界面截图

网站「界面实录」使用本机全新实例自动截取的真实界面：

- `assets/screens/login.webp`：登录入口
- `assets/screens/tools.webp`：工具矩阵
- `assets/screens/scripts.webp`：脚本型 API
- `assets/screens/monitor.webp`：运行监控
- `assets/screens/api-ext.webp`：扩展 / API 项目
- `assets/screens/mcp.webp`：MCP 服务器
- `assets/screens/a2a.webp`：A2A 远程智能体
- `assets/screens/schedule.webp`：定时任务
- `assets/screens/agent.webp`：智能体
- `assets/screens/model-config.webp`：模型接入
- `assets/screens/connector.webp`：连接器
- `assets/screens/release.webp`：GitHub Release 页面

## 校验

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

## 授权

包内附带通用试用授权 `license/license.lic`，不绑定机器，有效期 2026-12-23 至 2027-02-21（60 天），覆盖日常对话、Skill、定时任务、AIGC、插件等常用能力。试用到期或需要正式授权，请联系发布者获取正式授权文件并替换程序目录 `license/` 下的 `license.lic`。

## 每日灵犀怎么更新

「每日灵犀」每天介绍一个具体特性：同一天打开网站看到的是同一条内容，第二天自动换成下一条。每条特性都可以点进详情页，查看真实截图、完整文档、相关特性与前后导航。

维护说明（给更新网站的人）：

- 新增一条特性：在 `daily.json` 的 `items` 中添加条目，并在 `features/` 下创建对应 `<id>.html` 详情页
- 修改已有特性的截图或文档：编辑对应 `features/<id>.html`；详情页样式在 `feature.css`
- 发布新版本：在 `changelog` 顶部追加一条动态
- 页面不需要后端或构建步骤，也不需要每天提交代码；同一天内容固定，跨天自动切换

## 本站开发

本站是纯静态页面，无构建依赖。直接打开 `index.html`，或在仓库根目录执行：

```bash
python -m http.server 4173
# 浏览器访问 http://localhost:4173/
```

推送到 `main` 分支后由 GitHub Pages 自动发布（仓库 Settings → Pages 选择 `main` / 根目录，或使用 `.github/workflows/pages.yml`）。
