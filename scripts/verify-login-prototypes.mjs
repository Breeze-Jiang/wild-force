import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const fromRoot = (...segments) => path.join(root, ...segments);

const files = {
  original: fromRoot('prototypes', 'login-a', 'original.html'),
  favicon: fromRoot('prototypes', 'shared', 'favicon.svg'),
  sharedAuth: fromRoot('prototypes', 'shared', 'auth-demo.js'),
  loginAHtml: fromRoot('prototypes', 'login-a', 'index.html'),
  loginACss: fromRoot('prototypes', 'login-a', 'styles.css'),
  loginAJs: fromRoot('prototypes', 'login-a', 'app.js'),
  loginBHtml: fromRoot('prototypes', 'login-b', 'index.html'),
  loginBCss: fromRoot('prototypes', 'login-b', 'styles.css'),
  loginBJs: fromRoot('prototypes', 'login-b', 'app.js'),
  wolfStage: fromRoot('prototypes', 'login-b', 'wolf-stage.js'),
};

const assets = [
  fromRoot('prototypes', 'login-b', 'assets', 'wolf-desktop.png'),
  fromRoot('prototypes', 'login-b', 'assets', 'wolf-depth-desktop.png'),
  fromRoot('prototypes', 'login-b', 'assets', 'wolf-mobile.jpg'),
  fromRoot('prototypes', 'login-b', 'assets', 'wolf-depth-mobile.jpg'),
];

const expectedOriginalHash =
  '48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175';

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

for (const file of [...Object.values(files), ...assets]) {
  await access(file);
}

const originalBuffer = await readFile(files.original);
assert.equal(
  sha256(originalBuffer),
  expectedOriginalHash,
  'A 版原始页面发生了变化',
);
const originalSource = originalBuffer.toString('utf8');
for (const selectorId of ['header-logo', 'header-talk', 's1-cta']) {
  assert.ok(originalSource.includes(selectorId), `A 版原页面缺少稳定入口：${selectorId}`);
}

for (const asset of assets) {
  const details = await stat(asset);
  assert.ok(details.size > 10_000, `${path.basename(asset)} 不是有效的原型资产`);
}

const [sharedAuth, loginAHtml, loginACss, loginAJs, loginBHtml, loginBCss, loginBJs, wolfStage] =
  await Promise.all([
    readFile(files.sharedAuth, 'utf8'),
    readFile(files.loginAHtml, 'utf8'),
    readFile(files.loginACss, 'utf8'),
    readFile(files.loginAJs, 'utf8'),
    readFile(files.loginBHtml, 'utf8'),
    readFile(files.loginBCss, 'utf8'),
    readFile(files.loginBJs, 'utf8'),
    readFile(files.wolfStage, 'utf8'),
  ]);

const sourceA = [loginAHtml, loginACss, loginAJs, sharedAuth].join('\n');
const sourceB = [loginBHtml, loginBCss, loginBJs, wolfStage, sharedAuth].join('\n');

for (const [name, source] of [
  ['A', sourceA],
  ['B', sourceB],
]) {
  for (const requiredCopy of [
    '内测交互演示',
    '登录',
    '注册',
    '邮箱',
    '手机号',
    '密码',
    '验证码',
    '246810',
  ]) {
    assert.ok(source.includes(requiredCopy), `${name} 版缺少可见文案：${requiredCopy}`);
  }
  assert.match(source, /prefers-reduced-motion/, `${name} 版缺少低动效规则`);
}

assert.doesNotMatch(
  sourceB,
  /Trionn|Lost within|From spark to starlight|REVEAL AWAKEN DARE/i,
  'B 版包含参考站品牌或原标语',
);
assert.doesNotMatch(sourceB, /https?:\/\//i, 'B 版包含远程资源或网络地址');
assert.doesNotMatch(
  sharedAuth,
  /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b/,
  '模拟认证不应发送请求或持久化凭证',
);
assert.match(sharedAuth, /options\.initialAuthKind/, '共享认证不支持 A 版验证码默认路径');
assert.match(sharedAuth, /options\.entryLabel/, '共享认证不支持 A 版稳定主按钮文案');
assert.match(loginAHtml, /original\.html/, 'A 版没有接入完整原页面');
const referenceStageTag = loginAHtml.match(/<iframe[\s\S]*?>/)?.[0] ?? '';
const accessGateTag = loginAHtml.match(/<main[\s\S]*?id="access-gate"[\s\S]*?>/)?.[0] ?? '';
assert.match(referenceStageTag, /tabindex="0"/, 'A 版首屏没有把原页面放入键盘顺序');
assert.doesNotMatch(referenceStageTag, /aria-hidden/, 'A 版首屏错误隐藏了原页面');
assert.match(accessGateTag, /\bhidden\b/, 'A 版登录门没有在首屏隐藏');
for (const expectedHook of ['#header-logo', '#header-talk', '#s1-cta > a', 'WILD FORCE']) {
  assert.ok(loginAJs.includes(expectedHook), `A 版缺少源码入口接管：${expectedHook}`);
}
assert.match(loginAJs, /preventDefault\(\)/, 'A 版没有阻止源码 CTA 导航离开登录流程');
assert.match(loginAJs, /MutationObserver/, 'A 版没有等待原页面异步挂载品牌节点');
assert.match(loginAJs, /referenceStage\.inert = true/, 'A 版登录时没有彻底禁用原页面焦点');
assert.match(loginAJs, /referenceStage\.inert = false/, 'A 版返回落地页时没有恢复原页面交互');
assert.match(loginAJs, /referenceStage\.focus/, 'A 版解锁后没有把键盘焦点交给原页面');
assert.match(loginAHtml, /data-wolf-stage/, 'A 版缺少动态狼头舞台');
assert.match(loginAHtml, /wolf-desktop\.png/, 'A 版缺少静态狼头降级');
assert.doesNotMatch(loginAHtml, /wolf-mobile\.jpg/, 'A 版移动端不能使用错误的动物素材');
assert.match(
  loginAHtml,
  /AWAKEN[\s\S]*THE FORCE[\s\S]*WITHIN/,
  'A 版宣言未采用批准文案',
);
assert.match(loginAJs, /createWolfStage/, 'A 版未复用狼头渲染边界');
assert.match(loginAJs, /initialAuthKind:\s*'code'/, 'A 版没有默认邮箱验证码');
assert.match(loginAJs, /entryLabel:\s*'进入阿野'/, 'A 版主按钮文案未统一');
assert.match(loginAJs, /wolfStage\.destroy/, 'A 版没有释放狼头渲染资源');
for (const token of ['#f1f0eb', '#121210', '#24231f', '#75604d', '#85847d', '#d9542b']) {
  assert.ok(loginACss.toLowerCase().includes(token), `A 版缺少批准色值：${token}`);
}
assert.match(
  loginACss,
  /grid-template-columns:\s*minmax\(0,\s*24fr\)\s+minmax\(0,\s*48fr\)\s+minmax\(340px,\s*28fr\)/,
  'A 版桌面比例不是 24/48/28',
);
assert.match(
  loginACss,
  /\[data-renderer="webgl"\][\s\S]*\.wolf-canvas/,
  'A 版缺少 WebGL 渐进增强样式',
);
assert.match(wolfStage, /getContext\(['"]webgl/, 'B 版没有 WebGL 渲染边界');
assert.match(loginBHtml, /wolf-desktop\.png/, 'B 版缺少静态狼图降级');
assert.match(loginBHtml, /aria-hidden="true" inert/, 'B 版隐藏成功状态未退出键盘顺序');
assert.match(sourceA, /data-error-for="identity" role="alert"/, 'A 版字段错误不会即时播报');
assert.match(sourceB, /data-error-for="identity" role="alert"/, 'B 版字段错误不会即时播报');

console.log('✓ 原始源码哈希未改变');
console.log('✓ A 版以原落地页开场并接管源码入口与品牌');
console.log('✓ 四个狼图与深度图资产存在');
console.log('✓ A/B 两版结构、演示文案与低动效规则齐全');
console.log('✓ B 版无参考品牌文案和远程资源');
console.log('✓ 模拟认证不发送请求、不持久化凭证，隐藏状态不进入键盘顺序');
