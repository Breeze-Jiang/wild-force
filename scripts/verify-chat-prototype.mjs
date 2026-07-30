import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const files = {
  html: path.join(root, 'prototypes', 'chat-a', 'index.html'),
  css: path.join(root, 'prototypes', 'chat-a', 'styles.css'),
  js: path.join(root, 'prototypes', 'chat-a', 'app.js'),
};

for (const file of Object.values(files)) await access(file);

const [html, css, js] = await Promise.all([
  readFile(files.html, 'utf8'),
  readFile(files.css, 'utf8'),
  readFile(files.js, 'utf8'),
]);
const source = [html, css, js].join('\n');

for (const hook of [
  'data-chat-shell',
  'data-sidebar',
  'data-view="welcome"',
  'data-view="answer"',
  'data-chat-form',
  'data-chat-input',
  'data-source-toggle',
  'data-live-region',
]) {
  assert.ok(source.includes(hook), `聊天原型缺少结构契约：${hook}`);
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

for (const contract of [
  "new Set(['welcome', 'answer'])",
  'function setView',
  "history.replaceState(null, '', '#welcome')",
  "window.addEventListener('hashchange'",
  'requestSubmit()',
  "event.key === 'Enter'",
  '!event.shiftKey',
  '!event.isComposing',
  'sourceToggle.setAttribute',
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
