import type { WebGLRenderer } from 'three';

export const meters = new WeakMap<WebGLRenderer, FrameMeter>();

/** Optional diagnostics. Count storage requests, not geometry counts or assumed sizes.
 * Excludes renderbuffers, driver alignment, compression, and browser surfaces. */
function trackStorage(gl: WebGL2RenderingContext) {
  const sizes = new Map<WebGLTexture, number>();
  let bytes = 0;
  const store2 = gl.texStorage2D, store3 = gl.texStorage3D, image = gl.texImage2D, remove = gl.deleteTexture;
  function allocate(target: number, levels: number, format: number, w: number, h: number, depth = 1) {
    const binding = target === gl.TEXTURE_3D ? gl.TEXTURE_BINDING_3D :
      target === gl.TEXTURE_CUBE_MAP ? gl.TEXTURE_BINDING_CUBE_MAP : gl.TEXTURE_BINDING_2D;
    const t = gl.getParameter(binding) as WebGLTexture | null;
    if (!t) return;
    const bpp = format === gl.RGBA16F ? 8 : format === gl.RGBA32F ? 16 :
      format === gl.R8 ? 1 : format === gl.DEPTH_COMPONENT16 || format === gl.RG8 ? 2 : 4;
    let sum = 0;
    for (let i = 0; i < levels; i++) {
      sum += w * h * depth * bpp;
      w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); depth = Math.max(1, depth >> 1);
    }
    if (target === gl.TEXTURE_CUBE_MAP) sum *= 6;
    bytes += sum - (sizes.get(t) ?? 0);
    sizes.set(t, sum);
  }
  gl.texStorage2D = function(t, n, f, w, h) { store2.call(gl, t,n,f,w,h); allocate(t,n,f,w,h); };
  gl.texStorage3D = function(t,n,f,w,h,d) { store3.call(gl,t,n,f,w,h,d); allocate(t,n,f,w,h,d); };
  gl.texImage2D = function(...args: unknown[]) {
    Reflect.apply(image, gl, args);
    if (args.length >= 9 && args[1] === 0 && args[0] === gl.TEXTURE_2D)
      allocate(gl.TEXTURE_2D,1,Number(args[2]),Number(args[3]),Number(args[4]));
  };
  gl.deleteTexture = function(t) {
    if (t) { bytes -= sizes.get(t) ?? 0; sizes.delete(t); }
    remove.call(gl,t);
  };
  return {
    get mb() { return bytes / 1048576; },
    dispose() {
      gl.texStorage2D = store2; gl.texStorage3D = store3; gl.texImage2D = image; gl.deleteTexture = remove;
      sizes.clear();
    },
  };
}

export class FrameMeter {
  readonly stats = { fps: 0, drawCalls: 0, triangles: 0, gpuMs: -1, textureMB: 0 };
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly storage: ReturnType<typeof trackStorage>;
  private readonly query: WebGLQuery | null;
  private pending = false;
  private frames = 0;
  private last = 0;

  constructor(private renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.query = this.ext ? this.gl.createQuery() : null;
    this.storage = trackStorage(this.gl);
    renderer.info.autoReset = false;
    meters.set(renderer, this);
  }

  begin() {
    this.renderer.info.reset();
    const { gl, ext, query } = this;
    if (!ext || !query) return;
    if (this.pending) {
      const bad = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (bad) this.stats.gpuMs = -1;
      else if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
      else this.stats.gpuMs = +(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6).toFixed(2);
      this.pending = false;
    }
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
  }

  end() {
    if (this.ext && this.query && !this.pending) {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending = true;
    }
    const now = performance.now(), s = this.stats, r = this.renderer.info.render;
    if (!this.last) this.last = now;
    else if (++this.frames && now - this.last >= 500) {
      s.fps = Math.round(1000 * this.frames / (now - this.last));
      this.frames = 0; this.last = now;
    }
    s.drawCalls = r.calls; s.triangles = r.triangles;
    s.textureMB = +this.storage.mb.toFixed(1);
  }

  dispose() {
    this.storage.dispose();
    if (this.query) this.gl.deleteQuery(this.query);
    meters.delete(this.renderer);
    this.renderer.info.autoReset = true;
  }
}
