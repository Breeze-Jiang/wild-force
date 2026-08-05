export type WolfMode = 'static' | 'enhanced';

export type WolfCapabilities = {
  reducedMotion: boolean;
  mobile: boolean;
  webgl: boolean;
};

export type WolfRendererState =
  | 'loading'
  | 'active'
  | 'paused'
  | 'released'
  | 'failed';

export type WolfRendererHandle = {
  setPointer(x: number, y: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
};

export type WolfRendererOptions = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  imageUrl: string;
  depthUrl: string;
  onState(state: WolfRendererState): void;
};

export function selectWolfMode(capabilities: WolfCapabilities): WolfMode {
  return !capabilities.reducedMotion &&
    !capabilities.mobile &&
    capabilities.webgl
    ? 'enhanced'
    : 'static';
}

const IMAGE_ASPECT = 2048 / 1200;
const VERTEX = `
  attribute vec2 a_position;
  attribute vec2 a_uv;
  varying vec2 v_uv;
  void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;
const FRAGMENT = `
  precision mediump float;
  uniform sampler2D u_image;
  uniform sampler2D u_depth;
  uniform vec2 u_pointer;
  uniform vec2 u_cover_scale;
  varying vec2 v_uv;
  void main() {
    vec2 cover_uv = (v_uv - 0.5) * u_cover_scale + 0.5;
    float depth = texture2D(u_depth, cover_uv).r - 0.5;
    vec2 image_uv = cover_uv + u_pointer * depth * 0.025;
    gl_FragColor = texture2D(u_image, image_uv);
  }
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('shader allocation failed');

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? 'shader compile failed';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function loadTexture(
  gl: WebGLRenderingContext,
  url: string,
  isReleased: () => boolean,
  track: (texture: WebGLTexture) => void,
  untrack: (texture: WebGLTexture) => void,
) {
  return new Promise<WebGLTexture>((resolve, reject) => {
    const texture = gl.createTexture();
    if (!texture) {
      reject(new Error('texture allocation failed'));
      return;
    }
    track(texture);

    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      if (isReleased()) {
        reject(new Error('renderer released before texture load'));
        return;
      }
      try {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          image,
        );
        resolve(texture);
      } catch (error) {
        if (!isReleased()) {
          gl.deleteTexture(texture);
          untrack(texture);
        }
        reject(error);
      }
    };
    image.onerror = () => {
      if (!isReleased()) {
        gl.deleteTexture(texture);
        untrack(texture);
      }
      reject(new Error(`image load failed: ${url}`));
    };
    image.src = url;
  });
}

export function createWolfRenderer(
  options: WolfRendererOptions,
): WolfRendererHandle {
  const { canvas, gl } = options;
  let frame = 0;
  let running = false;
  let loopGeneration = 0;
  let visible = true;
  let released = false;
  let ready = false;
  let pointerX = 0;
  let pointerY = 0;
  const buffers: WebGLBuffer[] = [];
  const programs: WebGLProgram[] = [];
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];
  let coreReleased = false;

  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;

  function releaseCoreResources() {
    if (coreReleased) return;
    coreReleased = true;
    for (const resource of buffers) gl.deleteBuffer(resource);
    for (const shader of shaders) gl.deleteShader(shader);
    for (const linkedProgram of programs) gl.deleteProgram(linkedProgram);
  }

  function loseContext() {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  function trackTexture(texture: WebGLTexture) {
    textures.push(texture);
  }

  function untrackTexture(texture: WebGLTexture) {
    const index = textures.indexOf(texture);
    if (index >= 0) textures.splice(index, 1);
  }

  try {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    shaders.push(vertex);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    shaders.push(fragment);

    program = gl.createProgram();
    if (program) programs.push(program);
    buffer = gl.createBuffer();
    if (buffer) buffers.push(buffer);
    if (!program || !buffer) {
      throw new Error('WebGL resource allocation failed');
    }

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'program link failed');
    }
  } catch (error) {
    releaseCoreResources();
    loseContext();
    throw error;
  }

  const { pointer, coverScale, imageSampler, depthSampler } = (() => {
    try {
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([
          -1, -1, 0, 0, 1, -1, 1, 0, -1, 1, 0, 1, 1, 1, 1, 1,
        ]),
        gl.STATIC_DRAW,
      );
      const stride = 4 * Float32Array.BYTES_PER_ELEMENT;
      const position = gl.getAttribLocation(program, 'a_position');
      const uv = gl.getAttribLocation(program, 'a_uv');
      if (position < 0 || uv < 0) {
        throw new Error('WebGL attribute lookup failed');
      }
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(
        uv,
        2,
        gl.FLOAT,
        false,
        stride,
        2 * Float32Array.BYTES_PER_ELEMENT,
      );
      const pointerLocation = gl.getUniformLocation(program, 'u_pointer');
      const coverScaleLocation = gl.getUniformLocation(
        program,
        'u_cover_scale',
      );
      const imageSamplerLocation = gl.getUniformLocation(program, 'u_image');
      const depthSamplerLocation = gl.getUniformLocation(program, 'u_depth');
      if (
        !pointerLocation ||
        !coverScaleLocation ||
        !imageSamplerLocation ||
        !depthSamplerLocation
      ) {
        throw new Error('WebGL uniform lookup failed');
      }
      return {
        pointer: pointerLocation,
        coverScale: coverScaleLocation,
        imageSampler: imageSamplerLocation,
        depthSampler: depthSamplerLocation,
      };
    } catch (error) {
      releaseCoreResources();
      loseContext();
      throw error;
    }
  })();

  function draw(generation: number) {
    if (generation !== loopGeneration) return;
    if (!running || released || !visible || !ready) {
      running = false;
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const canvasAspect = width / height;
    // Sampling a centered UV range below 1 crops the source like object-fit: cover.
    const scaleX = Math.min(1, canvasAspect / IMAGE_ASPECT);
    const scaleY = Math.min(1, IMAGE_ASPECT / canvasAspect);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(pointer, pointerX, pointerY);
    gl.uniform2f(coverScale, scaleX, scaleY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    frame = window.requestAnimationFrame(() => draw(generation));
  }

  function start() {
    if (running || released || !visible || !ready) return;
    running = true;
    const generation = ++loopGeneration;
    draw(generation);
  }

  function stop() {
    loopGeneration += 1;
    window.cancelAnimationFrame(frame);
    frame = 0;
    running = false;
  }

  function releaseRenderer(finalState: WolfRendererState) {
    if (released) return;
    released = true;
    stop();
    for (const texture of textures) gl.deleteTexture(texture);
    textures.length = 0;
    releaseCoreResources();
    loseContext();
    options.onState(finalState);
  }

  void Promise.allSettled([
    loadTexture(
      gl,
      options.imageUrl,
      () => released,
      trackTexture,
      untrackTexture,
    ),
    loadTexture(
      gl,
      options.depthUrl,
      () => released,
      trackTexture,
      untrackTexture,
    ),
  ]).then((results) => {
    const loaded = results.flatMap((result) =>
      result.status === 'fulfilled' ? [result.value] : [],
    );
    if (released) {
      return;
    }
    if (results.some((result) => result.status === 'rejected')) {
      releaseRenderer('failed');
      return;
    }

    const [image, depth] = loaded;
    if (!image || !depth) {
      releaseRenderer('failed');
      return;
    }
    try {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(imageSampler, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform1i(depthSampler, 1);
    } catch {
      releaseRenderer('failed');
      return;
    }
    ready = true;
    options.onState(visible ? 'active' : 'paused');
    if (visible) start();
  });

  return {
    setPointer(x, y) {
      if (released) return;
      pointerX = Math.max(-1, Math.min(1, x));
      pointerY = Math.max(-1, Math.min(1, y));
    },
    setVisible(nextVisible) {
      if (released) return;
      visible = nextVisible;
      stop();
      if (!visible) {
        options.onState('paused');
      } else if (ready) {
        options.onState('active');
        start();
      }
    },
    destroy() {
      releaseRenderer('released');
    },
  };
}
