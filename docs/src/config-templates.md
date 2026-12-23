按部署形态的最小差异模板（**不是**完整 `config.yml`，需合并到 `homedir/config/config.yml` 同名键覆盖）。
手册正文见[部署推荐配置](./deploy-config.html)与前端「配置与实施手册」；模型接入与用途在管理页配置，不在这些文件中。

| 文件 | 形态 | 关键差异 |
|---|---|---|
| `standalone.yml` | 单机 | data-dir 本地；storage=local；embedding-store=file；client-config.store=file；无 Redis |
| `shared-disk.yml` | 多机 + 共享盘 ai-data-root（无 Redis） | data-dir 共享挂载；embedding-store=db；client-config.store=db；storage=local |
| `shared-disk-redis.yml` | 多机 + Redis + 共享盘 ai-data-root | 在上一档基础上配 `ai.cluster.redis.*`，版本轮询可放宽到 5m |
| `s3-redis.yml` | 多机 + Redis + S3（无共享盘） | data-dir 各节点本地；storage=s3 + `ai.storage.s3.*`；需 `et-ai-s3` 扩展与 `-Dloader.path=lib`；embedding-store/client-config=db；Redis |

## 使用

1. 选对应形态的模板，复制到现场 `homedir/config/config.yml` 合并（同名键覆盖）；
2. 替换所有 `<...>` 占位符；**不要把真实密钥/内网地址提交到仓库**；
3. 多节点要求除 `ai.config.server-url`（可按节点填服务端本机可达的地址，内网/回环优先，或统一填服务端可稳定访问的入口）外配置一致；仅无 Redis 的 `shared-disk.yml` 需要网关按登录用户做会话粘性，含 Redis 的模板网关无需粘性；
4. 改完重启（数值类配置启动绑定）；
5. 按手册「上线验证」逐项验证。
