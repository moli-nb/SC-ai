# SC-ai
把 Supercell 游戏内帮助中心的 AI 助手（阿尔缇GP1、A.R.E.N.A.、梅维斯等）封装为 OpenAI 兼容 API。

零依赖，单文件 `server.js`（约 5.3KB），Node 18+ 直接运行。

## 运行

```bash
node server.js                     # 默认端口 8792
PORT=8080 node server.js           # 自定义端口
KEY=sk-xxx node server.js          # 使用固定 key（不随机生成）
```

每次启动自动生成随机 API key（`sk-` 前缀 + 48 位 hex），启动日志会打印：

```
scai :8792
key: sk-7f2cc04fd1dbe765302789010c0353d30c868fd79e674e36
```

所有请求需带 `Authorization: Bearer <key>` 或 `x-api-key: <key>`，否则 401。重启后 key 会变，客户端需更新；想固定 key 就用 `KEY` 环境变量覆盖。

## API

### GET /v1/models

返回可用模型列表。

### POST /v1/chat/completions

OpenAI 兼容，支持 `stream`。

```json
{
  "model": "brawl-stars",
  "messages": [{"role":"user","content":"你好"}],
  "stream": false
}
```

响应为标准 OpenAI chat completion 格式。

**额外可选字段**：`session_id`（字符串，会话隔离用）。

## 模型（7 个）

| 模型名 | 游戏 | 助手 |
|---|---|---|
| brawl-stars | 荒野乱斗 | 阿尔缇GP1 |
| clash-royale | 皇室战争 | A.R.E.N.A. |
| clash-of-clans | 部落冲突 | B.O.T.O. |
| hay-day | 卡通农场 | 梅维斯 |
| boom-beach | 海岛奇兵 | 恐怖博士 |
| mo-co | 破坏突击队 | 艾莉 |
| squad-busters | 爆裂小队 | 帽子 |

也接受 `supercell-` 前缀别名（如 `supercell-brawl-stars`）。

## 工作原理

上游接口（`ingame.help.supercellsupport.com`）：

1. `POST /api/chat/init` — 传入随机合法 playerTag + 随机 UUID 会话，返回匿名 JWT（24h 有效，`auth:"none"`）。
2. `POST /api/chat/send` — 带 `Authorization: Bearer <token>` + 全量 `chat_history`，返回机器人回复。

实测结论：

- 请求头最小只需 `Content-Type: application/json`，不需要 UA/Origin/Cookie。
- playerTag 只校字符集 `0289PYLQGRJCUV`（4~9 位），不校账号真实性，可随机生成。
- 上游无状态，上下文完全靠 `chat_history` 全量传递。

## 会话机制

- 指纹：显式 `session_id` > 第一条 `user` 消息内容（前 200 字）。
- 不用 `user` 字段（客户端常带固定值）和 `messages[0]`（常是固定 system prompt），否则不同对话会串会话。
- 同一指纹复用同一上游会话（tag/sid/ssid 不变），服务端累积历史（增量去重，上限 8000 字符）。
- 客户端可以只发新消息，也可以发全量历史，两种都兼容。
- 会话存在内存中，重启即清空。

## 流式

上游非流式，服务端拿到完整回复后按 **105 tok/s**（90~120 区间中值）伪流式吐块，每块 12 字符。token 估算：CJK 字符 1 token，其他 4 字符/token。

## token 缓存

按游戏缓存匿名 JWT，24h 有效（固定 24h，不解析 exp）；send 返回 401 时自动重新 init 并重试一次。

## 部署（宝塔）

1. 上传 `server.js` 到服务器（如 `/www/wwwroot/scai/`）。
2. 宝塔 Node 项目或 systemd：`node server.js`。
3. Nginx 反代子域到 `127.0.0.1:8792`。
4. 客户端 baseURL 填子域，模型名选上表。
