# 🔮 Mystic Tarot Oracle

AI 塔罗牌占卜单页应用。Vite + React 19 + TypeScript，样式走 Tailwind v4 本地构建，动画用 motion，解读由 **DeepSeek** 提供。

## 本地运行

**前置要求**：Node.js

```bash
npm install
npm run dev
```

默认打开 http://localhost:3000

## 配置 API Key

不需要改任何文件。首次点击「REVEAL PROPHECY」时会弹出输入框，粘贴你的 DeepSeek API Key 即可。

- 密钥保存在浏览器 `localStorage`（键名 `tarot.deepseek.apiKey`），下次打开自动沿用，不必重复输入
- 想更换或清除：点右上角的钥匙图标
- 申请地址：https://platform.deepseek.com/api_keys

密钥只存在你自己的浏览器里，不会上传到任何服务器，也不会写进代码仓库。

## 交互流程

整条流程由同一套坐标系统驱动：每张牌在任意阶段都有一个 `Pose`，由 motion 补间，所以任意两个布局之间都能平滑过渡。

1. **卡带**：整副牌以 -16° 斜向紧密排布、无缝横向滚动，展示牌面。切换牌组时新增的牌从下方错峰飞入。
2. **洗牌**：卡带上的牌原地起飞、旋转聚拢成一叠。
3. **成阵**：预留的牌散开成所选牌阵，切换牌阵时直接滑向新坐标，不重排 DOM。
4. **选牌**：整副牌按张数自动分排摊开（22 张一排、78 张两排、手机三排），抽中的牌飞回牌阵对应的虚线位。
5. **解读**：牌阵放大翻开，右侧（手机为底部抽屉）显示牌义，可逐张点开看。

## 关于解读

- 模型：`deepseek-flash`（DeepSeek-V4.1-Flash）
- 接口：OpenAI 兼容格式，`https://api.deepseek.com/chat/completions`
- 已关闭思考模式（`thinking: { type: 'disabled' }`），塔罗解读属于创意写作，不需要推理链，响应更快也更省

## 部署

任何静态托管都可以（Vercel、Cloudflare Pages、Netlify 等），无需配置环境变量，也无需服务端。

访问者在自己的浏览器里填入各自的 Key，互不影响。

## 技术说明

- **Tailwind v4 走 Vite 插件本地构建**（`@tailwindcss/vite`），不再用 CDN。主题扩展写在 `index.css` 的 `@theme` 里。
- 3D 翻转依赖三个工具类：`transform-style-3d`、`backface-hidden`、`rotate-y-180`，定义在 `index.css` 底部。
- 牌面、卡背全部用 CSS/SVG 绘制，不引用任何外部图片，断网也能完整显示。

## 目录

```
components/
  Card.tsx              牌面与卡背
  stage/
    layouts.ts          各阶段坐标计算（卡带/洗牌/牌阵/扇面）
    CardStage.tsx       按阶段给每张牌分配 Pose 并补间
    StageCard.tsx       单张牌的翻转与正反面
    RiverStrip.tsx      斜向滚动卡带
services/
  deepseekService.ts    解读接口、密钥读写与错误归类
```

## 牌阵

| 牌阵 | 张数 | 用途 |
| --- | --- | --- |
| 每日指引 | 1 | 当下的核心课题 |
| 圣三角 | 3 | 过去、现在、未来的流向 |
| 钻石阵 | 5 | 全方位的深入分析 |

牌组可在首页切换：大阿卡纳（22 张）或完整塔罗（78 张）。
