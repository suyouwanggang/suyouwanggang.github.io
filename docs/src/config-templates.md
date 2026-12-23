按部署形态的最小差异模板（**不是**完整 `config.yml`，需合并到 `homedir/config/config.yml` 同名键覆盖）。
手册正文见[部署推荐配置](./deploy-config.html)与前端「配置与实施手册」；模型接入与用途在管理页配置，不在这些文件中。

## 适用版本说明

| 版本 | 配置位置 | 说明 |
|---|---|---|
| **企业版**（ET-AI） | `homedir/config/config.yml` | 下方 4 个模板均适用于企业版：单机 `standalone.yml`、多机共享盘 `shared-disk.yml`、共享盘 + Redis `shared-disk-redis.yml`、S3 + Redis `s3-redis.yml` |
| **独立版（个人版）**（易趋灵犀 EasyTrack Mind） | 发布包根目录 `application-release.yml` | 单机部署、内置 SQLite，不支持多节点、共享盘、Redis 集群总线与 S3 对象存储，**不使用**上述 4 个模板；默认值在程序内置的 `application.yml` 中，`application-release.yml` 只覆盖需要改的项（键名与企业版相同） |

> 独立版通常无需改动配置即可启动：端口、数据目录与文件路径由启动脚本和发布包默认值确定（`server.port: 8000`，端口被占用时在 8000~8010 自动顺延；数据在 `data/ppm_ai.db` 与 `ai-data-root/`；授权文件 `license/license.lic`）。需要修改时在 `application-release.yml` 写同名键覆盖，例如关闭某个功能开关或改文档转换服务地址。

## 企业版模板

| 文件 | 形态 | 关键差异 |
|---|---|---|
| `standalone.yml` | 单机 | data-dir 本地；storage=local；embedding-store=file；client-config.store=file；无 Redis |
| `shared-disk.yml` | 多机 + 共享盘 ai-data-root（无 Redis） | data-dir 共享挂载；embedding-store=db；client-config.store=db；storage=local |
| `shared-disk-redis.yml` | 多机 + Redis + 共享盘 ai-data-root | 在上一档基础上配 `ai.cluster.redis.*`，版本轮询可放宽到 5m |
| `s3-redis.yml` | 多机 + Redis + S3（无共享盘） | data-dir 各节点本地；storage=s3 + `ai.storage.s3.*`；需 `et-ai-s3` 扩展与 `-Dloader.path=lib`；embedding-store/client-config=db；Redis |

## 使用（企业版）

1. 选对应形态的模板，复制到现场 `homedir/config/config.yml` 合并（同名键覆盖）；
2. 替换所有 `<...>` 占位符；**不要把真实密钥/内网地址提交到仓库**；
3. 多节点要求除 `ai.config.server-url`（可按节点填服务端本机可达的地址，内网/回环优先，或统一填服务端可稳定访问的入口）外配置一致；仅无 Redis 的 `shared-disk.yml` 需要网关按登录用户做会话粘性，含 Redis 的模板网关无需粘性；
4. 改完重启（数值类配置启动绑定）；
5. 按手册「上线验证」逐项验证。

## 完整配置清单（按适用版本）

「适用版本」列含义：

- **通用**：独立版（个人版）与企业版都适用，键名相同、写在同一层级；
- **独立版**：仅独立版（个人版）的启动层/打包配置；
- **企业版**：多节点部署、集群总线、对象存储等企业版能力；独立版为单机 SQLite，无需配置。

括号内注明两版默认值不同的项，未注明时默认值两版一致。完整调优项（上下文裁剪阈值、计价单价、记忆注入条数等）以交付包内置 `application.yml`（独立版）与前端「配置与实施手册」（两版共用引擎）为准。

### 1. 启动与访问

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `server.port` | `8000` | HTTP 端口；独立版启动脚本在 8000~8010 自动顺延 | 独立版 |
| `server.servlet.context-path` | `/pm` | 访问前缀 | 独立版 |
| `pmai.web-root` | `file:./web/`（原生包 `classpath:/web/`） | 前端静态资源目录 | 独立版 |
| `pmai.license.file` | `license/license.lic` | 离线授权文件 | 独立版 |
| `spring.datasource.url` | `jdbc:sqlite:data/ppm_ai.db?...` | 内置 SQLite 数据库（单文件） | 独立版 |
| `logging.file.name` | `logs/ppm.log` | 运行日志文件（20 MB 滚动，保留 7 份） | 独立版 |
| `com.easytrack.pm.config.xml.url.home` | `/pm` | 站内相对根路径 | 通用 |
| `com.easytrack.pm.config.xml.url.home-temp` | 空（独立版 `http://localhost:8000/pm`） | 对外访问地址（含 contextPath）：外链、OAuth 回调、无请求上下文兜底 | 通用 |
| `ai.config.server-url` | 空 | 服务端自己调本系统 API 的地址（内网/回环优先）；多节点不要求一致 | 通用 |
| `ai.config.disable-ai` | `true`（独立版 `false`） | AI 总开关；企业版必须显式设 `false`，否则退化为纯聊天（无工具） | 通用 |
| `ai.config.name` | `et` | 工具前缀 / AI 实例名；一套环境一个前缀 | 通用 |
| `ai.personal.mode` | `false` | **独立版必须为 `true`**：启用个人版文件存储、角色模板与能力描述 | 独立版 |
| `ai.config.data-dir` | 空（`{homedir}/ai-data-root`） | AI 数据根；单机留空；共享盘形态各节点指向同一挂载 | 通用 |
| `ai.config.tool-timeout-seconds` | `300`（独立版 `600`） | 单次工具调用总时限（秒） | 通用 |
| `ai.config.api-timeout-seconds` | `180` | 单次 API HTTP 往返超时（秒） | 通用 |
| `ai.config.tts.enabled` / `tts.provider` | `false` / `local`（独立版 `true`） | 前端语音按钮；`local` 离线 piper / `remote` 按量模型 | 通用 |
| `ai.a2a.server.enabled` | `false`（独立版 `true`） | 是否作为 A2A Server 对外暴露（是否可用还受授权特性控制） | 通用 |
| `ai.schedule.notify.mode` | `message`（独立版 `file`） | 定时任务结果通知：`message` 站内消息 / `file` 落文件 | 通用 |

### 2. 部署形态与存储

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `ai.storage.type` | `local` | `local`（本地/共享盘）/ `s3`（对象存储，需部署 `et-ai-s3` 扩展） | 企业版 |
| `ai.storage.s3.endpoint` | 空 | S3 兼容服务地址 | 企业版 |
| `ai.storage.s3.bucket` | `et-ai` | 存储桶；不存在时启动自动创建（需建桶权限） | 企业版 |
| `ai.storage.s3.access-key` / `secret-key` | 空 | 访问凭据（匿名测试环境可留空） | 企业版 |
| `ai.storage.s3.region` | `us-east-1` | 区域名 | 企业版 |
| `ai.storage.s3.put-max-attempts` / `put-retry-backoff-ms` | `2` / `300` | 上传重试次数（含首次）与重试等待 | 企业版 |
| `ai.storage.backfill-on-startup` / `backfill-delay-seconds` | `false` / `300` | **升级一次性开关**：本地缓存回填到对象存储，完成后改回 `false` | 企业版 |
| `ai.config.embedding-store` | `file` | 向量存储：`file`（数据根 JSON）/ `db`（`ai_embedding` 表）；多节点必须 `db` | 通用（多节点 `db` 为企业版要求） |
| `ai.client-config.store` | `file` | MCP/A2A 配置存储：`file` / `db`；多节点必须 `db` | 通用（多节点 `db` 为企业版要求） |
| `ai.client-config.import-from-file` / `import-delay-seconds` | `false` / `60` | **升级一次性开关**：file→db 导入，完成后改回 `false` | 企业版 |
| `ai.cluster.redis.host` | 空 | 集群总线 Redis 地址；留空可回退平台 Redis；多节点形态 ③④ 配置，形态 ④ 必须启用 | 企业版 |
| `ai.cluster.redis.port` | `6379` | 端口 | 企业版 |
| `ai.cluster.redis.database` | `1` | 独立连接建议单独 database | 企业版 |
| `ai.cluster.redis.username` / `password` | 空 | 认证 | 企业版 |
| `ai.cluster.redis.timeout` | `3s` | 连接超时 | 企业版 |
| `spring.data.redis.enabled` | `false` | 复用平台 Redis（与 `ai.cluster.redis.host` 二选一） | 企业版 |
| `ai.capability-version-poll-delay` / `initial-delay` | `30s` / `60s` | 能力版本轮询；有 Redis 时可放宽到 `5m` 作兜底 | 通用 |
| `ai.model-config.poll-delay` / `poll-initial-delay` | `30s` / `60s` | 模型配置版本轮询（有 Redis 时作兜底） | 通用 |
| `ai.cache-file-expire-days` / `ai.cache-temp-expire-hours` | `30` / `2` | 文件缓存有效期（天）/ 临时中转文件有效期（小时） | 通用 |
| `ai.shared-file.manifest-cache-ttl-seconds` | `30` | 共享目录文件清单缓存秒数 | 通用 |
| `ai.file-store.*`（如 `pointer-cache-ttl-seconds: 60`） | 见配置 | 分布式文件存储（能力/插件源文件跨节点同步）的保留期与重试调优；开启对象存储后自动启用 | 企业版 |
| `ai.plugin.deps.enabled` | `true` | 插件目录含 `requirements.txt` / `package.json` 时自动安装依赖 | 通用 |
| `ai.plugin.deps.wait-seconds` / `install-timeout-seconds` / `max-parallel` | `120` / `300` / `2` | 依赖安装等待、单次超时与并行数 | 通用 |

### 3. 能力开关、插件与联网搜索

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `ai.config.disable-skill` | `false` | 关闭 Skill（含脚本/沙箱工具） | 通用 |
| `ai.config.disable-scanner` | `false` | 关闭启动扫描（能力注册表等） | 通用 |
| `ai.config.disable-pre-warmer` | `false` | 关闭 npm/pip/Chrome 依赖预热 | 通用 |
| `ai.plugin.enabled` / `ai.plugin.dir` | `true` / 空（独立版 `./plugins`） | 插件加载开关与插件目录 | 通用 |
| `ai.plugin.watch.enabled` / `debounce-seconds` | `false` / `60` | 插件目录热更新与防抖 | 通用 |
| `ai.search.enabled` | `false`（独立版 `true`） | 联网搜索工具开关 | 通用 |
| `ai.search.provider` | `tavily`（独立版发布包 `auto`） | 默认服务商编码；`auto` 自动聚合已配凭据的服务商 | 通用 |
| `ai.search.default-max-results` / `timeout-ms` / `max-retries` | `5` / `15000` / `2` | 返回条数、超时与重试 | 通用 |
| `ai.search.providers.<编码>.api-key` / `api-keys` / `base-url` / `auth-user` / `auth-password` | 空（独立版发布包全部留空） | 各服务商凭据（`tavily`、`bocha`、`exa`、`deepseek`、`tencent`、`baidu`、`tj`、`github`、`searxng`）；独立版客户在管理页配置 | 通用 |

### 4. 模型调用、上下文与快照

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `ai.chat.failover.enabled` / `max-attempts` | `false` / `1`（独立版 `true`） | 模型故障转移：拿不到 200 时换同能力模型重试；流式开始后不再换 | 通用 |
| `ai.chat.max-tool-rounds` | `80` | 单次对话工具调用最大轮次（硬上限，范围 `1~500`，越界回退默认/钳制上限）；复杂工作流可适当调大 | 通用 |
| `ai.chat.request-dump-enabled` / `request-dump-ttl-days` | `false` / `3`（独立版 `true`） | 每轮请求体写数据根 `dump/`（排查缓存前缀断裂）及保留天数 | 通用 |
| `ai.request-snapshot.enabled` / `save-per-round` / `max-size` / `ttl-days` / `quota` | `true` / `true` / `30720` / `30` / `0` | 请求输入快照；`quota=0` 不启用条数配额，仅按 TTL 清理 | 通用 |
| `ai.context-snapshot.max-history-pairs` | `5` | 上下文快照匹配的最大历史问答对数 | 通用 |
| `ai.chat.summary-enabled` | `false` | 大工具结果/文档的独立 AI 摘要（默认不启用，不可达自动回退规则压缩） | 通用 |
| `ai.summary.type` / `url` / `model` / `api-key` | `ollama` / `http://localhost:11434/api/generate` / `llama3.1:8b` / 空 | 独立摘要客户端（`ollama` / `openai`） | 通用 |
| `ai.summary.timeout.connect` / `read` | `10` / `100` | 摘要模型连接/读取超时（秒） | 通用 |
| `ai.config.embedding-base-url` / `embedding-model` / `embedding-api-key` | 百炼兼容地址 / `text-embedding-v3` / 空 | 远程 embedding（配了 `api-key` 即切换）；不配则用本地 ONNX | 通用 |
| `ai.api.selector.type` | `enhanced` | 能力检索策略（不要改为 `smart`） | 通用 |

### 5. Docker 沙箱与文档转换

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `ai.skill.security.sandbox-mode` | `none` | `none` / `process-tree` / `unshare-net` / `docker`；生产建议 `docker` | 通用 |
| `ai.skill.security.container-runtime` | `docker` | `docker` / `podman` / `nerdctl`（本地 socket 可换） | 通用 |
| `ai.skill.security.docker-container-name` | `et-skill-sandbox` | 沙箱容器名（也是多目标池省略 `container-name` 时的缺省值） | 通用 |
| `ai.skill.security.docker-workspace-path` | `/workspace` | 容器内工作区根（多目标池省略 `workspace-path` 时的缺省值） | 通用 |
| `ai.skill.security.docker-host` | 空 | 单宿主远程地址 `ssh://用户@IP:端口`；空=本地 Docker；配了 `docker-hosts` 时忽略 | 通用 |
| `ai.skill.security.docker-hosts` | `[]` | 多目标池列表（每项 `host` 必填、`container-name` / `workspace-path` 可选）；所有 ET 节点必须一致；独立版单机通常不用 | 通用（多宿主池面向企业集群） |
| `ai.skill.security.docker-host-route-key` | `user` | `user` 按（公司, 用户）路由；`company` 按公司（仅多公司模式，否则告警并按 `user`） | 通用 |
| `ai.skill.security.docker-failover-mode` | `ai` | `ai` 不可达时拦截并提示 AI 用 `X-Sandbox-Node` 切换；`auto` 路由层自动避让 | 通用 |
| `ai.skill.security.docker-health-check-interval-ms` | `60000` | 目标健康探测周期 | 通用 |
| `ai.skill.security.docker-health-check-initial-delay-ms` | `5000` | 启动后首次探测延迟 | 通用 |
| `ai.skill.security.docker-health-check-timeout-ms` | `3000` | 单次探测超时 | 通用 |
| `ai.skill.security.docker-health-fail-threshold` | `2` | 运行期连续失败几次判不可达（启动首探失败一次即不可达） | 通用 |
| `ai.skill.security.host-map` | `{}` | 容器内浏览器渲染的域名解析映射（容器可达 IPv4 → 域名列表） | 通用 |
| `ai.skill.security.allowed-commands` | `[]` | 命令名白名单；空=不限制（默认不建议收紧） | 通用 |
| `ai.skill.security.max-cpu-seconds` / `max-memory-mb` / `max-processes` / `max-concurrent-shells` | `60` / `512` / `50` / `8` | 单进程资源上限与并发 shell 数 | 通用 |
| `ai.skill.security.max-file-size-mb` | `100`（独立版 `500`） | 单文件大小上限 | 通用 |
| `ai.skill.security.exec-timeout-seconds` / `shell-timeout-seconds` / `docker-timeout-seconds` | `120` / `60` / `120`（独立版前两项 `600` / `300`） | 脚本执行 / 非 docker 命令 / docker 命令超时 | 通用 |
| `ai.skill.security.max-run-code-per-user` / `max-daily-process-executions-per-user` / `max-concurrent-ai-sessions-per-user` | `3` / `0` / `0` | 用户级并发与每日执行上限（0=不限） | 通用 |
| `ai.skill.security.prewarm-threads` | `2`（独立版 `1`） | 依赖预热线程数 | 通用 |
| `ai.skill.security.base-pip-packages` / `base-npm-packages` / `base-system-packages` | 内置列表 | 预热依赖包（整体覆盖默认列表，漏项会缺能力） | 通用 |
| `ai.skill.security.pip-mirror-url` / `npm-mirror-url` / `puppeteer-download-base-url` | 内置镜像 | 依赖与浏览器下载源 | 通用 |
| `ai.mcp.stdio.containerized` / `container` / `docker-host` / `container-runtime` / `working-dir` | `false` / 空 | stdio MCP 容器化运行及回退项（空=回退沙箱配置） | 通用 |
| `ai.pandoc.api.endpoint` | `http://localhost:3005`（独立版 `http://127.0.0.1:3005`） | 文档转换服务（Pandoc + Mermaid）地址 | 通用 |
| `ai.pandoc.api.secret` | 见配置（独立版 `application.yml`） | 文档转换服务签名密钥，须与服务端一致 | 通用 |
| `ai.video.max-concurrent` / `ai.ollama.check-interval-min` / `ai.hook.skip-prefixes` | `3` / `10` / 空 | 视频生成并发 / Ollama 可用性检查间隔 / 请求钩子额外跳过前缀 | 通用 |

### 6. 观测、留存与事件外送

| 配置键 | 默认 | 说明 | 适用版本 |
|---|---|---|---|
| `ai.config.exec-log-retain-days` | `180` | 执行日志保留天数（0/负=不清理） | 通用 |
| `ai.config.exec-log-archive-enabled` / `archive-batch-size` / `archive-max-files` | `true` / `1000` / `10` | 执行日志归档 | 通用 |
| `ai.config.exec-log-export-max-rows` | `50000` | 执行日志导出最大行数 | 通用 |
| `ai.config.config-audit-retain-days` | `730` | 配置变更审计保留天数 | 通用 |
| `ai.config.schedule-run-log-retain-days` | `180` | 定时任务执行记录保留天数 | 通用 |
| `ai.config.log-fallback-enabled` / `log-fallback-replay-enabled` / `log-fallback-retain-days` | `true` / `true` / `7` | 异步落库失败时本地兜底、回补与保留天数 | 通用 |
| `ai.chat.event-export.enabled` | `false` | Webhook 事件外送总开关（合规审计 / SIEM） | 通用 |
| `ai.chat.event-export.include-delta` / `queue-capacity` / `worker-threads` / `timeout-seconds` / `max-data-bytes` | `false` / `5000` / `1` / `5` / `0` | 增量帧外送、队列、线程、超时与单事件体积上限 | 通用 |
| `ai.chat.event-export.subscribers[]` | 空 | 订阅方：`name`、`url`、`company-id`、`events`、`headers`、`secret`（HMAC-SHA256 签名）、`timeout-seconds` | 通用 |

## 独立版（个人版）配置示例

独立版只需在发布包根目录 `application-release.yml` 写要覆盖的键（其余沿用程序内置默认）：

```yaml
pmai:
  web-root: "file:./web/"          # 原生包为 "classpath:/web/"
  license:
    file: license/license.lic
ai:
  personal:
    mode: true                     # 独立版必须为 true
  config:
    disable-ai: false
  plugin:
    enabled: true
    dir: "./plugins"
  pandoc:
    api:
      endpoint: "http://127.0.0.1:3005"
      secret: "<PANDOC_SECRET>"
  search:
    enabled: true
    provider: 'auto'               # 发布包不携带供应商 Key，客户在「模型接入」「搜索」中配置
```

> 完整配置项、默认值与故障处理见[部署推荐配置](./deploy-config.html)、[Docker 服务实施手册](./docker.html)与前端「配置与实施手册」。
