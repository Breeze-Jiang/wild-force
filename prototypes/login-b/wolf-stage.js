const MOTION_PROFILES = {
  legacy: {
    pointerEase: 0.055,
    breathRate: 0.00055,
    baseDisplacement: 0.015,
    breathDisplacement: 0,
    verticalBreath: 0.0013,
    rgbShift: 0.0035,
  },
  landing: {
    pointerEase: 0.07,
    breathRate: 0.0012,
    baseDisplacement: 0.03,
    breathDisplacement: 0.012,
    verticalBreath: 0,
    rgbShift: 0.0018,
  },
};

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;

  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision mediump float;

  uniform sampler2D uImage;
  uniform sampler2D uDepth;
  uniform vec2 uResolution;
  uniform vec2 uImageSize;
  uniform vec2 uPointer;
  uniform float uTime;
  uniform float uPulse;
  uniform float uBreathRate;
  uniform float uBaseDisplacement;
  uniform float uBreathDisplacement;
  uniform float uVerticalBreath;
  uniform float uRgbShift;
  varying vec2 vUv;

  vec2 coverUv(vec2 uv) {
    float screenRatio = uResolution.x / max(uResolution.y, 1.0);
    float imageRatio = uImageSize.x / max(uImageSize.y, 1.0);
    vec2 scale = vec2(1.0);
    if (screenRatio > imageRatio) {
      scale.y = imageRatio / screenRatio;
    } else {
      scale.x = screenRatio / imageRatio;
    }
    return (uv - 0.5) * scale + 0.5;
  }

  void main() {
    vec2 uv = coverUv(vec2(vUv.x, 1.0 - vUv.y));
    float depth = texture2D(uDepth, uv).r - 0.5;
    float breathWave = sin(uTime * uBreathRate);
    float breathing = breathWave * 0.5 + 0.5;
    float pointerScale = uBaseDisplacement + uBreathDisplacement * breathing;
    float verticalBreath = breathWave * uVerticalBreath;
    vec2 parallax = depth * (uPointer * pointerScale + vec2(0.0, verticalBreath));
    vec2 warpedUv = clamp(uv + parallax, 0.002, 0.998);
    float rgbShift = uPulse * uRgbShift;

    float red = texture2D(uImage, clamp(warpedUv + vec2(rgbShift, 0.0), 0.002, 0.998)).r;
    float green = texture2D(uImage, warpedUv).g;
    float blue = texture2D(uImage, clamp(warpedUv - vec2(rgbShift, 0.0), 0.002, 0.998)).b;
    vec3 color = vec3(red, green, blue);
    color = mix(color, color * vec3(1.01, 0.99, 0.98), uPulse * 0.18);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function createWolfStage(canvas, options = {}) {
  const host = canvas?.closest?.('[data-wolf-stage]') ?? null;
  const rendererLabel = host?.querySelector('[data-renderer-label]') ?? null;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileLayout = window.matchMedia('(max-width: 899px)');
  const listeners = [];
  const timers = new Set();
  const profile = MOTION_PROFILES[options.motionProfile] ?? MOTION_PROFILES.legacy;
  let resizeObserver;
  let frame = 0;
  let destroyed = false;
  let requestedActive = options.startPaused !== true;
  let rendererReady = false;
  let mediaForcedStatic = false;
  let runtimeForcedStatic = false;
  let readyResolved = false;
  let pulseStrength = 0;
  let gl;
  let program;
  let positionBuffer;
  let imageTexture;
  let depthTexture;
  let imageSize = [1, 1];
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
  });

  function settleReady(value) {
    if (readyResolved) return;
    readyResolved = true;
    resolveReady(value);
  }

  function setRenderer(value, label) {
    if (!host || !rendererLabel) return;
    host.dataset.renderer = value;
    rendererLabel.textContent = label;
  }

  function listen(target, eventName, handler, listenerOptions) {
    target.addEventListener(eventName, handler, listenerOptions);
    listeners.push(() => target.removeEventListener(eventName, handler, listenerOptions));
  }

  function pulse(kind = 'mode') {
    if (destroyed || !host) return;
    pulseStrength = Math.max(pulseStrength, kind === 'success' ? 1 : 0.72);
    host.dataset.pulse = kind;
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!destroyed && host.dataset.pulse === kind) delete host.dataset.pulse;
    }, reduceMotion.matches ? 0 : 680);
    timers.add(timer);
  }

  function syncRenderLoop() {
    const shouldRender =
      requestedActive &&
      !document.hidden &&
      rendererReady &&
      !mediaForcedStatic &&
      !runtimeForcedStatic &&
      !destroyed;
    if (!shouldRender) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    if (!frame) frame = requestAnimationFrame(render);
  }

  function setActive(nextActive) {
    requestedActive = Boolean(nextActive);
    syncRenderLoop();
  }

  function syncMotionPreference() {
    mediaForcedStatic = reduceMotion.matches || mobileLayout.matches;
    if (runtimeForcedStatic || mediaForcedStatic) {
      setRenderer('static', reduceMotion.matches ? 'REDUCED MOTION' : 'STATIC SIGNAL');
    } else if (rendererReady) {
      setRenderer('webgl', 'DEPTH ACTIVE');
    }
    syncRenderLoop();
  }

  function releaseWebGL() {
    if (!gl) return;
    if (imageTexture) gl.deleteTexture(imageTexture);
    if (depthTexture) gl.deleteTexture(depthTexture);
    if (positionBuffer) gl.deleteBuffer(positionBuffer);
    if (program) gl.deleteProgram(program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    imageTexture = null;
    depthTexture = null;
    positionBuffer = null;
    program = null;
    gl = null;
  }

  function degradeToStatic() {
    if (destroyed || runtimeForcedStatic) return;
    runtimeForcedStatic = true;
    rendererReady = false;
    syncRenderLoop();
    releaseWebGL();
    setRenderer('static', 'STATIC SIGNAL');
    settleReady('static');
  }

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(frame);
    frame = 0;
    resizeObserver?.disconnect();
    listeners.splice(0).forEach((remove) => remove());
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    releaseWebGL();
    settleReady('static');
  }

  const hardStatic = options.forceStatic || !canvas || !host || !rendererLabel;
  if (hardStatic) {
    setRenderer('static', reduceMotion.matches ? 'REDUCED MOTION' : 'STATIC SIGNAL');
    settleReady('static');
    return { ready, pulse, setActive, degradeToStatic, destroy };
  }

  mediaForcedStatic = reduceMotion.matches || mobileLayout.matches;
  if (mediaForcedStatic) {
    setRenderer('static', reduceMotion.matches ? 'REDUCED MOTION' : 'STATIC SIGNAL');
  }

  try {
    gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      depth: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
    if (!gl) throw new Error('WebGL unavailable');
    program = createProgram(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  } catch (error) {
    console.info('野性力量狼头舞台使用静态降级。', error);
    releaseWebGL();
    setRenderer('static', 'STATIC FALLBACK');
    settleReady('static');
    return { ready, pulse, setActive, degradeToStatic, destroy };
  }

  const locations = {
    position: gl.getAttribLocation(program, 'aPosition'),
    image: gl.getUniformLocation(program, 'uImage'),
    depth: gl.getUniformLocation(program, 'uDepth'),
    resolution: gl.getUniformLocation(program, 'uResolution'),
    imageSize: gl.getUniformLocation(program, 'uImageSize'),
    pointer: gl.getUniformLocation(program, 'uPointer'),
    time: gl.getUniformLocation(program, 'uTime'),
    pulse: gl.getUniformLocation(program, 'uPulse'),
    breathRate: gl.getUniformLocation(program, 'uBreathRate'),
    baseDisplacement: gl.getUniformLocation(program, 'uBaseDisplacement'),
    breathDisplacement: gl.getUniformLocation(program, 'uBreathDisplacement'),
    verticalBreath: gl.getUniformLocation(program, 'uVerticalBreath'),
    rgbShift: gl.getUniformLocation(program, 'uRgbShift'),
  };

  positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  Promise.all([loadImage(options.imageUrl), loadImage(options.depthUrl)])
    .then(([image, depth]) => {
      if (destroyed) return;
      if (runtimeForcedStatic) {
        settleReady('static');
        return;
      }
      imageSize = [image.naturalWidth, image.naturalHeight];
      imageTexture = createTexture(gl, image, 0);
      depthTexture = createTexture(gl, depth, 1);
      attachInteraction();
      resize();
      drawFrame(performance.now());
      rendererReady = true;
      syncMotionPreference();
      settleReady(mediaForcedStatic ? 'static' : 'webgl');
    })
    .catch((error) => {
      if (destroyed) return;
      console.info('野性力量狼头纹理加载失败，使用静态降级。', error);
      releaseWebGL();
      setRenderer('static', 'STATIC FALLBACK');
      settleReady('static');
    });

  listen(document, 'visibilitychange', syncRenderLoop);
  listen(reduceMotion, 'change', syncMotionPreference);
  listen(mobileLayout, 'change', syncMotionPreference);

  function attachInteraction() {
    listen(host, 'pointermove', (event) => {
      const bounds = host.getBoundingClientRect();
      pointer.targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
      pointer.targetY = -((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    });
    listen(host, 'pointerleave', () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    });
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
  }

  function drawFrame(time) {
    if (destroyed || !gl || !imageTexture || !depthTexture) return;
    pointer.x += (pointer.targetX - pointer.x) * profile.pointerEase;
    pointer.y += (pointer.targetY - pointer.y) * profile.pointerEase;
    pulseStrength *= 0.94;

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(locations.position);
    gl.vertexAttribPointer(locations.position, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(locations.image, 0);
    gl.uniform1i(locations.depth, 1);
    gl.uniform2f(locations.resolution, canvas.width, canvas.height);
    gl.uniform2f(locations.imageSize, imageSize[0], imageSize[1]);
    gl.uniform2f(locations.pointer, pointer.x, pointer.y);
    gl.uniform1f(locations.time, time);
    gl.uniform1f(locations.pulse, pulseStrength);
    gl.uniform1f(locations.breathRate, profile.breathRate);
    gl.uniform1f(locations.baseDisplacement, profile.baseDisplacement);
    gl.uniform1f(locations.breathDisplacement, profile.breathDisplacement);
    gl.uniform1f(locations.verticalBreath, profile.verticalBreath);
    gl.uniform1f(locations.rgbShift, profile.rgbShift);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function render(time) {
    frame = 0;
    if (destroyed || !requestedActive || document.hidden || !rendererReady) return;
    drawFrame(time);
    syncRenderLoop();
  }

  return { ready, pulse, setActive, degradeToStatic, destroy };
}

function createShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Shader compile failed';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl, vertexSource, fragmentSource) {
  const vertex = createShader(gl, gl.VERTEX_SHADER, vertexSource);
  let fragment = null;
  try {
    fragment = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program) || 'Program link failed';
      gl.deleteProgram(program);
      throw new Error(message);
    }
    return program;
  } finally {
    gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
}

function createTexture(gl, image, unit) {
  const texture = gl.createTexture();
  gl.activeTexture(unit === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  return texture;
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.addEventListener('load', () => resolve(image), { once: true });
    image.addEventListener('error', () => reject(new Error(`Image failed: ${source}`)), {
      once: true,
    });
    image.src = source;
  });
}
