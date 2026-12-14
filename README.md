# 🔮 Mystic Tarot Oracle (`tarot.monocanto.com`)

古典韦特塔罗（Rider-Waite-Smith）占卜单页应用。基于 **Vite + React 19 + TypeScript（strict）+ Tailwind CSS v4 + Motion**，全套 78 张牌面均为纯 CSS/SVG 矢量绘制，断网亦可离线抽牌与查阅结构化总览。

## 本地开发与校验

**前置要求**：Node.js 22+（推荐 22 LTS 或 26+）

> **首次补全类型依赖提示**：原仓库 `package-lock.json` 尚未锁定 `@types/react` / `@types/react-dom`。在联网环境首次推送触发新版 CI（含 `npm run typecheck`）前，请先执行一次 `npm install -D @types/react@^19 @types/react-dom@^19` 并提交同步后的 `package-lock.json`。

```bash
npm ci
npm run typecheck
npm test
npm run dev
```

- 默认开发地址：`http://localhost:3000`
- 生产构建：`npm run build`
- 单元测试（Node 原生 `node:test`）：`npm test`

## AI 推理网关双模式（零前端明文密钥）

本项目**严禁**将任何 API Key 通过 `VITE_*` 环境变量打包进浏览器静态产物，支持两种安全推理通道：

1. **同源受控代理（默认，适用于 Monocanto `Line_00` 部署）**：
   - 前端默认向同源 `/api/tarot/chat`（可通过 `.env` 的公开变量 `VITE_TAROT_API_ENDPOINT` 调整）发起 OpenAI 兼容 SSE 流式请求，不携带任何前端密钥。
   - `Line_00` 宿主机 OpenResty 通过 `0600` 密钥片段注入限额子令牌并反代至本机 New API（`127.0.0.1:3010/v1/chat/completions`），启用零缓冲 SSE 与按 IP 限流。
   - 若同源代理尚未部署或返回不可达，前端会自动优雅引导访客填写自有 Key。
2. **自带密钥（BYOK）**：
   - 点击右上角钥匙图标填写自有 API Key（支持 DeepSeek、New API、OpenAI 或任意 OpenAI 兼容网关），可选自定义 Endpoint URL 与 Model（默认 `deepseek-chat`）。
   - 密钥仅保存在用户浏览器 `localStorage`，不上传至站点服务器，也不入库。

### 解读体验与安全特性

- **SSE 流式 + 渐进解锁**：逐张解读首字返回即刻解锁单牌阅读，后台并发流式织就终章总结；若终章偶发失败，完整保留逐张解读并提供独立“重试终章”入口。
- **请求取消与退避**：重开、返回或卸载时立即通过 `AbortController` 取消飞行中请求防止串台；遇到 HTTP 429 自动解析 `Retry-After` 响应头并合理退避（上限 10s）。
- **防刷与 Prompt 注入隔离**：前端限制提问长度 ≤ 300 字，服务层清洗伪造分隔符 `###` 并以 `<querent_question>...</querent_question>` XML 标签定界隔离。
- **完整本地历史**：`localStorage` 归档最近 20 次占卜，支持完整回顾原始牌面、逐张 AI 解读与整体神谕。

## 交互流程

整条流程由统一坐标系（`components/stage/layouts.ts`）驱动：

1. **留白牌墙（`DriftWall`）**：78 张牌按斜向列无缝漂移，切换大阿卡纳 / 完整塔罗时触发 3D 翻面。
2. **洗牌（Fisher-Yates）**：无偏随机洗牌并聚拢成叠。
3. **成阵**：6 套古典牌阵实时丝滑过渡。
4. **选牌**：支持拖拽、滚轮与键盘 Tab 聚焦自动居中的弧形牌扇。
5. **解读**：桌面端右侧常驻精读面板；移动端采用可下滑/点按收起的受控底部抽屉，收起后可无遮挡点击舞台任意卡牌与顶栏功能。

## 6 套古典牌阵

| 牌阵 | 英文名 | 张数 | 用途 |
| --- | --- | --- | --- |
| Daily Guidance | Daily | 1 | 当下的核心课题与指引 |
| The Triangle | Three Card | 3 | 过去、现在、未来的时间流向 |
| Mind · Body · Spirit | Sacred Triad | 3 | 物质现实、情绪心境与内在成长 |
| Relationship | Relationship | 4 | 关系双方立场、核心动态与走向 |
| Decision | Decision | 4 | 核心两难、双路径推演与建议 |
| Celtic Cross | Celtic Cross | 10 | 经典韦特十牌阵，深度复杂议题 |

牌组可在首页自由切换：**大阿卡纳（22 张）**或**完整塔罗（78 张）**。

## 目录结构

```text
App.tsx                         主流程编排、移动端抽屉状态、流式调度与历史抽屉
constants.tsx                   78 张韦特牌定义与 6 套牌阵配置
types.ts                        核心 TypeScript 类型定义
services/
  deepseekService.ts            双通道 AI 网关、SSE 流式、AbortSignal、Retry-After、Prompt 隔离
components/
  Card.tsx                      矢量牌面与卡背（支持背景墙轻量无网点模式）
  reading/
    SealButton.tsx              三层星盘小魔法阵封印按钮
    WholeReading.tsx            全屏渐进式神谕剧场（流式、终章重试、焦点陷阱）
  stage/
    DriftWall.tsx               首页斜向漂移牌墙（React.memo）
    CardStage.tsx               卡片舞台与 rAF 节流弧形牌扇
    StageCard.tsx               单张牌 3D 翻转容器
    layouts.ts                  统一坐标与 6 套牌阵几何计算
  ui/                           本地化 Radix/Motion 原语（BottomSheet, Dialog, Sheet, Tabs, TextEffect, Toast）
lib/
  shuffle.ts                    标准 Fisher-Yates 洗牌算法
  text-tokenize.ts              中英文混排逐字/逐词揭示分词器
  spread-stats.ts               牌阵结构统计与离线本地总览
  tarot-skill.ts                古典韦特占卜规范与上下文构造
  history.ts                    本地占卜历史存取
  motion.ts / tilt.ts / utils.ts / view-transition.ts
tests/
  tarot.test.ts                 Node 原生单元测试套件
```
