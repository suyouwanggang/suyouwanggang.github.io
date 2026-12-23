本文档指导你在服务器上安装 ET-AI 需要的两个 Docker 服务（沙箱、文档转换）。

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
| `docker-workspace-path` | 容器内的工作目录，保持 `/workspace` 即可 |
| `endpoint` | 文档转换服务的地址。两个服务装在同一台机器就填 `localhost`；如果装在另一台机器，填那台机器的 IP |
| `secret` | 文档转换服务的签名密钥，需与服务端配置的 `secret` 完全一致，填错会导致所有文档转换失败 |

> 如需多台 Docker 沙箱宿主组成宿主池，可改用 `ai.skill.security.docker-hosts`（列表项含 `host`，可选 `container-name` / `workspace-path`；配置后忽略 `docker-host`）。每个宿主都要预先建好同镜像容器；`host` 远程地址用 `ssh://root@IP:端口`，host 段填 IP。

改完后重启 ET-AI 应用。

---

## 第七步：在 ET-AI 里试一次

用 AI 生成一个文档（比如让它把一段 Markdown 转成 Word），能正常生成就说明全部配置正确。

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

---

## 需要卸载重装时

```bash
# 停止并删除两个容器
docker rm -f et-skill-sandbox pandoc-mermaid-server

# 然后从第一步重新开始
```

容器删除不会影响已经导入的镜像，直接重新执行第三步、第四步即可，不用重新导入。
