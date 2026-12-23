本文档指导你在服务器上安装 ET-AI 需要的两个 Docker 服务（沙箱、文档转换）；单容器与宿主机按第一步~第七步操作，多台宿主或同宿主多容器组成宿主池、故障策略与监控见后文对应章节。

按顺序做，每步都写了「怎么判断成功」。全程约 10 分钟。

---

## 准备工作

开始前确认三件事：

1. 服务器上已安装 Docker，并且能正常使用
2. 服务器磁盘至少留出 20 GB 可用空间
3. 你手里有两个文件：`et-skill-sandbox.tar`、`pandoc-mermaid-server.tar`
4. 能打开命令行（Windows 打开 PowerShell，Linux 打开终端）

> 本手册假设 Docker 装在本机，且 tar 文件放在当前目录下。如果文件在别的位置，命令里的文件名要换成完整路径。

---

## 第一步：导入沙箱镜像

```bash
docker load -i et-skill-sandbox.tar
```

**成功的样子**：最后一行显示 `Loaded image: ppm2025:latest`。

---

## 第二步：导入文档转换服务镜像

```bash
docker load -i pandoc-mermaid-server.tar
```

**成功的样子**：最后一行显示 `Loaded image: pandoc-mermaid-server:latest`。

---

## 第三步：启动沙箱容器

```bash
docker run -d --name et-skill-sandbox --memory 4g --cpus 4 --restart always ppm2025:latest sleep infinity
```

**成功的样子**：终端打印一长串字符（容器 ID），没有任何报错。

关于命令里的 `--memory 4g --cpus 4`：

这两个是给沙箱分配的**使用上限**，不是独占，机器上其他程序照常运行。

| 配置 | 适用场景 |
|---|---|
| `--memory 4g --cpus 4` | **推荐值**。4-8 核、8G 内存以上的常规服务器 |
| `--memory 2g --cpus 2` | **最低值**。配置较低或只有你一个人使用时 |
| 低于 2g / 2 核 | 不建议。脚本容易跑得慢甚至被系统杀掉 |

按服务器实际情况填写即可：机器配置低就把数字调小，配置高可以调大（但不要超过服务器本身的内存和核数）。

不确定用哪个，就保持命令里的 `4g` / `4` 不改。

---

## 第四步：启动文档转换服务容器

```bash
docker run -d --name pandoc-mermaid-server -p 3005:3005 --restart always --shm-size 64m pandoc-mermaid-server:latest
```

**成功的样子**：终端打印一长串字符（容器 ID），没有任何报错。

---

## 第五步：检查两个服务是否都起来了

```bash
docker ps
```

**成功的样子**：列表里能看到 `et-skill-sandbox` 和 `pandoc-mermaid-server` 两行，状态都是 `Up`。

再单独测试一下沙箱：

```bash
docker exec et-skill-sandbox echo ok
```

**成功的样子**：输出 `ok`。

测试文档转换服务：打开浏览器，访问

```
http://localhost:3005
```

**成功的样子**：出现一个格式转换的测试页面，页面上能看到 Pandoc、Mermaid、Typst 三个组件都是可用状态。

到这里，两个 Docker 服务就装好了。

---

## 第六步：修改应用配置

打开 ET-AI 的配置文件 `config.yml`，找到 `ai:` 这一段，加入或修改下面两块内容（注意缩进，`ai:` 下面必须是两个空格）：

```yaml
ai:
  skill:
    security:
      sandbox-mode: docker
      container-runtime: docker
      docker-container-name: et-skill-sandbox
      docker-workspace-path: /workspace

  pandoc:
    api:
      endpoint: http://localhost:3005
      secret: <PANDOC_SECRET>
```

| 配置项 | 说明 |
|---|---|
| `sandbox-mode` | 固定 `docker`，启用 Docker 沙箱（默认 `none`） |
| `container-runtime` | `docker`；本地 socket 可改为 `podman` / `nerdctl` |
| `docker-container-name` | 沙箱容器名，默认 `et-skill-sandbox`；多目标池中某项未写 `container-name` 时继承本项 |
| `docker-workspace-path` | 容器内的工作目录，保持 `/workspace` 即可；多目标池中某项未写 `workspace-path` 时继承本项 |
| `docker-host` | 单宿主远程地址：本机 Docker 留空；远程填 `ssh://用户@IP:端口`（如 `ssh://root@<DOCKER_HOST>:22`）。配置了 `docker-hosts` 时忽略本项 |
| `docker-hosts` | 多台宿主或同宿主多个容器组成的目标池列表，见「多 Docker 宿主池」；列表非空时替代 `docker-host` |
| `docker-host-route-key` | 路由键：`user`（默认，按登录用户）或 `company`（按公司，仅多公司模式生效） |
| `docker-failover-mode` | 故障策略：`ai`（默认，目标不可用时拦截并提示 AI 切换）或 `auto`（路由层自动避让到可达目标） |
| `docker-health-check-interval-ms` | 目标健康探测周期（毫秒），默认 `60000` |
| `docker-health-check-initial-delay-ms` | 启动后首次探测延迟（毫秒），默认 `5000` |
| `docker-health-check-timeout-ms` | 单次探测超时（毫秒），默认 `3000` |
| `docker-health-fail-threshold` | 运行期连续失败几次判不可达，默认 `2`（启动首探失败一次即不可达） |
| `host-map` | 可选。容器内浏览器渲染的域名解析映射（容器可达 IPv4 → 域名列表） |
| `endpoint` | 文档转换服务的地址。两个服务装在同一台机器就填 `localhost`；如果装在另一台机器，填那台机器的 IP |
| `secret` | 文档转换服务的签名密钥，需与服务端配置的 `secret` 完全一致，填错会导致所有文档转换失败 |

> 独立版（个人版）的配置在发布包根目录 `application-release.yml`，键名相同，写在 `ai:` 下即可；独立版为单机部署，不需要配置 `docker-hosts`。

> 多台 Docker 沙箱宿主（或同一宿主上的多个容器）组成宿主池的配置见下文「多 Docker 宿主池」；单机单容器不需要配置 `docker-hosts`。

改完后重启 ET-AI 应用。

---

## 第七步：在 ET-AI 里试一次

用 AI 生成一个文档（比如让它把一段 Markdown 转成 Word），能正常生成就说明全部配置正确。

---

## 多 Docker 宿主池（多台宿主 / 同宿主多容器）

单台宿主或单个容器容量不够时，可把多台 Docker 宿主（或同一宿主上的多个容器）组成目标池：应用按用户把脚本执行固定到一个目标容器，所有 ET 节点使用同一份池配置；某个目标不可用时按故障策略提示切换或自动避让，监控页展示「ET 节点 × 沙箱目标」健康矩阵。

### 前置要求

- 每个目标宿主都按第一步~第五步准备：导入同版本 `et-skill-sandbox.tar`，启动常驻容器。应用只通过 `docker exec` 使用已有容器，**不会替你创建容器**。
- 每个容器启动都带 `--restart always`（宿主或 Docker 重启后自动拉起）；`--memory` / `--cpus` 按宿主资源设置。
- 同一宿主上运行多个容器时，`container-name` 必须不同；不同容器可以使用相同的 `workspace-path`。
- 远程宿主通过 SSH 访问 Docker：应用运行账户对目标宿主配置 SSH 密钥登录，`known_hosts` 已记录目标主机。`host` 段填 **IP**（不要填主机名），格式为 `ssh://用户@IPv4:端口`。
- **不要使用明文 `tcp://IP:2375`**：启动日志会出现「【安全告警】」，任何能连上该端口的人等同于拿到宿主 Docker 控制权。仅本地 socket、`ssh://`、`unix://` 等形式安全；确需 TCP 必须两端同时开启 TLS 双向认证（环境变量 `DOCKER_TLS_VERIFY`、`DOCKER_CERT_PATH`）。
- 所有 ET 节点上的 `docker-hosts`、`docker-host-route-key`、`docker-failover-mode` 与健康检查参数必须完全一致；监控卡片发现不一致会标「配置不一致」。
- `docker-hosts` 非空时替代 `docker-host`；每项的 `container-name`、`workspace-path` 省略时继承全局 `docker-container-name`、`docker-workspace-path`。

### 配置项

| 配置项 | 说明 |
|---|---|
| `ai.skill.security.sandbox-mode` | 必须为 `docker` |
| `ai.skill.security.docker-hosts` | 目标池列表；列表非空时忽略 `docker-host` |
| `ai.skill.security.docker-hosts[].host` | **必填**。本地 Docker 填空字符串 `''`；远程填 `ssh://用户@IP:端口` |
| `ai.skill.security.docker-hosts[].container-name` | 可选。容器名；省略时继承 `docker-container-name`（默认 `et-skill-sandbox`） |
| `ai.skill.security.docker-hosts[].workspace-path` | 可选。容器内工作区根；省略时继承 `docker-workspace-path`（默认 `/workspace`） |
| `ai.skill.security.docker-host-route-key` | 路由键：`user`（默认，按公司 + 用户）或 `company`（按公司，仅多公司模式生效，否则告警并按用户） |
| `ai.skill.security.docker-failover-mode` | 故障策略：`ai`（默认）或 `auto`，见「故障策略与恢复」 |
| `ai.skill.security.docker-health-check-interval-ms` | 健康探测周期（毫秒），默认 `60000` |
| `ai.skill.security.docker-health-check-initial-delay-ms` | 启动后首次探测延迟（毫秒），默认 `5000` |
| `ai.skill.security.docker-health-check-timeout-ms` | 单次探测超时（毫秒），默认 `3000` |
| `ai.skill.security.docker-health-fail-threshold` | 运行期连续失败达到几次判不可达，默认 `2` |

### 配置示例

所有 ET 节点填同一份配置：

```yaml
ai:
  skill:
    security:
      sandbox-mode: docker
      container-runtime: docker
      docker-container-name: et-skill-sandbox
      docker-workspace-path: /workspace
      docker-host-route-key: user            # user（默认）| company（仅多公司模式）
      docker-failover-mode: ai               # ai（默认）| auto
      # docker-health-check-interval-ms: 60000
      # docker-health-check-initial-delay-ms: 5000
      # docker-health-check-timeout-ms: 3000
      # docker-health-fail-threshold: 2
      docker-hosts:
        - host: ''                                # 本机 Docker
          container-name: et-skill-sandbox
        - host: 'ssh://root@<SANDBOX_HOST_1>:22'  # 远程宿主，host 段填 IP
          container-name: et-skill-sandbox
        - host: 'ssh://root@<SANDBOX_HOST_2>:22'
          container-name: et-skill-sandbox-2
          workspace-path: /workspace-b
```

独立版（个人版）为单机部署，通常只使用默认的本地单个容器，无需配置 `docker-hosts`。

### 路由规则

- 默认按用户固定目标：同一用户在任意 ET 节点执行，都会选到同一个目标容器，容器内已装依赖、`/tmp` 等状态保持连续；**不需要网关会话粘性**。
- 增删目标只影响原本落在该目标的约 1/n 用户，其余用户目标不变；首次从单容器升级到宿主池时用户会整体重映射一次。
- 多公司云环境可设 `docker-host-route-key: company` 按公司路由（需开启多公司模式），否则告警并按用户生效。
- `host + container-name` 完全相同的重复项无法用 `X-Sandbox-Node` 区分，日志报「沙箱节点配置重复」，必须改容器名或去掉重复项。

### 验证

1. 同一用户分别在两个 ET 节点执行脚本，返回的容器 hostname 相同；
2. 管理后台「监控」→「Docker 沙箱节点」卡片：每个目标一列，各节点目标列表一致，无「配置不一致」标记（见「监控」）；
3. 停掉一个目标容器，等待一个探测周期（默认约 60 秒），确认该目标变为「不可达」，再按「故障策略与恢复」验证切换与恢复。

---

## 故障策略与恢复

### 健康探测

- 每个 ET 节点（副本）独立探测自己配置的每个目标：执行 `<runtime> [-H host] exec <container> echo ok`，默认每 60 秒一次，启动 5 秒后首探，单次超时 3 秒。
- 判不可达：启动后首次探测失败一次即判不可达；运行期连续失败达到阈值（默认 2 次）判不可达。
- 恢复：探测成功一次即重新纳入路由，无需重启或人工操作（约一个探测周期内自动回归）。
- 探测结果保存在本节点内存，供路由与工具执行拦截使用；同时随节点心跳写入运行时状态表，供监控卡片跨节点汇总。
- 探测只验证「该节点到该目标容器」的 `docker exec` 可达性，不验证容器内具体依赖是否已安装。

### 两种故障模式

| 模式 | 行为 |
|---|---|
| `ai`（默认） | 不自动换节点。执行前检查健康缓存；原目标不可达时拦截并把情况交给 AI：向用户说明并结束，或在重试时切到可用节点 |
| `auto` | 路由层自动避让：按路由分数顺序选择第一个健康目标，用户无感知地迁移到其它目标；原目标恢复后自动回到原目标 |

### `ai` 模式的拦截与切换

- 执行前检查：目标不可达时不执行，直接返回指引给 AI：当前沙箱节点不可用（节点标识、host、容器名与原因）、可用节点列表（每行开头的 8 位短标识），以及两种处理方式：
  1. 直接向用户说明当前沙箱节点不可用并结束；
  2. 改用可用节点重试本次调用：在 headers 里加 `"X-Sandbox-Node": "<节点短标识>"`。
- 执行后发现不可达类错误（容器已停、Docker/SSH 不可达等），立即做一次探测刷新健康状态，并按同样格式返回指引。
- 显式指定节点：调用方（或 AI 重试时）带 `X-Sandbox-Node: <节点短标识>` 时总是优先使用该节点，不受当前路由结果影响；节点标识不存在时返回「指定的沙箱节点标识不存在」并列出可用节点。
- 全部节点不可达：提示 AI 直接向用户说明并结束，不要重试。
- 覆盖范围：会进入沙箱执行或推送文件的技能工具（脚本执行、Shell、`run_code`、文件写入/编辑、工作区导入、文件复制、ET API 解析、浏览器自动化）以及脚本型 API（`script.{et}.**`）；纯宿主文件操作（读文件、列工作区等）不做沙箱目标检查。其它类型的异常不拦截，按原错误返回。
- 切换目标后：工作区文件一致（映射同一数据根）；原容器内的临时环境与已安装依赖不保留，需要时重新安装。

### 容器与宿主故障

- 容器异常退出：`--restart always` 让 Docker 拉起容器；容器恢复后，下一次健康探测成功即重新纳入。`ai` 模式仍停留在原槽位；`auto` 模式若已迁移，原目标恢复后自动回归。
- 宿主宕机 / 网络中断 / SSH 不通：目标探测持续失败，进入不可达；多宿主池按上述策略切换，不会因为单个目标故障导致整体不可用。只剩一个目标且不可达时按「全部节点不可达」处理。
- 恢复后无需手工操作；长时间未恢复时按「监控」章节的日志关键字排查。

### 切换的边界

- 目标池只解决容器/宿主级别的执行容量与故障切换，不迁移容器内已安装的包和临时文件；需要跨目标/跨节点共享的文件放 `ET_SHARED_DIR`（共享目录，对象存储模式下跨节点同步）。
- `sandbox-mode`、`docker-hosts` 等配置为启动绑定，修改后需重启 ET 节点生效；各节点必须一起修改，避免配置漂移。

---

## 监控（Docker 沙箱节点）

管理后台「监控」（监控大盘）中的「🐳 Docker 沙箱节点」卡片展示「ET 节点 × 沙箱目标」健康矩阵；仅 `sandbox-mode: docker` 时显示。

- **行**：心跳未过期的 ET 节点（节点标签 + 实例名；本节点带「本节点」标记）；
- **列**：所有 ET 节点配置中出现过的沙箱目标并集，列标题为 `host/containerName`（本地 Docker 显示为 `local/容器名`），同宿主多容器各占一列；
- **单元格**：该 ET 节点对目标容器的探测结果——**正常** / **不可达** / **未探测**（刚启动，尚未完成首探）/ **未配置**（该节点配置里没有这个目标）；悬停可看容器名、工作区、最近检查时间与错误原因；
- 卡片顶部显示当前故障模式（`ai` / `auto`）与路由键（按用户 / 按公司）；存在不可达目标时标题显示数量；有节点配置不一致时节点列显示「配置不一致」标记并在卡片顶部给出警告；
- 可对接外部监控系统：接口 `GET /api/ai/metric/docker-hosts`（需管理员权限），返回当前节点视角下的矩阵：
  - `routeKey`（`user` / `company`）、`failoverMode`（`ai` / `auto`）、`hosts`（目标列短标识）；
  - `replicas[]`：各 ET 节点（`nodeTag`、`pid`、`instance`、`lastHeartbeat`、`self`、`configMatched`、`targets[]`）；
  - `targets[]`：`nodeId`、`host`、`containerName`、`workspacePath`、`healthy`、`checked`、`lastCheckAt`、`lastError`；
  - `configMatched=false` 表示该节点的 `docker-hosts` / 路由键 / 故障模式配置与当前节点不一致（配置漂移）。

**排查顺序**

1. 某节点某目标显示「不可达」：在该 ET 节点上手工执行 `docker exec <容器> echo ok`（远程宿主加 `-H ssh://用户@IP`），确认容器是否在运行、SSH 密钥与 `known_hosts` 是否可用；
2. 某节点整行「未探测」：节点刚启动，等待一个探测周期（首探延迟 5 秒）；长期未探测则检查节点启动日志；
3. 出现「配置不一致」：核对各 ET 节点的 `docker-hosts`、`docker-host-route-key`、`docker-failover-mode` 是否完全一致，统一后重启；
4. 某个目标列只有部分节点显示「不可达」：通常是该节点到目标宿主的网络或 SSH 问题，而不是容器本身故障（与其它节点同一列对比）；
5. 矩阵里看不到某个 ET 节点：看「集群在线节点」卡片，该节点心跳可能已过期（90 秒未续期）。

**日志关键字**（ET 节点日志）

| 关键字 | 含义 |
|---|---|
| `Docker 沙箱目标不可达（执行前探测）` | 执行前或执行失败后即时探测发现目标不可达 |
| `Docker 沙箱目标不可达，路由暂避开该目标（恢复后自动回归）` | 定时探测连续失败达到阈值，判不可达 |
| `Docker 沙箱目标恢复，重新纳入路由` | 探测成功，目标恢复 |
| `沙箱节点配置重复` | `docker-hosts` 中存在相同 `host + container-name` |
| `【安全告警】` + `明文、无鉴权的 Docker API` | 配置了 `tcp://` 等明文 Docker 地址，应立即改用 `ssh://` 或本地 socket |

**外部告警建议**：轮询 `/api/ai/metric/docker-hosts`，当 `targets[]` 中存在 `checked=true 且 healthy=false`、或存在 `configMatched=false` 时告警；全部节点没有可用目标应视为最高优先级。单个目标不可达是否告警取决于目标池冗余要求。

---

## 常见问题

| 遇到的问题 | 原因 | 怎么解决 |
|---|---|---|
| 提示 `docker 不是内部或外部命令` | Docker 没装好，或没加入环境变量 | 确认 Docker Desktop 已启动；重新打开一个命令行窗口再试 |
| 第四步报错 `port is already allocated` | 3005 端口被别的程序占了 | 先执行 `docker ps -a` 看看有没有旧的 `pandoc-mermaid-server`，有就 `docker rm -f pandoc-mermaid-server` 再重来 |
| `docker ps` 里看不到容器 | 容器启动失败后自动退出了 | 执行 `docker ps -a` 看状态；再执行 `docker logs et-skill-sandbox` 查看报错内容 |
| 浏览器打不开 `http://localhost:3005` | 容器没起来，或端口没映射 | 先 `docker ps` 确认容器是 `Up`，再重新执行第四步 |
| 文档转换报「签名错误」 | 配置里的 `secret` 和服务不一致 | 检查第六步的 `secret` 是否完全一致（注意不能有空格） |
| 重启服务器后服务没了 | 启动容器时漏了 `--restart always` | 删掉容器（`docker rm -f 容器名`），重新执行第三、四步 |
| 装了 Docker 但命令没权限（Linux） | 当前用户不在 docker 组 | 执行 `sudo usermod -aG docker $USER`，然后重新登录 |
| 执行脚本提示「当前沙箱节点不可用」并列出可用节点 | 该用户所属目标容器不可达（容器停了、宿主 SSH 不通或配置漂移） | 在「监控 → Docker 沙箱节点」看该目标列；先按提示在 headers 加 `X-Sandbox-Node` 用可用节点重试，同时修复原目标 |
| 监控卡片提示「配置不一致」 | 各 ET 节点的 `docker-hosts` / 路由键 / 故障模式不同 | 统一所有节点的配置后重启 |
| 日志出现「【安全告警】…明文、无鉴权的 Docker API」 | `docker-host` 或 `docker-hosts[].host` 用了 `tcp://` | 改为 `ssh://用户@IP:端口` 或本地空字符串；确需 TCP 必须开启 TLS 双向认证 |
| 远程宿主探测失败但本机 `docker -H ssh://...` 正常 | 应用运行账户的 SSH 密钥或 `known_hosts` 与当前登录用户不同 | 用应用运行账户验证免密登录与 known_hosts，并确保 `host` 段填 IP |

---

## 需要卸载重装时

```bash
# 停止并删除两个容器
docker rm -f et-skill-sandbox pandoc-mermaid-server

# 然后从第一步重新开始
```

容器删除不会影响已经导入的镜像，直接重新执行第三步、第四步即可，不用重新导入。
