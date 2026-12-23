# pm-ai

本地运行的 AI Agent 工作台：GraalVM Native Image 编译为原生可执行文件，前端内嵌、SQLite 存储，无需安装 Java。

- 推广与下载页：<https://suyouwanggang.github.io/pm-ai/>
- GitHub Releases：<https://github.com/suyouwanggang/pm-ai/releases>

## 下载 v1.0.0

| 平台 | 文件 | 链接 |
|---|---|---|
| Windows x64 | `pm-ai-win-x64.zip` | <https://github.com/suyouwanggang/pm-ai/releases/latest/download/pm-ai-win-x64.zip> |
| Linux x64（glibc ≥ 2.34） | `pm-ai-linux-x64.tar.gz` | <https://github.com/suyouwanggang/pm-ai/releases/latest/download/pm-ai-linux-x64.tar.gz> |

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

## 特性

- **单文件原生可执行**：GraalVM Native Image 编译，无 JVM / Docker 依赖；前端资源内嵌在二进制中
- **本地优先**：服务仅监听本机，SQLite 与本地工作目录可备份、可迁移
- **完整 Agent 能力**：多轮对话、工具调用、Skill、脚本型 API、插件扩展
- **开放协议**：支持接入 MCP 服务器与远程 A2A 智能体
- **干净分发**：不携带供应商 Key 与本机个人数据；关闭调试信息，无 PDB / `.debug` 节 / 符号表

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

包内附带通用试用授权 `license/license.lic`，不绑定机器，有效期 2026-12-23 至 2027-02-21。试用到期或需要正式授权，请联系发布者获取正式授权文件并替换程序目录 `license/` 下的 `license.lic`。

## 本站开发

本站是纯静态页面，无构建依赖。直接打开 `index.html`，或在仓库根目录执行：

```bash
python -m http.server 4173
# 浏览器访问 http://localhost:4173/
```

推送到 `main` 分支后由 GitHub Pages 自动发布。
