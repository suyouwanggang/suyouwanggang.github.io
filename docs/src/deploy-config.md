> 本文给出 ET-AI（EasyTrack 智能体平台）在不同部署形态下的推荐配置，覆盖**磁盘规划、Docker 沙箱、Redis、S3 对象存储**。
> 配套的最小差异配置模板见[部署配置模板](./config-templates.html)，模板只含差异键，需合并到各节点 `homedir/config/config.yml`（同名键覆盖）。

---

## 1. 部署形态一览

| 形态 | 适用场景 | 节点数 | 数据根 | 对象存储 | Redis | Docker 沙箱 | 网关 |
|---|---|---|---|---|---|---|---|
| ① 单机 | 开发 / 试点 / 小团队 | 1 | 本机 `{homedir}/ai-data-root` | 不需要 | 不需要 | 可选（生产建议开） | 无要求 |
| ② 多节点 + 共享盘 | 2~5 节点，有 NFS/SMB 共享存储 | 2~5 | 共享挂载 | 不需要（`storage.type=local`） | 不需要（版本轮询兜底） | 每节点 / 独立沙箱宿主 | 按登录用户会话粘性 |
| ③ 多节点 + 共享盘 + Redis | 2~N 节点，要求跨节点事件秒级生效 | 2~N | 共享挂载 | 不需要（`storage.type=local`） | 需要（`ai.cluster.redis.*`） | 每节点 / 独立沙箱宿主 | 无要求（Redis 承载跨节点状态与锁） |
| ④ 多节点无共享盘（S3 + Redis） | K8s / 弹性扩缩 / 多机房 | 2~N | 各节点本地盘 | **必须**（`ai.storage.type=s3`） | **必须**（`ai.cluster.redis.*`） | 每节点 / 独立沙箱宿主 | 无要求（Redis 承载跨节点状态与锁） |

多节点共性要求：
- 除 `ai.config.server-url`（服务端本机可达地址，内网/回环优先）外，所有节点配置一致；
- **网关**：有 Redis 的形态（③④）由 Redis 集群总线承载跨节点事件、状态与分布式锁，网关无需会话粘性；仅无 Redis 的形态 ② 需要按登录用户做会话粘性（Nginx 开源版 `ip_hash`、OpenResty `sticky cookie`、七层 LB 开「会话保持」、自研网关按用户一致性哈希）；
- 节点时钟同步；
- 数据库复用现有 EasyTrack 库，需含 AI 相关表（`ai_embedding`、`ai_file_cache`、`ai_file_object(_his)`、`ai_shared_file`、`ai_client_mcp_a2a_config` 等）。

---

## 2. 形态 ①：单机部署

### 2.1 推荐规格

| 项 | 最低 | 推荐 |
|---|---|---|
| CPU / 内存 | 4C / 8G | 8C / 16G（跑 Docker 沙箱时建议 ≥ 8C/16G） |
| 系统盘 | 60GB | 60GB |
| 数据盘 | 200GB | 300GB 起，可在线扩容 |

### 2.2 磁盘划分（300GB 数据盘示例）

| 用途 | 建议 | 说明 |
|---|---|---|
| `{homedir}/ai-data-root` | 180GB | `skill/`、`workspace/`、`shared/`、`bootstrap/`、`apps/`、`materialized/`、`aiCache/`、`upload/`、`ttsCache/`、`docAnalysisCache/`、`summaries/`、`memory/`、`embedding/`、`weight/`、`job-status/`、`.backup/` |
| Docker 数据目录 | 80GB | 沙箱镜像展开 ~6GB + Pandoc 镜像展开 ~8GB + 持久容器写层/用户工作区/已装依赖（增长最快） |
| 日志 / 临时文件 / 备份 | 20GB | AI 日志 20MB×7 滚动；`homedir/temp`、`zip_cache/temp` |
| 余量 | 20GB | — |

不开 Docker 沙箱可省 80GB；纯聊天 + 轻量工具场景 200GB 数据盘足够。

### 2.3 关键配置（对应 `standalone.yml`）

```yaml
com.easytrack.pm.config.xml:
  url:
    home-temp: "https://ai.example.com/pm"

ai:
  config.disable-ai: false        # 企业版必须显式 false，否则默认 true 退化为纯聊天
  config.name: 'et'
  # config.data-dir: ''           # 留空 = {homedir}/ai-data-root
  # config.embedding-store: file  # 单机默认 file（数据根 JSON）
  client-config:
    store: file                   # MCP/A2A 配置：单机 file
  storage:
    type: local
  # 不配置 Redis：集群总线为 Noop
  # skill:
  #   security:
  #     sandbox-mode: docker      # 生产建议 docker
```

### 2.4 Redis / S3 / Docker

- **Redis**：不需要。未配置 `ai.cluster.redis.host` 时使用 Noop 总线。
- **S3**：不需要。`storage.type: local`，文件落 `aiCache/files`，扫盘为准。
- **Docker 沙箱**：可选，生产建议开启（`ai.skill.security.sandbox-mode: docker`），见第 7 节。

---

## 3. 形态 ②：多节点 + 共享盘（无 Redis）

### 3.1 推荐规格

| 项 | 每节点推荐 |
|---|---|
| CPU / 内存 | 8C / 16G 起（同机跑 Docker 沙箱按每容器 4g/4c 叠加） |
| 本地磁盘 | 100~200GB（系统 40 + 应用/日志 30 + 本地临时/Docker 30~80） |
| 共享盘（NFS/SMB） | 1TB 起；100 活跃用户约 500GB~1TB，按 0.5~2GB/活跃用户 + 30% 余量规划 |
| 节点数 | 2~5 |

### 3.2 共享盘要求

- NFS4 推荐挂载参数：`rw,hard,timeo=600,retrans=2,noac`（代码大量依赖 `lastModified()` 判断 Skill / MCP / A2A 配置与向量库变化；`noac` 关闭属性缓存，压力大时可退化 `actimeo=5`）。
- Windows 共享盘：优先在配置中直接写 UNC 路径（服务账号看不到其他用户的映射盘符），或用同一服务账号 `net use` 持久映射。
- 启动前做挂载点硬校验（`mountpoint -q` / `if not exist`），避免挂载失败时静默写本地目录。
- 写权限覆盖 `skill/`、`workspace/`、`shared/`、`upload/`、`apps/`、`bootstrap/`、`materialized/`。

### 3.3 关键配置（对应 `shared-disk.yml`）

```yaml
com.easytrack.pm.config.xml:
  url:
    home-temp: "https://ai.example.com/pm"

ai:
  config.disable-ai: false
  config.name: 'et'
  config.data-dir: '/mnt/ai-data-root'   # 所有节点挂同一共享挂载；多节点不可留空
  # config.server-url: 'http://127.0.0.1:5000/pm'
  config.embedding-store: db             # 多节点必须 db（ai_embedding 表）
  client-config:
    store: db                            # MCP/A2A 配置存 DB（ai_client_mcp_a2a_config）
    import-from-file: false              # 升级迁移时一次性 true，完成后改回 false
  storage:
    type: local                          # 共享盘模式保持 local
  # 无 Redis：能力/模型配置刷新走版本轮询（默认 30s）
  # capability-version-poll-delay: 30s
  # model-config:
  #   poll-delay: 30s
  # skill:
  #   security:
  #     sandbox-mode: docker
```

---

## 4. 形态 ③：多节点 + 共享盘 + Redis

在形态 ② 基础上增加 AI 集群总线配置，跨节点能力刷新 / 取消 / 文件变更等事件由 30s 轮询变为秒级通知。

### 4.1 关键配置（对应 `shared-disk-redis.yml`）

```yaml
ai:
  config.disable-ai: false
  config.name: 'et'
  config.data-dir: '/mnt/ai-data-root'
  config.embedding-store: db
  client-config:
    store: db
    import-from-file: false
  storage:
    type: local
  cluster:
    redis:
      host: '<REDIS_HOST>'              # 留空可回退平台 Redis（需平台已启用 Redis）
      port: 6379
      database: 1                       # 独立连接建议单独 database
      timeout: 3s
      # username: ''
      # password: ''
  capability-version-poll-delay: 5m     # 有 Redis 时轮询只做低频兜底
  # model-config:
  #   poll-delay: 5m
```

### 4.2 Redis 要求

见第 8 节。要点：单实例或主从 + Sentinel 即可，内存 256MB~1GB 足够；不需要分片集群。

---

## 5. 形态 ④：多节点无共享盘（S3 + Redis）

### 5.1 推荐规格

| 项 | 每节点推荐 |
|---|---|
| CPU / 内存 | 8C / 16G（同机跑 Docker 沙箱另加 4g/4c 每容器） |
| 本地磁盘 | 200GB 起：系统/应用/日志 50GB + 本地 `ai-data-root` 100GB（`workspace`、`aiCache` 本地缓存、`materialized` 懒拉取、`temp` 回源临时文件）+ Docker 50GB（若同机） |
| 对象存储（S3 兼容） | bucket 起步 1TB 配额，按量扩容；所有节点可达 |
| Redis | 单实例或主从 + Sentinel（典型 1 主 2 从 / 3 Sentinel） |
| 节点数 | 2 起，任意节点数（按副本数扩展） |

### 5.2 关键配置（对应 `s3-redis.yml`）

```yaml
com.easytrack.pm.config.xml:
  url:
    home-temp: "https://ai.example.com/pm"

ai:
  config.disable-ai: false
  config.name: 'et'
  # config.data-dir 留空 = 各节点 {homedir}/ai-data-root（本地）
  config.embedding-store: db
  client-config:
    store: db
    import-from-file: false
  storage:
    type: s3                            # 无共享盘必须 s3（另需部署 et-ai-s3 扩展）
    backfill-on-startup: false          # 仅从 local 迁移时一次性 true，完成后改回 false
    backfill-delay-seconds: 300
    s3:
      endpoint: 'http://<S3_HOST>:8333'
      bucket: 'et-ai'                   # 不存在会自动创建
      access-key: '<S3_ACCESS_KEY>'
      secret-key: '<S3_SECRET_KEY>'
      region: 'us-east-1'
  cluster:
    redis:
      host: '<REDIS_HOST>'
      port: 6379
      database: 1
      timeout: 3s
  capability-version-poll-delay: 5m
```

### 5.3 边界与注意事项

- 工作区 `workspace/` 不做对象存储化：Skill / 脚本按真实文件路径执行，工作区保留在节点本地盘；启用 Redis 的形态（③④）跨节点状态与锁由 Redis 承载，网关无需会话粘性；仅无 Redis 的形态 ② 需靠网关会话粘性保证同一用户落到同一节点。
- `storage.type=s3` 时：文件本体在对象存储（节点本地 `aiCache` 为缓存），列表 / 过期以 `ai_file_cache` 表为准；`local` 模式扫盘为准，不写表不跑清理。
- 对象存储不可用时：上传 / 生成仍本地可用，本地命中下载不受影响，仅跨节点回源失败并告警。
- 本地缓存 miss 后从 S3 回源到 `{dataRoot}/temp/` 再走 Range 下载，响应结束删除临时文件；本地 `temp` 盘需留有余量。

---

## 6. 磁盘容量规划

### 6.1 各形态磁盘汇总

| 形态 | 每节点系统盘 | 每节点数据盘 | 共享存储 / S3 |
|---|---|---|---|
| ① 单机 | 60GB | 300GB（ai-data-root 180 + Docker 80 + 日志/备份 20 + 余量 20） | 无 |
| ② 多节点共享盘 | 60GB | 100~200GB（本地临时 + Docker） | NFS/SMB 1TB 起 |
| ③ 多节点共享盘 + Redis | 同上 | 同上 | 同上 |
| ④ 多节点 S3 + Redis | 60GB | 200GB（本地 ai-data-root 100 + 系统/日志 50 + Docker 50） | S3 bucket 1TB 配额起 |

### 6.2 容量估算公式

- **ai-data-root**：`活跃用户数 × 每用户工作区(0.5~2GB) + 30 天产出物(日均生成量×30) + 备份(.backup 保留 30 天，约占 Skill/App 源体积 30%~50%) + 20% 余量`
- **Docker**：`镜像展开 14GB + 容器数 × 容器写层(每容器 10~30GB)`；容器写层随装包/工作区增长，需定期清理并监控
- **S3 bucket**：`日均新增大文件(附件+产物+导出) × 保留天数 + 小文件(快照/摘要/临时) × 对应 TTL`，再按云厂商服务端冗余计费
- **Redis**：`在线会话数 × 小 KV 平均 30KB + 锁/事件零星`，256MB~1GB 足够
- **数据库增量**：AI 元数据/索引/向量表体积小，复用现有 PPM 库容量即可

### 6.3 各类目录的保留期（规划容量用）

| 数据 | 保留 / 清理 |
|---|---|
| AI 产出物 `aiCache/files`（`artifact`） | 30 天（`AiFileCacheCleaner` 每天 4:10 按公司清理） |
| 临时中转（`temp`） | 2 小时 |
| 请求快照 | 默认 30 天（`ai.request-snapshot.ttl-days`） |
| 请求体 dump | 默认 3 天（`ai.chat.request-dump-ttl-days`） |
| 对话摘要 | 默认 5 天 |
| Skill/App 删除备份 `.backup` | 30 天（`ai.file-store.backup-retain-days`） |
| 文件历史 zip / 软删墓碑 | 7 天 / 90 天（`ai.file-store.history-retain-days` / `tombstone-retain-days`） |

---

## 7. Docker 沙箱配置

| 项 | 推荐 |
|---|---|
| 所需镜像 | `ppm2025:latest`（Shell 安全沙箱，tar ~1.5GB，导入后约 6GB）；`pandoc-mermaid-server:latest`（文档转换，tar ~1.9GB，导入后约 8GB） |
| 镜像磁盘预留 | ≥ 20GB 起步（展开 ~14GB + 容器写层）；单机按 60~80GB 预留 |
| 持久容器 | 见下方命令，容器必须常驻（ET-AI 通过 `docker exec` 执行脚本、`docker cp` 推拉文件，零挂载） |
| 安全版本基线 | Node.js ≥ 24.22.1、Bun ≥ 1.4.4（CVE-2026-111497 修复线） |
| 启动模式 | `ai.skill.security.sandbox-mode: docker`（生产）；`none` 仅开发 |
| 容器运行时 | `ai.skill.security.container-runtime: docker`（可选 podman / nerdctl） |

```bash
docker run -d \
  --name et-skill-sandbox \
  --memory 4g --cpus 4 \
  --restart always \
  ppm2025:latest \
  sleep infinity
```

- `--restart always`：机器/Docker 重启后自动拉起；不要用 `unless-stopped`。
- `--memory` / `--cpus` 在创建容器时设置，代码通过 `docker exec` 执行时不传限制，直接继承。建议每容器 ≥ 2g/2cpus，生产 4g/4c；宿主机按「并发会话数 × 容器上限 + 应用本身」规划。
- 多宿主池：`ai.skill.security.docker-hosts` 列出各宿主（`host` 必填，`container-name` / `workspace-path` 缺省继承全局），**所有 ET 节点配置必须完全一致**；默认 `docker-host-route-key: user`（按 `(companyId,userId)` 哈希路由，不需要网关粘性）；远程宿主使用 `ssh://user@ip`，禁止明文 `tcp://ip:2375`。
- 多实例共用同一容器时，`docker-workspace-path` 按实例配置不同子路径（如 `/instance-a`）；发版前先清理容器工作区（容器写层会被 commit 进镜像）。
- 容器访问域名不通时配置 `ai.skill.security.host-map`（容器可达 IPv4 → 域名列表），注入 Chrome `--host-resolver-rules`。

---

## 8. Redis 配置

### 8.1 用途与数据量

ET_AI 的 Redis 是控制面：

| 用途 | 说明 |
|---|---|
| 集群事件总线 | 频道 `et-ai:{实例}:events`，能力变更、记忆变更、请求取消、异步任务完成等事件，低频小 JSON |
| 分布式锁 | 定时任务互斥、Skill 物化互斥（`SET NX EX` + watchdog 续期 + Lua 释放） |
| 小 KV | 上下文快照、结果缓存、开始提示、OAuth state/pending、待确认动作等，全部带 TTL |
| 节点心跳 | **不走 Redis**，写数据库 `ai_runtime_state`（30s 续期、90s 过期） |

数据量小、key 数随在线用户/会话数波动、全部带 TTL，数据大头在共享盘/对象存储/数据库。

### 8.2 推荐配置

| 项 | 推荐 |
|---|---|
| 部署形态 | 单实例 或 主从 + Sentinel（如 1 主 2 从 + 3 Sentinel）；**不需要 Redis Cluster 分片集群** |
| 内存 | 256MB ~ 1GB 起步即可；有富文本/上下文快照等场景按在线用户数上调 |
| database | 独立连接建议 `database: 1`（与平台缓存 db 0 隔离）；不配 `ai.cluster.redis.host` 时可复用平台 Redis 连接工厂 |
| 超时 | `ai.cluster.redis.timeout: 3s` |
| 持久化 | 可选；不可用时总线有 30s 降级窗口回退到数据库，不影响业务主流程 |
| 版本 | Redis 5.0 及以上（代码兼容 5.0；部分命令注释说明 GETEX 需 6.2 但未使用） |

### 8.3 降级行为

- 未配置 Redis：装配 `NoopAiClusterBus`，跨节点刷新靠版本轮询（默认 30s），定时/物化锁退化为数据库锁。
- Redis 故障：`RedisAiClusterBus` 进入 30s 降级窗口，`publish` 失败只记录降级（事件由轮询兜底），锁/KV 抛异常由调用方降级数据库。

---

## 9. S3 对象存储配置

### 9.1 何时需要

- 需要：无共享盘部署（K8s、弹性扩缩、多机房）、希望去掉共享盘单点。
- 不需要：单机、多节点 + 共享盘（保持 `storage.type: local`）。

### 9.2 部署步骤

1. 准备 S3 兼容服务（SeaweedFS / Ceph RGW / Garage / 云 OSS/S3；MinIO 开源版已归档，仅建议存量环境），bucket 所有 ET 节点可达。
2. 构建并部署 S3 扩展：thin jar `et-ai-s3-*.jar` + `target/lib/` 依赖（仅主产品缺失的 minio/okhttp/kotlin 等 jar）整目录复制到部署目录 `lib/`。
3. 启动参数追加 `-Dloader.path=lib`（主产品为 `layout=ZIP` / PropertiesLauncher）。
4. `homedir/config/config.yml` 配置：

```yaml
ai:
  storage:
    type: s3
    backfill-on-startup: false       # 仅迁移时一次性 true
    backfill-delay-seconds: 300
    s3:
      endpoint: 'http://<S3_HOST>:8333'
      bucket: 'et-ai'                # 不存在会自动创建
      access-key: '<S3_ACCESS_KEY>'
      secret-key: '<S3_SECRET_KEY>'
      region: 'us-east-1'
```

### 9.3 bucket 容量与生命周期

| 前缀 | 内容 | 建议生命周期 |
|---|---|---|
| `temp/` | 临时中转文件 | 2 小时 ~ 1 天 |
| `artifact/` | AI 产出物（导出、生成文件等） | 30 天（与 `AiFileCacheCleaner` 对齐） |
| `upload/` | 聊天附件 | 按业务保留策略 |

- 起步 1TB 配额，按公式（第 6.2 节）扩容。
- 从 local 迁移到 s3：设置 `backfill-on-startup: true` 执行一次历史文件补索引与上传，完成后改回 `false`；回滚即移除扩展 jar 并改回 `storage.type: local`。

---

## 10. 配置模板对照

| 模板文件 | 形态 | 关键差异 |
|---|---|---|
| `standalone.yml` | 单机 | data-dir 本地；storage=local；embedding-store=file；client-config.store=file；无 Redis |
| `shared-disk.yml` | 多机 + 共享盘（无 Redis） | data-dir 共享挂载；embedding-store=db；client-config.store=db；storage=local |
| `shared-disk-redis.yml` | 多机 + 共享盘 + Redis | 在上一档基础上配 `ai.cluster.redis.*`，版本轮询放宽到 5m |
| `s3-redis.yml` | 多机 + S3 + Redis（无共享盘） | data-dir 各节点本地；storage=s3 + `ai.storage.s3.*`；需 et-ai-s3 扩展与 `-Dloader.path=lib`；embedding-store / client-config=db；Redis |

---

## 11. 上线验证清单

1. **数据同源**：多节点任一节点写共享盘/S3 后，其他节点可见或可回源；各节点配置除 `server-url` 外一致。
2. **共享挂载硬校验**：`mountpoint -q` 不通过直接启动失败；NFS 参数含 `noac,hard`。
3. **Redis（形态 ③④，④ 必须启用）**：`/api/ai/metric/cluster-nodes` 可见全部节点且 `redisAvailable=true`；断开 Redis 后 30s 内降级正常、业务不中断。
4. **S3（若启用）**：日志出现「S3 对象存储已启用」；生成产出物后 `ai_file_cache.object_key=artifact/{fileId}` 且 bucket 存在对象；删除本地文件后下载可回源（含 Range/206 视频拖动）。
5. **粘性（仅无 Redis 部署）**：同一登录用户连续请求落到同一节点；启用 Redis 时无需网关粘性。
6. **Docker**：`/api/ai/metric/docker-hosts` 各副本 `configMatched=true`；镜像版本满足 Node ≥ 24.22.1、Bun ≥ 1.4.4；容器 `--restart always`。
7. **定时任务**：集群同一时刻仅一个节点执行（无 Redis 时确保仅一个节点开启定时，或接受多节点执行风险）。
8. **磁盘水位**：`ai-data-root`、Docker 数据目录、共享盘 / bucket 使用率监控与告警。
