# Round 1 · 平台 / 多端打包工程师（platform）

## 一句话立场
PWA 已是可用的第一阶段发布形态；Android Capacitor 壳排 P1 后；微信 WebView 壳条件未满足、延后；原生复用砍掉。

## 逐项评审

### P0-1 美术升级试点 —— 结论：保留原样
- 理由：素材是 `sprites.json` 字符矩阵，`renderer.ts` 走 canvas→dataURL 整数倍放大，与打包形态无关。
- 落地要点：无平台改动；风险：原生渲染需改小程序 canvas 解码。

### P0-2 新手流程与数值卡点复测 —— 结论：保留原样
- 理由：非平台职责；仅提醒引导首屏是首次手势，决定 `unlockAudio` 能否生效。

### P0-3 工程上线基础（发布形态部分）—— 结论：修改后保留
- 理由：PWA 底子完整——`index.html` 有 viewport-fit=cover、theme-color、apple-touch-icon；manifest 为 standalone/portrait + 192/512/maskable；`global.css:180` 为 480px 容器 + `100dvh` + 安全区变量。缺口三处：①`public/sw.js:7-13` 只预缓存 5 条壳资源，**不含 hashed JS/CSS/字体**，离线前未打开的 `BattleScreen`/`ModalHost` 懒加载 chunk 会 504；②`dist/assets` 3.3MB，字体占 2.07MB（woff2 602KB + 冗余 woff 1.47MB）；③`starbond-v2` 与构建无关联，`skipWaiting` 下新旧 chunk 可能短时混用。
- 落地要点：构建注入完整预缓存清单、cache 名绑版本；`main.tsx:23` 在原生环境跳过 SW 注册；去 woff、字体子集化（估算 ~200KB），预算：首屏 ≤400KB gzip / 字体 ≤250KB / 全包 ≤2MB。
- 风险：子集化缺字会回退系统字体，需脚本校验。

### P1-4 新玩法 / P1-5 养成横向扩展 / P1-6 内容扩容 —— 结论：均保留原样
- 理由：`src/game` 4641 行纯 TS，无 `window/document/localStorage/navigator` 依赖，不受打包影响；P1-6 把 `sprites.json` 增量纳入体积预算。

### P1-7 留存向外围 —— 结论：保留原样
- 理由：纯前端任务/签到无平台成本；勿引入微信登录/推送，以免倒逼小程序与后端提前。

### P2-8 后端最小模块 —— 结论：修改后保留
- 理由：这是多端路线的真正前置——WebView 内 localStorage（`starbond-save-v1`）清缓存/换机即丢。`store.ts:479` 用 `persist` 默认存储，改 `createJSONStorage(() => adapter)` 即可，适配层兼顾 Capacitor Preferences 与小程序 storage。
- 落地要点：先抽象 `StateStorage`；云存档前不承诺多端同步。

### P2-9 异步竞技场 / P2-10 可跳过 P2 —— 结论：均保留原样
- 理由：引擎纯 TS 复用与平台无关；平台侧倾向先单机 + PWA/Android 内测，后联网。

### P3-11 多端打包 —— 结论：拆出 MVP 单独先做（Android Capacitor 先行，iOS/小程序 WebView 壳延后，原生复用砍掉）
- **A. Capacitor Android（先做，约 3~5 人日）**：`base: './'` 已就绪，无路由（纯 `uiStore` 切屏），`webDir: 'dist'` 即可。清单：①`@capacitor/app` 返回键（现零 `popstate/history` 监听）需「关弹窗→退出战斗确认→非首页回首页→首页再按退出」；②`@capacitor/status-bar` + 现有 safe-area 确认沉浸式不遮挡；③音频：`App.tsx:57-66` pointerdown 解锁在 WebView 可行，需补 `appStateChange/visibilitychange` 挂起恢复；④插件：haptics、preferences（替代 localStorage，与 P2-8 合并）、share、splash；⑤上架：keystore、adaptive icon、隐私政策、权限最小化，国内渠道需软著/APP 备案。
  验收：返回键逐级不退出；首触后音效/BGM 正常、切后台恢复；安全区不遮挡；离线可玩。
- **B. iOS Capacitor（暂缓）**：4.2——纯 WebView 壳易拒，需触觉/分享/原生导航等原生价值；3.1.1——当前无真实支付不触发，若 P3-12 卖礼包/通行证则必须 IAP（30% 抽成、禁外链）；另需开发者年费与隐私清单。
- **C. 小程序 WebView 壳（延后，硬条件未满足）**：需企业/组织主体（个人主体不能用 web-view）、业务域名 ICP 备案 + HTTPS + 后台校验文件；web-view 内不能用微信支付，iOS 小程序禁虚拟支付；首屏要拉 3.4MB 须先瘦身 + CDN；存档与微信身份无关、清缓存即丢（依赖 P2-8）；返回由小程序接管，体验割裂。
- **D. 原生渲染层复用（砍掉）**：`src/game` 4641 行可复用（Zustand 可在原生 JS 运行，persist 换 adapter）；但 6566 行 TSX（screens 2888 + modals 2336 + components 1342）+ 4895 行 CSS 全重写，外加 `renderer.ts`（canvas）与 `sfx.ts`（WebAudio）适配，≈1.1 万行等于重做客户端，仅在小程序成主渠道时再评估。

### P3-12 运营能力 —— 结论：修改后保留
- 理由：配置化与 BGM 升级无平台障碍；但收真钱即触发 iOS 3.1.1 与安卓支付 SDK，须与发布顺序同定；音频文件化纳入预算并补后台静音。
- 落地要点：配置走 P2-8；新增音频估算 ≤1.5MB 并懒加载。

## 我认为计划遗漏的
1. **离线完整性验收**：补「断网后 5 页签 + 战斗 + 弹窗可打开」e2e 用例。
2. **字体治理**：2.07MB 字体是首屏与低端机最大瓶颈，并入 P0-3。
3. **App 生命周期**：后台节流时 `App.tsx:48-54` 体力轮询的补算与音频恢复。

## 对“推荐执行顺序”的立场
同意先 P0 内测，载体就是现有 PWA，无需等打包；Android 壳作为 P1 与 P2 间的独立小迭代；iOS/小程序设为「留存达标 + 主体/备案/云存档就绪」后的决策闸门。

## 我最想挑战的一个假设
挑战 producer 与 README 第六节「多端只是套壳、`src/game` 可低成本复用」的假设：UI 重写约 1.1 万行，PWA 离完整离线还差一份预缓存清单——第一阶段不打包，先把 PWA 做扎实。
