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
  loginALouver: fromRoot('prototypes', 'login-a', 'louver-motion.js'),
  loginAReferenceRuntime: fromRoot('prototypes', 'login-a', 'reference-runtime.js'),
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

const expectedAssetMetadata = new Map([
  ['wolf-desktop.png', { format: 'png', width: 2048, height: 1200 }],
  ['wolf-depth-desktop.png', { format: 'png', width: 2048, height: 1200 }],
  ['wolf-mobile.jpg', { format: 'jpeg', width: 660, height: 1434 }],
  ['wolf-depth-mobile.jpg', { format: 'jpeg', width: 660, height: 1434 }],
]);

const expectedOriginalHash =
  '48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175';

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function readImageMetadata(buffer, filename) {
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.subarray(0, pngSignature.length).equals(pngSignature)) {
    assert.ok(buffer.length >= 24, `${filename} 的 PNG 头不完整`);
    return {
      format: 'png',
      width: buffer.readUInt32BE(16),
      height: buffer.readUInt32BE(20),
    };
  }

  assert.ok(
    buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8,
    `${filename} 不是 PNG 或 JPEG 文件`,
  );
  const startOfFrameMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ]);
  let offset = 2;
  while (offset + 8 < buffer.length) {
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    if (offset >= buffer.length) break;
    const marker = buffer[offset];
    offset += 1;
    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    assert.ok(offset + 2 <= buffer.length, `${filename} 的 JPEG 段头不完整`);
    const segmentLength = buffer.readUInt16BE(offset);
    assert.ok(segmentLength >= 2, `${filename} 包含无效 JPEG 段`);
    assert.ok(offset + segmentLength <= buffer.length, `${filename} 的 JPEG 段超出文件边界`);
    if (startOfFrameMarkers.has(marker)) {
      assert.ok(segmentLength >= 7, `${filename} 的 JPEG 尺寸段不完整`);
      return {
        format: 'jpeg',
        height: buffer.readUInt16BE(offset + 3),
        width: buffer.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  assert.fail(`${filename} 缺少 JPEG 尺寸信息`);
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
  const filename = path.basename(asset);
  const expected = expectedAssetMetadata.get(filename);
  const actual = readImageMetadata(await readFile(asset), filename);
  assert.deepEqual(actual, expected, `${filename} 的格式或尺寸不符合原型基线`);
}

const [
  sharedAuth,
  loginAHtml,
  loginACss,
  loginAJs,
  loginALouver,
  loginAReferenceRuntime,
  loginBHtml,
  loginBCss,
  loginBJs,
  wolfStage,
] =
  await Promise.all([
    readFile(files.sharedAuth, 'utf8'),
    readFile(files.loginAHtml, 'utf8'),
    readFile(files.loginACss, 'utf8'),
    readFile(files.loginAJs, 'utf8'),
    readFile(files.loginALouver, 'utf8'),
    readFile(files.loginAReferenceRuntime, 'utf8'),
    readFile(files.loginBHtml, 'utf8'),
    readFile(files.loginBCss, 'utf8'),
    readFile(files.loginBJs, 'utf8'),
    readFile(files.wolfStage, 'utf8'),
  ]);

const sourceA = [
  loginAHtml,
  loginACss,
  loginAJs,
  loginALouver,
  loginAReferenceRuntime,
  sharedAuth,
].join('\n');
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
for (const expectedLoaderContract of [
  'applyReferenceLoaderBrand',
  'data-wild-force-loader-style',
  'data-wild-force-loader-root',
  '.pl-slot-strip',
  'AWAKEN',
  'THE FORCE',
]) {
  assert.ok(
    loginAJs.includes(expectedLoaderContract),
    `A 版缺少品牌加载契约：${expectedLoaderContract}`,
  );
}
assert.match(
  loginAJs,
  /prefers-reduced-motion:\s*reduce/,
  'A 版品牌加载增强缺少低动效降级',
);
assert.doesNotMatch(
  loginAJs,
  /dataset\.trionnReady\s*===\s*'true'\)\s*return true/,
  'A 版不能把原加载完成误判为品牌加载成功',
);
assert.match(loginAJs, /characterData:\s*true/, 'A 版品牌观察器没有覆盖文本异步更新');
assert.doesNotMatch(loginAJs, /attributes:\s*true/, 'A 版品牌观察器不能监听原动画的逐帧属性更新');
assert.match(loginAJs, /querySelectorAll\('span'\)/, 'A 版加载品牌选择器过度依赖源码工具类');
assert.doesNotMatch(
  loginAJs,
  /closest\('\.fixed\.inset-0\.overflow-hidden'\)/,
  'A 版加载根节点仍过度依赖源码工具类',
);
assert.match(
  loginAJs,
  /const overlay = \[\.\.\.doc\.querySelectorAll\('\.pl-overlay'\)\]\.find/,
  'A 版没有使用原加载组件的稳定 overlay 锚点定位根节点',
);
assert.match(loginAJs, /setReferenceAttribute/, 'A 版品牌属性写入不是幂等操作');
assert.match(loginAJs, /background:\s*linear-gradient/, 'A 版能量轨迹缺少非圆锥渐变降级');
assert.match(loginAJs, /dataset\.referenceLoader/, 'A 版没有暴露加载品牌接管结果');
assert.match(loginAJs, /preventDefault\(\)/, 'A 版没有阻止源码 CTA 导航离开登录流程');
assert.match(loginAJs, /MutationObserver/, 'A 版没有等待原页面异步挂载品牌节点');
assert.match(loginAJs, /referenceStage\.inert = true/, 'A 版登录时没有彻底禁用原页面焦点');
assert.match(loginAJs, /referenceStage\.inert = false/, 'A 版返回落地页时没有恢复原页面交互');
assert.match(loginAJs, /referenceStage\.focus/, 'A 版解锁后没有把键盘焦点交给原页面');
assert.match(
  loginAReferenceRuntime,
  /export function createReferenceRuntimeController\(/,
  'A 版缺少独立参考页运行时控制器',
);
for (const [pattern, message] of [
  [/function install\(/, '参考页运行时控制器缺少 install 接口'],
  [/function suspend\(/, '参考页运行时控制器缺少 suspend 接口'],
  [/function resume\(/, '参考页运行时控制器缺少 resume 接口'],
  [/function destroy\(/, '参考页运行时控制器缺少 destroy 接口'],
  [/get state\(\)/, '参考页运行时控制器缺少可观察 state'],
  [/Object\.getOwnPropertyDescriptor/, '参考页运行时控制器没有保存原生生命周期 getter'],
  [/Object\.defineProperty/, '参考页运行时控制器没有在文档实例上覆写生命周期'],
  [/visibilitychange/, '参考页运行时控制器没有派发生命周期事件'],
  [/wildForceLifecycle/, '参考页运行时控制器没有暴露生命周期状态'],
]) {
  assert.match(loginAReferenceRuntime, pattern, message);
}
assert.match(loginAJs, /createReferenceRuntimeController/, 'A 版没有创建参考页运行时控制器');
assert.match(loginAJs, /get\('static'\) === '1'/, 'A 版把非 static=1 查询错误视为永久静态');
assert.match(loginAJs, /referenceRuntime\.install\(\)/, 'A 版没有在 iframe load 后安装控制器');
assert.match(loginAJs, /referenceRuntime\.suspend\(\)/, 'A 版进入登录门前没有冻结参考页');
assert.match(loginAJs, /referenceRuntime\.resume\(\)/, 'A 版返回落地页时没有恢复参考页');
assert.match(loginAJs, /referenceRuntime\.destroy\(\)/, 'A 版 pagehide 没有恢复参考页原生生命周期');
assert.match(loginAJs, /const runtimeSuspended = referenceRuntime\.suspend\(\)/, 'A 版没有暴露冻结结果');
assert.match(loginAJs, /runtimeSuspended\s*&&[\s\S]*document\.body\.dataset\.referenceReady/, 'A 版桥接没有以冻结成功为前置条件');
assert.match(loginAJs, /wolfStage\.setActive\(runtimeSuspended\)/, 'A 版冻结失败时仍会启动第二套 WebGL');
assert.match(loginAJs, /prepareWolfStage\(runtimeReady\)/, 'A 版没有在参考页控制器安装后预热登录狼头');
assert.match(loginAJs, /prepareWolfStage\(runtimeSuspended\)/, 'A 版直接打开登录 hash 时错误永久静态降级');
assert.match(
  loginAJs,
  /if \(!runtimeReady\)\s*\{[^}]*wolfStage\.degradeToStatic\(\)/s,
  'A 版 iframe load 安装失败时没有释放预热 WebGL',
);
assert.match(loginAJs, /function rebuildWolfStage\(runtimeReady\)/, 'A 版运行时恢复后无法重建登录狼头');
assert.match(loginAJs, /!wolfStageRuntimeCapable && !staticMode/, 'A 版没有区分暂时运行时失败与永久静态模式');
assert.match(
  loginAJs,
  /if \(!runtimeSuspended\)\s*\{[^}]*wolfStage\.degradeToStatic\(\)/s,
  'A 版冻结失败时没有释放登录 WebGL',
);
const gatePrewarmIndex = loginAJs.indexOf('gate.hidden = false');
const wolfStageCreateIndex = loginAJs.indexOf('createWolfStage(wolfCanvas');
assert.ok(gatePrewarmIndex >= 0, 'A 版没有在脚本启动时解除登录门 display:none');
assert.ok(
  gatePrewarmIndex < wolfStageCreateIndex,
  'A 版必须在创建登录狼头渲染器前建立真实布局',
);
assert.doesNotMatch(loginAJs, /gate\.hidden = true/, 'A 版返回落地页后不应销毁登录门预热布局');
assert.match(
  loginACss,
  /\.access-gate\[data-state="closed"\]\s*\{[^}]*visibility:\s*hidden[^}]*opacity:\s*0[^}]*pointer-events:\s*none/s,
  'A 版关闭态没有以不可见但可布局方式预热登录场景',
);
assert.match(loginAHtml, /data-wolf-stage/, 'A 版缺少动态狼头舞台');
assert.match(loginAHtml, /wolf-desktop\.png/, 'A 版缺少静态狼头降级');
assert.doesNotMatch(loginAHtml, /wolf-mobile\.jpg/, 'A 版移动端不能使用错误的动物素材');
assert.match(
  loginAHtml,
  /AWAKEN[\s\S]*THE FORCE[\s\S]*WITHIN/,
  'A 版宣言未采用批准文案',
);
assert.match(loginAJs, /createWolfStage/, 'A 版未复用狼头渲染边界');
for (const [pattern, message] of [
  [/motionProfile:\s*'landing'/, 'A 版没有使用落地页运动配置'],
  [/startPaused:\s*true/, 'A 版没有在落地页阶段暂停登录狼头'],
  [/const PORTAL_TIMINGS/, 'A 版缺少连续镜头时序'],
  [/function setPortalPhase\(/, 'A 版缺少可观察的镜头阶段'],
  [/function clearPortalTimers\(/, 'A 版没有隔离连续镜头计时器'],
  [/wolfStage\.setActive\(runtimeSuspended\)/, 'A 版没有按参考页冻结结果控制登录狼头渲染'],
  [/wolfStage\?\.setActive\(false\)/, 'A 版返回落地页时没有暂停狼头渲染'],
  [/portalPhase/, 'A 版没有暴露连续镜头状态'],
]) {
  assert.match(loginAJs, pattern, message);
}
assert.doesNotMatch(
  loginAJs,
  /wolfStage\.pulse\(['"]entrance['"]\)/,
  'A 版登录入场仍会触发整个狼头强脉冲',
);
assert.match(loginAJs, /initialAuthKind:\s*'code'/, 'A 版没有默认邮箱验证码');
assert.match(loginAJs, /entryLabel:\s*'进入阿野'/, 'A 版主按钮文案未统一');
for (const [pattern, message] of [
  [/function navigateToChat\(mode\)/, 'A 版缺少统一聊天导航函数'],
  [/url\.searchParams\.set\('identity', normalizedMode\)/, 'A 版没有显式传递演示身份'],
  [/url\.hash = 'welcome'/, 'A 版没有固定进入聊天欢迎状态'],
  [/window\.location\.assign\(url\)/, 'A 版没有通过原生导航进入聊天页'],
  [/navigateToChat\(payload\.mode\)/, 'A 版认证完成后仍未进入统一聊天流程'],
]) {
  assert.match(loginAJs, pattern, message);
}
assert.match(loginAJs, /wolfStage\?\.destroy/, 'A 版没有释放狼头渲染资源');
assert.match(loginAJs, /createLouverMotion/, 'A 版没有建立独立百叶运动边界');
assert.match(loginAJs, /syncLouverMotionPreference/, 'A 版百叶没有响应动态低动效或移动布局');
assert.match(loginALouver, /neighborForce/, 'A 版百叶没有邻片传播');
assert.match(loginALouver, /velocity[^;]*0\.65/, 'A 版百叶没有批准的阻尼关系');
assert.match(loginALouver, /function setReducedMotion\(/, 'A 版百叶缺少运行时暂停接口');
assert.match(loginACss, /--portal-bridge-duration:\s*760ms/, 'A 版缺少桥接时长变量');
assert.match(loginACss, /--louver-x/, 'A 版百叶位移没有使用受控变量');
assert.doesNotMatch(loginACss, /wolf-assemble/, 'A 版狼头入场仍在改变材质或缩放');
assert.doesNotMatch(loginACss, /blur\(9px\)/, 'A 版仍保留突兀的 9px 入场模糊');
assert.doesNotMatch(loginACss, /0 0 22px[^;]*72%/, 'A 版仍保留过强橙色轴线峰值');
assert.match(
  loginACss,
  /\.wolf-stage\s*\{[^}]*isolation:\s*isolate/s,
  'A 版狼头舞台没有隔离混合模式，落地页画面会透入登录狼头',
);
assert.doesNotMatch(
  loginACss,
  /\[data-phase="bridge"\]\s+\.wolf-stage\s*\{[^}]*opacity:\s*0/s,
  'A 版桥接仍通过透明度制造暗狼中间帧',
);
assert.match(loginACss, /clip-path:\s*inset\(0 50% 0 50%\)/, 'A 版缺少恒亮几何揭幕');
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
assert.match(wolfStage, /canvas\?\.closest/, '狼头渲染器没有保护缺失的 canvas');
assert.match(wolfStage, /releaseWebGL/, '狼头渲染器没有统一释放 WebGL 资源');
for (const [pattern, message] of [
  [/motionProfile/, '狼头渲染器缺少可选运动配置'],
  [/pointerEase:\s*0\.07/, '落地页运动配置没有对齐指针响应'],
  [/breathRate:\s*0\.0012/, '落地页运动配置没有对齐呼吸节奏'],
  [/baseDisplacement:\s*0\.03/, '落地页运动配置没有对齐基础深度位移'],
  [/breathDisplacement:\s*0\.012/, '落地页运动配置没有对齐呼吸位移'],
  [/function setActive\(/, '狼头渲染器缺少暂停接口'],
  [/function syncMotionPreference\(/, '狼头渲染器没有响应动态低动效或移动布局'],
  [/const hardStatic = options\.forceStatic/, '狼头渲染器没有区分永久静态与可恢复媒体降级'],
  [/const ready = new Promise/, '狼头渲染器缺少纹理就绪信号'],
  [/function degradeToStatic\(/, '狼头渲染器缺少运行时失败的永久静态降级接口'],
]) {
  assert.match(wolfStage, pattern, message);
}
assert.match(loginBHtml, /wolf-desktop\.png/, 'B 版缺少静态狼图降级');
assert.match(loginBHtml, /aria-hidden="true" inert/, 'B 版隐藏成功状态未退出键盘顺序');
assert.match(sourceA, /data-error-for="identity" role="alert"/, 'A 版字段错误不会即时播报');
assert.match(sourceB, /data-error-for="identity" role="alert"/, 'B 版字段错误不会即时播报');

console.log('✓ 原始源码哈希未改变');
console.log('✓ A 版以原落地页开场并接管源码入口与品牌');
console.log('✓ 四个狼图与深度图资产格式和尺寸正确');
console.log('✓ A/B 两版结构、演示文案与低动效规则齐全');
console.log('✓ B 版无参考品牌文案和远程资源');
console.log('✓ 模拟认证不发送请求、不持久化凭证，隐藏状态不进入键盘顺序');
