# 野性力量登录页原型验收记录

## 1. 验收结论

- 日期：2026-07-30；2026-07-31 补充冻结接力性能验收。
- 结果：A/B 首轮比较完成后，用户已选定 A 版；A 版“狼首门廊”、`WILD FORCE` 品牌加载序列、狼头连续镜头和落地页到登录页的性能冻结接力均通过实现验收。
- 范围：品牌加载序列、原落地页入口、动态狼头、冻结/恢复生命周期、点击前登录场景预热、模拟认证状态、桌面与移动布局、键盘主流程、WebGL/静态降级、低动效、性能 trace 和原始参考文件完整性。
- 不代表：真实账号、短信、邮件、白名单服务、云端历史或生产素材授权已经完成。

## 2. 自动检查

性质：本节是可重复执行的源码、文件、哈希、图片格式/尺寸和语法检查，不声称代替浏览器行为测试。CTA、焦点、响应式、WebGL 和认证流程由第 3 节的真实 Chromium 操作验收。

执行：

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/shared/auth-demo.js
node --check prototypes/login-a/app.js
node --check prototypes/login-a/louver-motion.js
node --check prototypes/login-a/reference-runtime.js
node --check prototypes/login-b/app.js
node --check prototypes/login-b/wolf-stage.js
node --check scripts/measure-login-portal.mjs
```

观察结果：

- 原始参考页面 SHA-256 保持为 `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`。
- 四个本地狼图与深度图存在且格式正确。
- A/B 两版所需文案、模式、低动效规则和无障碍错误播报存在。
- A 版包含可降级狼头舞台、批准色板、24/48/28 桌面构图、邮箱验证码默认路径和渲染资源释放边界。
- A 版包含运行时加载品牌接管、明确的 `ready/pending/missed` 状态、幂等顶部品牌写入和非圆锥渐变降级；观察器不监听原动画的逐帧属性变化。
- A 版连续镜头包含 `bridge → content → locked` 可观察阶段、恒亮几何揭幕、独立混合模式合成层、阻尼百叶和可暂停 WebGL 生命周期；验证器禁止恢复入场暗场或 `wolf-assemble` 材质动画。
- A 版包含独立参考页生命周期控制器、iframe reload 重装、getter 恢复、冻结失败的 WebGL 静态降级、运行时恢复后的渲染器重建，以及不可见但可布局的登录门预热断言。
- `scripts/measure-login-portal.mjs` 通过 Chromium frame tree、明确 CTA 性能标记和 1.7 秒测量窗口输出可重复的 RAF/GPU 门槛；trace 同时保存测量元数据。
- B 版无参考站品牌文字、远程脚本、远程字体或远程图片。
- 模拟认证未使用请求或浏览器持久化接口。
- 所有 JavaScript 文件通过 Node 语法检查。

## 3. 真实浏览器验收

环境：Chromium（agent-browser 0.31.1），本地静态服务器，Node.js 24.15.0。

复现入口：从项目根目录运行 `python -m http.server 8770 --bind 127.0.0.1`；桌面使用 `http://127.0.0.1:8770/prototypes/login-a/#login` 与 1440×1000，移动端在导航前设置 390×844，低动效在导航前设置 `media light reduced-motion`。本节结果来自实际浏览器操作和本地截图，不由 `verify-login-prototypes.mjs` 自动宣称。

| 场景 | 观察结果 |
| --- | --- |
| A 版 1440×1000 落地页 | 完整源码落地页先显示；加载完成后左上品牌为 `WILD FORCE`；`OPEN THE TRAIL` 与 `ENTER HERE` 保持可访问；控制台无致命错误。 |
| A 版 1440×1000 品牌加载 | 计数运行时中央显示 `WILD FORCE` 与 `AWAKEN · THE FORCE`，220px 方框、四个校准点和三位计数清晰；原 `feylin` 不可见；页面宽度与视口均为 1440px。加载完成后状态为 `referenceLoader=branded`，顶部仍为 `WILD FORCE`。 |
| A 版 1440×1000 狼首门廊 | 页面宽度和视口均为 1440px；桌面构图为 24/48/28；WebGL 显示 `DEPTH ACTIVE`；狼头、完整宣言和表单无遮挡；右栏 `scrollHeight === clientHeight === 908`。 |
| A 版连续镜头 | 点击 `OPEN THE TRAIL` 后阶段依次为 `bridge → content → locked`；入口立即将 iframe 设为 inert，稳定后焦点位于 `a-identity`；狼头舞台和 canvas 的 opacity 均为 1，canvas 入场动画为 `none`，滤镜恒定为 `saturate(0.76) contrast(1.05) sepia(0.035)`，控制台无错误。 |
| 点击前登录场景预热 | 1440×1000 落地页阶段，登录门 `hidden === false` 但保持 `closed / inert / aria-hidden`；gate 布局为 1440×1000，wolf canvas 的 CSS 尺寸与 backing store 均为 690×908，`wolfReady=webgl`，登录渲染循环仍为暂停状态。 |
| 参考场景冻结与恢复 | CTA 后首个桥接检查中，参考文档为 `data-wild-force-lifecycle=suspended`、`document.hidden=true`、`visibilityState=hidden`；稳定后继续 suspended。点击返回后恢复 active、`hidden=false`、iframe 可交互，焦点返回 `reference-stage`。 |
| 性能 trace | 最终代码在 CTA 后 1700ms 同条件窗口内，参考 iframe `FireAnimationFrame` 总耗时为 `15.499ms`，相对 `1801ms` 基线下降 `99.14%`；`GPUTask` 为 `445` 次、总计 `170.348ms`、单次最高 `26.511ms`，低于 1000 次门槛。原始 trace 保存在本机临时文件 `wild-force-portal-trace.json`，不提交仓库。 |
| `#login` 直达与重载恢复 | 直接打开 `#login` 后仍为 WebGL、canvas 690×908、参考页 suspended、阶段 locked、焦点位于 `a-identity`；暂时控制器失败会释放登录 WebGL并显示静态狼图，后续 iframe load 恢复成功时可重建渲染器，`?static=1` 不重建。 |
| 恒亮揭幕与合成隔离 | 狼头通过 `clip-path: inset(0 50%) → inset(0)` 从中央向两侧揭幕；`wolf-stage` 为 `isolation:isolate`，原落地页碎片不再透入登录狼头。固定 25% 裁切探针与 locked 帧在同一狼头区域 `(520,120,860,900)` 的灰度均值均为 `0.3902`，差值 `0.0%`。 |
| 运行中动效偏好切换 | 实际观察到 desktop `webgl` → 390px `static` → desktop `webgl` → reduced-motion `static`；初始 mobile → desktop 和初始 reduced-motion → normal 也能恢复 `webgl`，无重复动画循环或控制台错误。 |
| B 版 1440×1000 首屏 | WebGL 深度舞台启用，狼头扫描、表单和大标题无遮挡；所有本地资源返回 200。 |
| A 版 390×844 狼首门廊 | 页面宽度与视口均为 390px，无横向溢出；顺序为品牌、宣言、359px 狼头、登录区；首屏可见完整狼眼和 `ENTER THE WILD`；自动使用 `STATIC SIGNAL`。 |
| A 版 390×844 品牌加载 | 220px 方框位于 x=85–305，`WILD FORCE`、副标、四个校准点和三位计数无遮挡；iframe 与外层页面的 `scrollWidth === clientWidth === 390`。 |
| B 版 390×844 | 页面宽度与视口均为 390px；自动使用静态狼图降级；主按钮和辅助操作完整可见。 |
| 空提交 | 错误聚焦到身份字段，并显示“请输入邮箱或手机号”。 |
| 非白名单注册 | 显示“该账号尚未获得内测资格，请联系管理员”。 |
| 白名单手机号 + 验证码 | `13800138000` 与 `246810` 进入本地成功状态。 |
| 邮箱 + 密码 | `demo@wildforce.local` 与至少 6 个字符的演示密码进入本地成功状态。 |
| 源码 CTA | A 版 `OPEN THE TRAIL` 指针点击和 `ENTER HERE` 键盘 Enter 均阻止原 `/contact` 导航，并在当前地址显示登录门；hash 变为 `#login`，原 iframe 进入 inert。 |
| 跳过登录 | A 版退出登录门并恢复可操作原页面；B 版进入明确的游客状态。 |
| 联系管理员 | 对话框可打开；Escape 可关闭并把焦点返回入口。 |
| A 版默认路径 | 初始状态为邮箱 + 验证码，主按钮为“进入阿野”；手机号 + 密码切换后标签和输入语义同步更新。 |
| A 版成功返回 | `demo@wildforce.local` + `246810` 成功后恢复原落地页，清除 hash，恢复 iframe 交互并显示“重新查看登录页 A”。 |
| 键盘主流程 | 身份字段 Tab 后焦点进入验证码字段，输入 `246810` 后 Enter 可提交；Escape 关闭管理员弹层并把焦点返回入口。 |
| 低动效 | 品牌加载的字距、校准点和能量轨迹动画分别为 `none`、`none`、`display:none`，原完成时机保持且状态为 `branded`；登录门显示 `REDUCED MOTION`，canvas 为 `display:none`，静态狼图 opacity 为 1，认证功能不受影响。 |
| 强制静态 `?static=1` | A/B 两版均显示静态降级，表单正常工作；A 版 `?static=0#login` 保持 WebGL，只有值严格为 `1` 才进入永久静态。 |
| 渲染器异常边界 | `createWolfStage(null)` 不抛错；临时注入无效纹理地址后舞台进入 `static`，随后可安全 `destroy()`。 |

## 4. 本地视觉证据

以下文件保存在本机，但因参考源码和狼图的生产授权尚未确认，不提交到 Git：

- `artifacts/screenshots/login-a-desktop.png`
- `artifacts/screenshots/login-a-landing-first.png`
- `artifacts/screenshots/login-a-gate-after-cta.png`
- `artifacts/screenshots/login-a-landing-first-mobile.png`
- `artifacts/screenshots/login-a-gate-after-cta-mobile.png`
- `artifacts/screenshots/login-a-mobile-final.png`
- `artifacts/screenshots/login-a-revealed.png`
- `artifacts/screenshots/login-a-wolf-landing-desktop-ready.png`
- `artifacts/screenshots/login-a-wolf-portal-desktop-approved.png`
- `artifacts/screenshots/login-a-wolf-portal-mobile-final.png`
- `artifacts/screenshots/login-a-wolf-portal-mobile-full-final.png`
- `artifacts/screenshots/login-a-wolf-portal-reduced-motion.png`
- `artifacts/screenshots/login-a-loader-wild-force-desktop.png`
- `artifacts/screenshots/login-a-loader-wild-force-mobile.png`
- `artifacts/screenshots/login-a-landing-last-frame.png`
- `artifacts/screenshots/login-a-bridge-first-frame.png`
- `artifacts/screenshots/login-a-seamless-wolf-transition.png`（固定 25% 裁切的合成与恒亮探针）
- `artifacts/screenshots/login-a-seamless-wolf-locked.png`
- `artifacts/screenshots/login-a-seamless-wolf-mobile.png`
- `artifacts/screenshots/login-a-seamless-wolf-reduced.png`
- `artifacts/screenshots/login-b-desktop-final.png`
- `artifacts/screenshots/login-b-mobile-full.png`
- `artifacts/screenshots/login-b-success-final.png`

## 5. 已知限制与后续门槛

- A 版原页面和 B 版狼图是未知生产授权的本地参考，已通过 `.gitignore` 排除；公开发布前必须替换或取得授权。
- A 版移动端刻意复用桌面狼图；已排除内容不一致的旧移动素材，正式生产仍需准备自有移动裁切和深度图。
- A 版原页面仍依赖其自身的外部字体，断网时会使用字体回退；A 版登录门本身不依赖外部资源。
- `agent-browser` 对原页面顶部 `ENTER HERE` 的坐标点击给出“固定 header 覆盖”提示；该入口通过键盘 Enter 和同源事件接管验证成功，生产化前仍需在真实触屏与鼠标设备上做一次手工指针复核。
- `web-design-guidelines` 要求的最新版远程规则在本次环境中两次连接重置且本机无缓存；本轮仍完成了真实浏览器、键盘、焦点、对比度、控件尺寸、低动效、语义标签和溢出复审。
- 当前服务器地址只用于本机查看，关闭本地服务后不可访问。
- 参考页暂停依赖同源 iframe 的可配置 Document 生命周期 getter；若浏览器策略或未来跨域部署使控制器不可安装，入口会快速切到静态登录狼头，不执行双 WebGL 过渡。
- 用户选择视觉版本后，才进入正式 TypeScript/Next.js 设计系统和认证架构；不得把本原型认证逻辑带入生产。
