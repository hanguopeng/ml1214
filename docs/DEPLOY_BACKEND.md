# 轻后端 MVP：部署与使用说明（4 核 4G Linux 服务器）

> 状态：**MVP 已交付（2026-12-28，`CONTENT_VERSION = '10'`）**，零 npm 依赖：`node:http` + `node:sqlite` + `node:crypto`。
> 能力：设备匿名登录、云存档（乐观锁 revision）、排行榜（星塔 / 周常 / 战力，按赛季）。
> 设计原则：**本地优先**——客户端离线可玩、不联网不报错；云端只做「备份 / 多设备 / 排行榜」的增量能力。

---

## 1. 目录结构

```
server/app.mjs          API 实现（createApp / startServer，可被测试直接引用）
server/index.mjs        入口（读取环境变量、优雅退出）
server/app.d.mts        给 TypeScript 测试用的类型声明
server/Dockerfile       API 镜像（node:22-alpine，零依赖）
deploy/Dockerfile.web   多阶段：npm ci + npm run build → Caddy 托管 dist/ 并反代 /api
deploy/Caddyfile        自动 HTTPS + SPA 回退 + 缓存头
docker-compose.yml      api + web 两个服务，命名卷 starbond-data（SQLite）
.env.example            部署配置样例（DOMAIN / TOKEN_SECRET / CORS_ORIGIN）
src/game/cloud.ts       客户端（云存档 / 排行榜 / 设备码）
src/modals/SettingsModal.tsx  设置页「云存档与排行榜（测试版）」区块
tests/server.test.ts    服务端接口测试（5 项）
tests/cloud.test.ts     客户端逻辑测试（4 项，mock fetch）
```

## 2. 服务器部署（3 条命令）

前置：Linux 服务器已装 Docker 与 Docker Compose 插件；域名 A 记录已解析到服务器公网 IP；防火墙 / 安全组放行 80 与 443（若用云服务器安全组需单独放行）。

```bash
git clone https://github.com/hanguopeng/ml1214.git starbond && cd starbond
cp .env.example .env
# 编辑 .env：DOMAIN=你的域名；TOKEN_SECRET=$(openssl rand -hex 32) 生成的长随机串
docker compose up -d --build
```

- 构建会先在 Docker 内 `npm ci && npm run build` 生成 `dist/`，再由 Caddy 托管；首次启动 Caddy 自动申请 HTTPS 证书（需 80/443 可达）。
- 验证：`curl https://你的域名/api/health` 返回 `{"ok":true,"version":"0.1.0",...}`；浏览器打开域名应进入游戏，设置页出现「云存档与排行榜（测试版）」。
- **没有域名临时验证**：`.env` 里 `DOMAIN=:80`，用 `http://服务器IP/` 访问（无 HTTPS，正式使用请配域名）。
- 资源占用：API 常驻内存约 40~60 MB，SQLite 单文件；4 核 4G 余量充足。

## 3. 日常运维

```bash
# 查看状态 / 日志
docker compose ps
docker compose logs -f --tail=100 api

# 备份 SQLite（热备，不停止服务）：输出到宿主机当前目录
docker compose exec api node -e "const {DatabaseSync}=require('node:sqlite');const db=new DatabaseSync('/data/starbond.sqlite');db.exec(\"VACUUM INTO '/data/backup-'+Date.now()+'.sqlite'\")"
docker compose cp api:/data ./backup-$(date +%F)
# 说明：/data 为命名卷 starbond-data；上面的 VACUUM INTO 生成一致性快照后再拷出

# 升级到新版本
git pull
docker compose up -d --build

# 回滚前端 / 服务端：git checkout <上一个提交> && docker compose up -d --build
```

- 建议每周把备份拷到异地（或加一条 cron）。
- 重置某个用户云端存档：`docker compose exec api node -e "...DELETE FROM saves WHERE user_id=?"`（谨慎）。
- 健康检查：`docker compose ps` 中 api 的 HEALTHCHECK 为 `wget /api/health`。

## 4. 环境变量

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `DOMAIN` | Caddy 站点地址；填域名自动 HTTPS，`:80` 为 HTTP 验证 | 必填 |
| `TOKEN_SECRET` | 令牌 HMAC 签名密钥（≥32 位随机串；更换后所有旧令牌失效，客户端会自动重新登录） | 必填 |
| `CORS_ORIGIN` | 允许的跨域来源；同源部署保持 `*` 即可 | `*` |
| `PORT` / `DB_PATH` | API 容器内端口与 SQLite 路径（compose 已固定） | `8787` / `/data/starbond.sqlite` |

## 5. API 一览

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 否 | `{ ok, version, time }` |
| POST | `/api/auth/device` | 否 | `{ deviceId(8~128), name? }` → `{ token, userId, name, expiresAt }`；同一 deviceId 幂等返回同一用户 |
| GET | `/api/profile` | 是 | 当前用户 `{ userId, name, createdAt }` |
| POST | `/api/profile` | 是 | `{ name }` 改名（截断 12 字） |
| GET | `/api/save` | 是 | `{ revision, updatedAt, data }`；无存档 404 |
| PUT | `/api/save` | 是 | `{ data, baseRevision, force? }`：首次写入 `revision=1`；`baseRevision !== 当前 revision` 且非 force → **409** 并返回服务端 `data`；成功 `revision+1` |
| GET | `/api/leaderboard?board=&season=&limit=` | 否 | 公开榜单，`board ∈ tower/weekly/power`；`limit` 1~100 默认 50；`season` 缺省为当前 ISO 周（power 为 `all`） |
| GET | `/api/leaderboard/me?board=&season=` | 是 | 我的名次 `{ entry \| null }` |
| POST | `/api/leaderboard` | 是 | `{ board, score, season?, meta? }`，只保留最高分；返回 `{ best, rank }` |

- 令牌：`<userId>.<过期毫秒>.<HMAC-SHA256>`，有效期 30 天；客户端存 `localStorage['starbond-cloud-token']`。
- 设备码：客户端首次生成 `web-<uuid>` 存 `starbond-device-id`；服务端只存 `sha256(deviceId + ':' + secret)`，不存明文。
- 限制：单请求体 ≤ 512 KB（存档）、8 KB（排行榜提交）；每 IP 每分钟 240 次；昵称 12 字、meta 最多 8 个字段。

## 6. 客户端使用（设置页）

1. 打开「设置」→「云存档与排行榜（测试版）」→ 点 **连接云端**（健康检查 + 设备匿名登录，状态行显示「已连接云端：昵称（账号 #id）」）。
2. **上传存档**：把当前本机进度上传；若云端已有更新版本会弹「云端存档冲突」确认框，可选择「用本机覆盖云端」。
3. **从云端恢复**：确认后覆盖本机进度（本机存档会先自动备份，与手动导入同一套 `importSaveData` 校验）。
4. **排行榜**：点「星塔榜 / 周常榜 / 战力榜」查看本周前 20；「提交我的成绩」自动取当前 星塔最高层 / 周常最高分 / 队伍战力提交。
5. 未部署后端时：点连接会提示「无法连接云端（未部署后端或网络不可用）」，不影响任何单机 / 离线功能（e2e 与离线验收不会触发网络请求）。

## 7. 安全与已知边界（MVP 取舍）

- **匿名设备码**：换设备 / 清浏览器数据会生成新账号（旧云端存档仍在，可用旧设备码或后续加「绑定码」找回）；不做密码 / 手机号。
- **无强防作弊**：排行榜分数由客户端上报（单机刷取定位），只做范围校验（0~1e12）；如需上榜审核，后续加服务端存档校验或人工抽查。
- **无自动同步**：当前为手动上传 / 恢复（避免冲突合并的复杂度）；后续可加「战斗结算后静默上传 + 启动时拉取对比」。
- **单实例 SQLite**：4C4G 单机足够（WAL 模式）；如未来多实例再换 Postgres。
- **HTTPS 必需**：正式使用请配域名（Caddy 自动证书）；`:80` 仅用于临时验证。

## 8. 后续路线（建议）

| 优先级 | 项 | 说明 |
| --- | --- | --- |
| P1 | 自动同步 | 结算后静默上传 + 启动时比较 `revision`；冲突时提示选择 |
| P1 | 账号绑定码 | 生成 8 位绑定码在另一台设备找回云端存档（不引入手机号） |
| P2 | 排行榜分页 / 我的名次展示 / 赛季奖励 | 服务端已有 `me` 接口与赛季字段 |
| P2 | 存档校验（基础反作弊） | 校验金币 / 等级等字段范围，标记异常成绩 |
| P2 | 埋点上报 | 把本地漏斗事件可选上报（需先过隐私评审） |
