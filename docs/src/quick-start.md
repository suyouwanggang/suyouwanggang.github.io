# 快速开始

易趋灵犀（EasyTrack Mind）是易趋 EasyTrack 出品的个人独立版 AI 智能体工作台：基于易趋 AI 引擎 `et-ai`，以 GraalVM Native Image 编译为原生可执行文件，前端内嵌、SQLite 存储，无需安装 Java、Docker 或外部数据库。

## 1. 下载

| 平台 | 文件 | 下载 |
|---|---|---|
| Windows x64 | `pm-ai-win-x64.zip` | [pm-ai-win-x64.zip](https://github.com/suyouwanggang/suyouwanggang.github.io/releases/latest/download/pm-ai-win-x64.zip) |
| Linux x64（glibc ≥ 2.34） | `pm-ai-linux-x64.tar.gz` | [pm-ai-linux-x64.tar.gz](https://github.com/suyouwanggang/suyouwanggang.github.io/releases/latest/download/pm-ai-linux-x64.tar.gz) |

下载后建议先按站点「校验」章节与仓库 `README.md` 核对 `SHA256SUMS.txt` 摘要与 GPG 签名。

## 2. 启动

### Windows

1. 解压 `pm-ai-win-x64.zip`
2. 双击 `run.bat`（默认监听 8000，端口被占用时自动顺延到 8010）
3. 浏览器访问 <http://localhost:8000/pm/>，按页面提示登录并配置模型

### Linux

```bash
tar -xzf pm-ai-linux-x64.tar.gz
cd pm-ai-linux-x64
./run.sh
# 浏览器访问 http://localhost:8000/pm/
```

## 3. 首次登录

- 首次启动时初始管理员账号会改为当前系统用户名（或保留 `admin`），默认密码 `admin123`，首次登录会提示修改。
- 登录后进入对话页。尚未配置模型时，对话页会提示先到「管理后台 → 模型接入」添加模型。

## 4. 接入模型

易趋灵犀随包不携带任何供应商密钥。请按[模型接入](./model-config.html)准备接口地址、模型代码与 API Key，然后在「管理后台 → 模型接入」注册模型并点击「测试一下」验证，测试通过后即可回到对话页开始使用。

## 5. 本地数据与授权

- 服务默认仅监听本机；SQLite 数据库与本机工作目录可整体备份、可迁移。
- API Key 保存在本机配置中，不随安装包分发，也不要在对话、截图或仓库里公开。
- 包内附带通用试用授权 `license/license.lic`，不绑定机器，有效期以包内说明为准；到期或需要正式授权时，联系发布者获取正式授权文件并替换程序目录 `license/` 下的 `license.lic`。

## 后续阅读

- [模型接入](./model-config.html)：配置字段、接入步骤与测试验证
- [插件开发指南](./plugin-guide.html)：用插件扩展工具、拦截器与 API 钩子
- [MCP 接入指南（独立版）](./mcp.html)：在独立版中接入外部 MCP 服务器，把外部工具注册为能力
