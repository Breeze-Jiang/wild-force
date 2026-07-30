# 野性力量登录页双版本验收记录

## 1. 验收结论

- 日期：2026-07-30
- 结果：通过本轮设计原型验收，可交给产品负责人进行 A/B 视觉选择。
- 范围：静态结构、模拟认证状态、桌面与移动布局、键盘主流程、WebGL/静态降级、低动效和原始参考文件完整性。
- 不代表：真实账号、短信、邮件、白名单服务、云端历史或生产素材授权已经完成。

## 2. 自动检查

执行：

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/shared/auth-demo.js
node --check prototypes/login-a/app.js
node --check prototypes/login-b/app.js
node --check prototypes/login-b/wolf-stage.js
```

观察结果：

- 原始参考页面 SHA-256 保持为 `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`。
- 四个本地狼图与深度图存在且格式正确。
- A/B 两版所需文案、模式、低动效规则和无障碍错误播报存在。
- B 版无参考站品牌文字、远程脚本、远程字体或远程图片。
- 模拟认证未使用请求或浏览器持久化接口。
- 所有 JavaScript 文件通过 Node 语法检查。

## 3. 真实浏览器验收

环境：Chromium（agent-browser 0.31.1），本地静态服务器，Node.js 24.15.0。

| 场景 | 观察结果 |
| --- | --- |
| A 版 1440×1000 首屏 | 完整源码落地页先显示；左上品牌为 `WILD FORCE`；登录门和比较辅助按钮均隐藏；控制台无致命错误。 |
| B 版 1440×1000 首屏 | WebGL 深度舞台启用，狼头扫描、表单和大标题无遮挡；所有本地资源返回 200。 |
| A 版 390×844 | 源码落地页先显示且 `OPEN THE TRAIL` 可操作；外层页面宽度与视口均为 390px；进入登录后无横向溢出。 |
| B 版 390×844 | 页面宽度与视口均为 390px；自动使用静态狼图降级；主按钮和辅助操作完整可见。 |
| 空提交 | 错误聚焦到身份字段，并显示“请输入邮箱或手机号”。 |
| 非白名单注册 | 显示“该账号尚未获得内测资格，请联系管理员”。 |
| 白名单手机号 + 验证码 | `13800138000` 与 `246810` 进入本地成功状态。 |
| 邮箱 + 密码 | `demo@wildforce.local` 与六位演示密码进入本地成功状态。 |
| 源码 CTA | A 版 `OPEN THE TRAIL` 和 `ENTER HERE` 均阻止原 `/contact` 导航，并在当前地址显示登录门。 |
| 跳过登录 | A 版退出登录门并恢复可操作原页面；B 版进入明确的游客状态。 |
| 联系管理员 | 对话框可打开；Escape 可关闭并把焦点返回入口。 |
| 键盘主流程 | 可从身份字段 Tab 到密码字段并用 Enter 提交；成功后焦点进入新状态。 |
| 低动效 | B 版使用静态渲染；A 版登录完成后跳过长退出过渡；认证功能不受影响。 |
| 强制静态 `?static=1` | B 版显示 `STATIC SIGNAL`，表单正常工作。 |

## 4. 本地视觉证据

以下文件保存在本机，但因参考源码和狼图的生产授权尚未确认，不提交到 Git：

- `artifacts/screenshots/login-a-desktop.png`
- `artifacts/screenshots/login-a-landing-first.png`
- `artifacts/screenshots/login-a-gate-after-cta.png`
- `artifacts/screenshots/login-a-landing-first-mobile.png`
- `artifacts/screenshots/login-a-gate-after-cta-mobile.png`
- `artifacts/screenshots/login-a-mobile-final.png`
- `artifacts/screenshots/login-a-revealed.png`
- `artifacts/screenshots/login-b-desktop-final.png`
- `artifacts/screenshots/login-b-mobile-full.png`
- `artifacts/screenshots/login-b-success-final.png`

## 5. 已知限制与后续门槛

- A 版原页面和 B 版狼图是未知生产授权的本地参考，已通过 `.gitignore` 排除；公开发布前必须替换或取得授权。
- A 版原页面仍依赖其自身的外部字体，断网时会使用字体回退；A 版登录门本身不依赖外部资源。
- 当前服务器地址只用于本机查看，关闭本地服务后不可访问。
- 用户选择视觉版本后，才进入正式 TypeScript/Next.js 设计系统和认证架构；不得把本原型认证逻辑带入生产。
