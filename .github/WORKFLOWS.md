# CI/CD 与 Nginx + Traefik 部署

参考两个项目的测试、安全门禁和本地 runner 预览机制，本项目使用：
**父机 Nginx 终止 TLS → 共享 Traefik 自动路由 → 每环境 Compose
（Nginx 静态站点、Go API、PostgreSQL）**。
部署在 runner 本机完成，不需要 SSH 或镜像仓库。

## 工作流

| 文件 | 触发 | 内容 |
| --- | --- | --- |
| `ci.yml` | 所有分支/标签 push、PR、手动 | 统一编排检查；全部成功后调用 preview，标签再调用 release |
| `backend-ci.yml` | CI 调用 | 格式/module 检查、race、vet、编译、golangci-lint |
| `web-ci.yml` | CI 调用 | 前端单测、TypeScript 和构建检查 |
| `quality-pr.yml` | CI 调用 | actionlint、部署脚本 Bash 语法 |
| `openapi-lint.yml` | CI 调用 | Spectral 检查实际的 `docs/openapi.yaml` |
| `react-doctor.yml` | CI 调用、每周/手动 | React 源码诊断 |
| `security.yml`、`secrets-gitleaks.yml` | CI 调用 | govulncheck、gosec、Yarn 高危审计、Git 历史密钥扫描 |
| `security-nightly.yml` | 每日北京时间 12:00、手动 | 调用同一套安全检查，避免重复实现 |
| `preview.yml` | CI 检查全部成功后调用 | 在 preview runner 独立构建 API/前端，完整容器栈冒烟验证，再部署 |
| `release.yml` | 标签 CI/preview 构建成功后调用 | 在 preview runner 交叉编译各平台 API，打包独立静态前端并发布 GitHub Release |
| `cleanup.yml` | PR 关闭、分支/标签删除 | preview runner 停止 Compose，Traefik 移除路由，保留数据库 |

CI 与 preview 采用可复用 workflow 拆分，通过 `needs` 建立同次运行的门禁关系，
不依赖多个独立 push 工作流之间的状态查询，也不通过 `workflow_run` 引入跨运行产物。
CI 的前端构建和 Go 编译仅用于检查；preview runner 会重新构建同一提交的部署产物。
preview 的 integration job 使用 PostgreSQL/API/Web Nginx/Traefik，检查 readiness、
首页、SPA、未知域名 404，以及变更 labels 后新域名可用、旧域名失效，
结束后清理专属测试网络和数据库。此检查不需要服务器 SSO secrets。
`DEPLOY_ENABLED=false` 时仍执行 preview 构建/冒烟，只有实际部署被跳过。
部署目录不再包含 Python 文件；域名生成和过期部署检查统一在 `deploy-local.sh` 中实现，使用 Bash + jq + gh。

原参考 workflow 中其他项目的 `cmd/migrate`、`cmd/account`、`webembed`、
`test:e2e`、`build:preview` 和根目录 Dockerfile 均未照搬。本项目数据库迁移在
API 启动时执行，发行包是 API + 独立 `web/` 静态文件，部署镜像在本地构建。

扫描全部阻断发布，没有 `continue-on-error`。Yarn 依赖审计阻断 high/critical，
审计服务异常或缺少结果也失败。现有代码/依赖若命中安全问题，需要修复后再发布。
内部代码使用本地 `volun-data-ci` runner；fork PR 的测试、安全检查使用
`ubuntu-latest`，并禁止部署。内部 PR 测试 GitHub 合并提交，域名取 head SHA。
push 与 PR 是独立事件，有 PR 的分支可以同时拥有 branch 和 PR 环境。

## 域名与环境

| 类型 | 地址 | 稳定环境 ID |
| --- | --- | --- |
| 默认分支 | `https://volun-data.cg8.tech` | `production` |
| 分支 dev | `https://branch-dev.volun-data.cg8.tech` | `branch-dev` |
| PR #42 | `https://pr-42-0123456789ab.volun-data.cg8.tech` | `pr-42` |
| 标签 v1-0-0 | `https://tag-v1-0-0.volun-data.cg8.tech` | `tag-v1-0-0` |

普通小写字母/数字/连字符名称原样保留。点、斜线、大小写、中文或过长的名称
转换为 DNS slug 并添加 8 位 SHA256 摘要，避免不同 ref 共用数据库或域名。
如 `v1.2.3` 对应 `tag-v1-2-3-<8位摘要>`。DNS 标签长度不超过 63。

每个 PR 使用稳定槽位，更新提交替换旧地址并保留其数据库；不是每个 SHA
永久保留一套服务。生产、分支、标签、PR 的数据库相互隔离。清理永不删除生产。
cleanup 只 checkout 默认分支；工作流文件需先进入默认分支才能处理清理事件。

## 配置本地 Linux x64 runner

注册两个独立 runner 实例，使用不同标签：

| Label | 职责 | 主机要求 |
| --- | --- | --- |
| `volun-data-ci` | backend/web/quality/OpenAPI/React/security | Linux x64、git、gcc（race）、Python 3、Bash、curl；Go/Node 由 actions 配置，无需生产 Docker 权限 |
| `volun-data-preview` | 独立构建、容器冒烟、部署、清理、发行打包 | Linux x64、Docker Engine、Compose v2、git、jq、Bash、curl、OpenSSL、flock、GNU coreutils、gh；VM 上的共享 Traefik |

在 GitHub Settings → Actions → Runners → New self-hosted runner 获取下载/注册命令。
分别在两个 runner 安装目录注册、安装 service：

```bash
# CI runner
./config.sh --url https://github.com/<owner>/<repo> \
  --token '<临时注册token>' --labels volun-data-ci

# 另一个目录/主机上的 preview runner
./config.sh --url https://github.com/<owner>/<repo> \
  --token '<临时注册token>' --labels volun-data-preview
```

不要给同一实例同时添加两个标签，否则无法达到构建资源隔离目的。可以部署在
不同机器；preview runner 与 Traefik 在同一 VM，父机 Nginx 可以位于另一台机器。
内部 push 权限意味着可在 runner 上执行代码，只授予可信维护者。
fork PR 仅在 `ubuntu-latest` 执行 CI，完全跳过 preview/release。
允许访问 GitHub、依赖镜像源、npm 官方审计服务和 Docker Hub。
configure-mirrors action 只设置当前 job 的下载源，不修改宿主 APT 或使用 sudo。

将 `RUNNER_USER` 替换为实际 runner 服务用户：

```bash
sudo install -d -o RUNNER_USER -g RUNNER_USER -m 755 /var/lib/volun-data
sudo install -d -o RUNNER_USER -g RUNNER_USER -m 700 /etc/volun-data
sudo install -o RUNNER_USER -g RUNNER_USER -m 600 \
  deploy/runtime.env.example /etc/volun-data/preview.env
sudo install -o RUNNER_USER -g RUNNER_USER -m 600 \
  deploy/runtime.env.example /etc/volun-data/production.env
```

分别填写生产、预览 SSO 凭据和联系人配置。不要把生产数据库/SSO secret 放入预览。
Compose 强制 APP_ENV=prod 和独立 PostgreSQL，关闭开发默认账号；前端 origin 与
SSO callback 自动设为当前域名。在 SSO 提供方登记实际 callback：
`https://<环境域名>/auth/sso/callback`。如果不支持泛域名 callback，需要逐个登记。
密码和配置放在服务器文件中，不提交仓库。

## Traefik：与 Angui 一致的 VM 路由

父机 Nginx 负责 DNS、证书和公网 80/443，转发到 runner VM 的 80 端口，
保留 Host；VM 内 Traefik 根据 Docker labels 分发到各环境 Web 容器。
runner 不需要 Nginx 的 sudo/reload 权限，Traefik 不处理 ACME 或证书。

`compose.proxy.yml` 按 Angui 的方式直接挂载只读 Docker socket，使用固定的
`traefik:v3.6.22`（兼容新版 Docker API），禁用默认容器暴露和 dashboard。
它创建 `volun-data-proxy` 网络，应用 Compose 只加入该共享网络；各环境的
API 和 PostgreSQL 仍使用自己的默认网络。每个 Web 用精确 Host label 注册路由，
未部署的域名返回 404，环境 Web/API/数据库均不单独发布宿主端口。
Docker socket 访问属于可信部署基础设施权限，preview runner 仅运行内部可信代码。

部署脚本会自动将代理配置保存到 `$DEPLOY_ROOT/infra/`，以固定项目名
`volun-data-proxy` 执行 `up -d --wait`，确保代理和共享网络存在。无需手动建网络，
无需 gateway IP、socket-proxy 或 `proxy.env.example`。也可以在首次部署前手动启动：

```bash
docker compose -p volun-data-proxy -f deploy/compose.proxy.yml up -d --wait
curl -i -H 'Host: undeployed.invalid' http://127.0.0.1:80/
```

VM 默认发布 `0.0.0.0:80`，通过部署网络/防火墙只允许父机 Nginx 访问。
若这台 VM 已经运行 Angui 并占用了 80，设置本项目 `PROXY_PORT=18080`，
父机 Nginx upstream 相应改成 `VM_IP:18080`，避免两个项目争用端口。
如果 Nginx 和 runner 位于同一宿主机，则同时设置 `PROXY_BIND_ADDR=127.0.0.1`、
`PROXY_PORT=18080`，Nginx upstream 使用 `127.0.0.1:18080`。
手动启动代理时使用相同的环境变量值，避免与自动部署配置不一致。

DNS 中 `volun-data.cg8.tech` 和 `*.volun-data.cg8.tech` 指向父机 Nginx。
使用 DNS-01 获取覆盖根域名及泛域名的证书，证书续期 reload 由父机管理员处理。
将 `deploy/nginx-host.conf.example` 中 `RUNNER_VM_PRIVATE_IP` 替换为实际 VM IP，
在父机安装一次配置：

```bash
sudo install -m 644 deploy/nginx-host.conf.example /etc/nginx/conf.d/volun-data.conf
sudo nginx -t
sudo systemctl reload nginx
```

示例位于 Nginx `http` context，证书路径为
`/etc/letsencrypt/live/volun-data.cg8.tech/{fullchain,privkey}.pem`，按父机实际位置调整。
Host 不得改成 VM IP，否则 Traefik 无法匹配域名。自动发布先通过 VM 回环端口检查
Traefik 路由，再通过公网 DNS 检查真实 HTTPS；不会把父机的 HTTPS 错误请求到 VM 本地。
VM 必须能访问父机的公网域名（或配置正确的内部 DNS）。

### 从之前的动态 Nginx 配置迁移

如果尚未部署旧版本，只按上述步骤初始化即可。如果已有旧环境，安排维护窗口并
暂停自动发布，先启动共享代理，再安装新的宿主 Nginx 示例并执行一次
`nginx -t` / reload，随后用新工作流重新部署现有环境。切换到 Traefik 后、
环境尚未重新发布前，对应域名暂时返回 404；部署完成后的 HTTPS 检查会确认恢复。
新的宿主配置必须去掉原来的
`include /var/lib/volun-data/nginx/*.conf;`，否则旧的精确域名配置会优先匹配。
如其他位置也 include 了旧配置，同样移除。迁移完成后可以撤销旧 runner 的
Nginx sudoers 规则；旧的动态配置文件可归档，数据库卷不需要删除。

若迁移失败并退回旧 Compose，需由管理员恢复相应旧 Nginx 配置；跨架构切换的
宿主配置不由应用回滚脚本自动管理。

## GitHub variables 与 environments

创建 `production`、`preview` 两个 Environments，可给 production 添加仓库发布保护。

| Variable | 默认与用途 |
| --- | --- |
| `DEPLOY_ENABLED` | 默认关闭，服务器就绪后设为 `true` |
| `DEPLOY_ROOT` | `/var/lib/volun-data`，仅存放环境状态与部署锁 |
| `PROXY_NETWORK` | `volun-data-proxy`，必须与共享 Traefik 配置一致 |
| `PROXY_PORT` | `80`；VM 的入口端口，须与父机 Nginx upstream 一致 |
| `PROXY_BIND_ADDR` | `0.0.0.0`；同机模式可用 `127.0.0.1` |
| `RUNTIME_ENV_FILE` | 可在各 environment 分别设置；生产默认 `/etc/volun-data/production.env`，预览默认 `/etc/volun-data/preview.env` |

域名集中在 `deploy/deploy-local.sh identity` 中计算。URL 写入 workflow run Summary，不自动发 PR 评论。
分支保护建议要求 backend、frontend、infrastructure、openapi、react 和 security 下的检查。
Dependabot 每周维护 Go、前端、Actions 和 Dockerfile 依赖。

## 部署与恢复

preview runner 按 run ID/attempt 保存独立构建的 API/前端产物 3 天，部署使用通过冒烟检查的同次 preview 产物构建本地运行镜像。
API 为静态 Linux amd64 二进制，以非 root 用户运行；容器站点也使用非 root Nginx。
首次部署随机生成 48 位 hex 数据库密码，保存在对应状态目录权限 600 的 `.env`，
后续复用，避免 PostgreSQL 初始化后密码漂移。

flock 串行化发布和清理。拿到锁后通过 GitHub API 确认 PR 仍开放、ref 仍存在且
提交最新，避免旧构建覆盖新版本或复活已关闭的环境。发布等待数据库/API readiness，
等待 Traefik 动态发现路由，再验证 HTTPS 首页和 `/readyz`。
HTTPS 检查使用真实 SNI 并校验证书，整个发布和清理过程没有 sudo 或 Nginx reload。

同环境更新需要重启服务，可能短暂不可用。失败时尝试恢复旧镜像、Compose 与环境
配置，Traefik 随旧容器 labels 恢复路由。
API 启动自动迁移数据库，**不自动撤销 schema 迁移**；不兼容生产迁移前必须备份，
并准备数据库恢复方案。上一版应用配置保存在 `.env.previous`。

```bash
# 由 runner 用户执行
slot=production
state="/var/lib/volun-data/environments/$slot"
docker compose -p "volun-data-$slot" --env-file "$state/.env" -f "$state/compose.yml" ps
docker compose -p "volun-data-$slot" --env-file "$state/.env" \
  -f "$state/compose.yml" logs --tail 100 api web
docker compose -p "volun-data-$slot" --env-file "$state/.env" \
  -f "$state/compose.yml" exec -T db pg_dump -U volun_data -Fc volun_data > backup.dump

# 手动停止一个预览，保留其数据库
DEPLOY_ID=pr-42 bash deploy/deploy-local.sh cleanup
```

清理保留数据库、状态文件及本地镜像。彻底删除预览需先核实槽位及备份，再对该环境
执行 Compose `down --volumes`。按保留策略清理停用环境和旧镜像，不执行全局 prune。

## 本地校验

```bash
go test -race -shuffle=on -count=1 ./...
go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.11.3 run ./...
go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.7 -shellcheck= .github/workflows/*.yml
bash -n deploy/deploy-local.sh
cd web && yarn install --frozen-lockfile && yarn test && yarn build
```

未调用 `test:browser` / `format:check`：package.json 引用的 `check-workspace.cjs`
目前不存在；CI 使用已有可运行的单测、typecheck 和构建。
