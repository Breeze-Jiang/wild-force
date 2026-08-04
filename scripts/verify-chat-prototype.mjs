import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const files = {
  html: path.join(root, 'prototypes', 'chat-a', 'index.html'),
  css: path.join(root, 'prototypes', 'chat-a', 'styles.css'),
  js: path.join(root, 'prototypes', 'chat-a', 'app.js'),
};
const screenshotFiles = [
  'chat-a-welcome-1440.png',
  'chat-a-answer-1440.png',
  'chat-a-answer-collapsed-1440.png',
  'chat-a-generating-1440.png',
  'chat-a-failure-1440.png',
  'chat-a-conflict-1440.png',
  'chat-a-safety-1440.png',
  'chat-a-model-1440.png',
  'chat-a-answer-1024.png',
  'chat-a-answer-200pct-equivalent.png',
  'chat-a-welcome-mobile.png',
  'chat-a-drawer-mobile.png',
  'chat-a-conflict-mobile.png',
  'chat-a-safety-mobile.png',
  'chat-a-model-mobile.png',
  'chat-a-feedback-mobile.png',
].map((file) => path.join(root, 'artifacts', 'screenshots', file));

for (const file of Object.values(files)) await access(file);
for (const file of screenshotFiles) await access(file);

const [html, css, js] = await Promise.all([
  readFile(files.html, 'utf8'),
  readFile(files.css, 'utf8'),
  readFile(files.js, 'utf8'),
]);
const source = [html, css, js].join('\n');

for (const hook of [
  'data-chat-shell',
  'data-sidebar',
  'data-sidebar-open',
  'data-view="welcome"',
  'data-view="answer"',
  'data-chat-form',
  'data-chat-input',
  'data-source-toggle',
  'data-live-region',
]) {
  assert.ok(source.includes(hook), `聊天原型缺少结构契约：${hook}`);
}

for (const state of ['generating', 'failure', 'conflict', 'safety', 'model']) {
  assert.ok(html.includes(`data-view="${state}"`), `完整聊天原型缺少页面状态：${state}`);
  assert.ok(js.includes(`'${state}'`), `完整聊天路由缺少状态：${state}`);
}

for (const hook of ['data-state-target', 'data-state-summary']) {
  assert.ok(source.includes(hook), `完整聊天原型缺少状态导航契约：${hook}`);
}

for (const hook of ['data-generation-status', 'data-stop-generation', 'data-retry-generation']) {
  assert.ok(source.includes(hook), `生成与恢复状态缺少契约：${hook}`);
}
assert.ok(js.includes('function setGenerationStatus'), '缺少生成状态控制器');

for (const copy of [
  '两种说法为什么冲突',
  '需要及时停止训练并寻求专业评估',
  '模型补充',
  '无法可靠判断',
]) {
  assert.ok(html.includes(copy), `完整证据状态缺少批准文案：${copy}`);
}

for (const className of ['claim-comparison', 'safety-guidance', 'evidence-gap']) {
  assert.ok(css.includes(`.${className}`), `完整证据状态缺少组件：${className}`);
}

for (const hook of [
  'data-feedback-dialog',
  'data-session-menu',
  'data-session-delete-dialog',
  'data-account-menu',
]) {
  assert.ok(source.includes(hook), `完整网页缺少对话或菜单契约：${hook}`);
}
assert.ok(js.includes('function updateIdentityMode'), '缺少游客与登录状态控制器');
for (const [pattern, message] of [
  [/function readIdentityMode\(search = location\.search\)/, '聊天页缺少跨页身份解析边界'],
  [/new URLSearchParams\(search\)\.get\('identity'\)/, '聊天页没有读取显式 identity 参数'],
  [/return mode === 'account' \? 'account' : 'guest'/, '非法身份没有安全降级为游客'],
  [/function navigateToLoginGate\(\)/, '聊天页缺少返回登录门的导航函数'],
  [/url\.hash = 'login'/, '返回登录页时没有定位登录门'],
  [/updateIdentityMode\(readIdentityMode\(\)\)/, '聊天页启动时没有应用 URL 身份'],
]) {
  assert.match(js, pattern, message);
}
assert.match(
  js,
  /logoutDemo\?\.addEventListener\('click',[\s\S]*setView\('welcome'\)[\s\S]*updateIdentityMode\('guest'\)[\s\S]*navigateToLoginGate\(\)/,
  '退出登录必须先隐藏受保护回答、切换游客，再返回登录门',
);

for (const className of ['history__entry', 'session-menu', 'account-menu', 'modal-dialog']) {
  assert.ok(css.includes(`.${className}`), `完整网页缺少交互组件样式：${className}`);
}

for (const contract of [
  'aria-controls="session-menu-answer"',
  'aria-controls="account-menu"',
  'function moveMenuFocus',
  'restoreFocus = false',
]) {
  assert.ok(source.includes(contract), `菜单缺少键盘或焦点契约：${contract}`);
}

for (const hook of [
  'data-mobile-sidebar-toggle',
  'data-sidebar-backdrop',
  'data-mobile-sidebar-open',
]) {
  assert.ok(source.includes(hook), `移动端会话抽屉缺少契约：${hook}`);
}

for (const contract of [
  'function updateMobileSidebar',
  'function trapMobileSidebarFocus',
  'position: fixed',
]) {
  assert.ok(source.includes(contract), `移动端会话抽屉缺少行为或布局契约：${contract}`);
}

for (const contract of [
  'href="#main-content"',
  'touch-action: manipulation',
  'overscroll-behavior: contain',
  'autocomplete="off"',
]) {
  assert.ok(source.includes(contract), `网页可访问性或触屏契约缺失：${contract}`);
}

for (const copy of [
  'WILD FORCE',
  '今天想弄明白什么？',
  '新手一周练几次力量训练合适？',
  '知识库依据',
  '本地界面原型',
  '演示来源',
]) {
  assert.ok(html.includes(copy), `聊天原型缺少批准文案：${copy}`);
}

assert.doesNotMatch(source, /https?:\/\//i, '聊天原型不得包含远程地址');
assert.doesNotMatch(
  js,
  /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b/,
  '聊天原型不得发送请求或持久化聊天数据',
);

for (const token of ['#f1f0eb', '#121210', '#75604d', '#85847d', '#d9542b']) {
  assert.ok(css.toLowerCase().includes(token), `聊天原型缺少批准色值：${token}`);
}

for (const contract of [
  '--sidebar-expanded: 272px',
  '--sidebar-collapsed: 72px',
  '--reading-width: 840px',
  '--composer-width: 960px',
  'data-sidebar-state="collapsed"',
  'prefers-reduced-motion',
  ':focus-visible',
]) {
  assert.ok(css.includes(contract), `聊天原型缺少视觉契约：${contract}`);
}

assert.doesNotMatch(css, /box-shadow:\s*0\s+\d+px\s+\d+px/i, '聊天正文不得使用厚重卡片阴影');

assert.match(
  css,
  /\.chat-shell\[data-sidebar-state="collapsed"\]\s+\.brand__copy,[^{]*\{[^}]*display:\s*none;/s,
  '侧边栏收起后隐藏内容仍占据网格宽度，会把展开按钮挤出 72px 可视区域',
);

assert.match(
  css,
  /\.chat-shell\[data-sidebar-state="collapsed"\]\s+\.sidebar-reopen\s*\{[^}]*display:\s*inline-flex;/s,
  '侧边栏收起后，正文顶部必须提供不受侧栏裁切影响的展开入口',
);

assert.match(
  css,
  /@media\s*\(max-height:\s*620px\)[^{]*\{[\s\S]*?\.chat-shell\s*\{[^}]*min-height:\s*0;/,
  '短视口未解除聊天壳最小高度，200% 缩放时输入区会被裁出屏幕',
);

assert.ok(
  css.includes('.history__item[aria-current]::before'),
  '历史会话的熔岩橙短线必须只标记当前会话',
);

for (const contract of [
  'const allowedStates = new Set([',
  'function setView',
  "history.replaceState(null, '', '#welcome')",
  "window.addEventListener('hashchange'",
  'requestSubmit()',
  "event.key === 'Enter'",
  '!event.shiftKey',
  '!event.isComposing',
  'sourceToggle.setAttribute',
  "sidebarOpen?.addEventListener('click'",
  'sidebarToggle.focus()',
  "sidebarState === 'expanded' ? 'collapsed' : 'expanded'",
  'liveRegion.textContent',
  '当前原型只演示',
]) {
  assert.ok(js.includes(contract), `聊天原型缺少交互契约：${contract}`);
}

assert.match(js, /view\.inert\s*=\s*!active/, '隐藏视图没有退出键盘顺序');

console.log('✓ 聊天原型结构、批准文案和本地数据边界齐全');
console.log('✓ 聊天原型 Design Token、桌面布局与低动效契约齐全');
console.log('✓ 聊天原型路由、键盘、侧边栏、来源和本地反馈契约齐全');
console.log('✓ 聊天原型 16 张桌面与移动验收截图齐全');
