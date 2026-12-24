export const CURATED_TRANSITIONS = [
  "fade",
  "fadeblack",
  "fadewhite",
  "dissolve",
  "wipeleft",
  "wiperight",
  "wipeup",
  "wipedown",
  "slideleft",
  "slideright",
  "slideup",
  "slidedown",
  "circleopen",
  "circleclose",
  "radial",
  "smoothleft",
  "smoothright",
  "smoothup",
  "smoothdown",
  "pixelize",
  "diagtl",
  "diagtr",
  "diagbl",
  "diagbr",
] as const;

export type CuratedTransitionId = (typeof CURATED_TRANSITIONS)[number];

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_from;
uniform sampler2D u_to;
uniform float u_progress;
uniform int u_mode;
out vec4 outColor;
void main() {
  vec4 fromCol = texture(u_from, v_uv);
  vec4 toCol = texture(u_to, v_uv);
  float p = clamp(u_progress, 0.0, 1.0);
  if (u_mode == 1) {
    float edge = step(v_uv.x, p);
    outColor = mix(fromCol, toCol, edge);
  } else if (u_mode == 2) {
    float d = distance(v_uv, vec2(0.5));
    outColor = mix(fromCol, toCol, step(d, p * 0.75));
  } else {
    outColor = mix(fromCol, toCol, p);
  }
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function resolveShaderMode(transitionId: string): number {
  if (transitionId.startsWith("wipe") || transitionId.startsWith("slide") || transitionId.startsWith("smooth")) {
    return 1;
  }
  if (transitionId === "circleopen" || transitionId === "circleclose" || transitionId === "radial") {
    return 2;
  }
  return 0;
}

export class GLTransitionCompositor {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private program: WebGLProgram | null = null;
  private fallbackActive = false;
  private contextLost = false;
  private readonly onLost: (event: Event) => void;
  private readonly onRestored: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onLost = (event: Event) => {
      if (typeof (event as { preventDefault?: () => void }).preventDefault === "function") {
        event.preventDefault();
      }
      this.contextLost = true;
      this.fallbackActive = true;
      this.gl = null;
      this.program = null;
      this.ctx2d = this.canvas.getContext("2d");
    };
    this.onRestored = () => {
      this.contextLost = false;
      this.initContext();
    };
    this.canvas.addEventListener("webglcontextlost", this.onLost);
    this.canvas.addEventListener("webglcontextrestored", this.onRestored);
    this.initContext();
  }

  private initContext(): void {
    try {
      const gl = this.canvas.getContext("webgl2", {
        alpha: true,
        preserveDrawingBuffer: false,
      });
      if (gl && !gl.isContextLost()) {
        const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
        const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
        if (vs && fs) {
          const prog = gl.createProgram();
          if (prog) {
            gl.attachShader(prog, vs);
            gl.attachShader(prog, fs);
            gl.linkProgram(prog);
            if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
              this.gl = gl;
              this.program = prog;
              this.fallbackActive = false;
              gl.deleteShader(vs);
              gl.deleteShader(fs);
              return;
            }
            gl.deleteProgram(prog);
          }
        }
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
      }
    } catch {
      // Headless or restricted environment falls back to 2D/CSS.
    }
    this.fallbackActive = true;
    this.gl = null;
    this.program = null;
    try {
      this.ctx2d = this.canvas.getContext("2d");
    } catch {
      this.ctx2d = null;
    }
  }

  isUsingFallback(): boolean {
    return this.fallbackActive || this.contextLost || !this.gl || this.gl.isContextLost();
  }

  renderTransition(
    fromSource: CanvasImageSource | null,
    toSource: CanvasImageSource | null,
    transitionId: string,
    progress: number,
    width: number,
    height: number,
  ): { backend: "webgl2" | "2d" | "css"; cssOpacity: number } {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;

    if (!this.isUsingFallback() && this.gl && this.program) {
      const gl = this.gl;
      gl.viewport(0, 0, width, height);
      gl.useProgram(this.program);
      const progLoc = gl.getUniformLocation(this.program, "u_progress");
      const modeLoc = gl.getUniformLocation(this.program, "u_mode");
      if (progLoc) gl.uniform1f(progLoc, clamped);
      if (modeLoc) gl.uniform1i(modeLoc, resolveShaderMode(transitionId));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { backend: "webgl2", cssOpacity: clamped };
    }

    if (this.ctx2d) {
      const ctx = this.ctx2d;
      ctx.clearRect(0, 0, width, height);
      if (fromSource) {
        ctx.save();
        ctx.globalAlpha = 1 - clamped;
        try {
          ctx.drawImage(fromSource, 0, 0, width, height);
        } catch {
          // Source not ready yet
        }
        ctx.restore();
      }
      if (toSource) {
        ctx.save();
        ctx.globalAlpha = clamped;
        try {
          ctx.drawImage(toSource, 0, 0, width, height);
        } catch {
          // Source not ready yet
        }
        ctx.restore();
      }
      return { backend: "2d", cssOpacity: clamped };
    }

    return { backend: "css", cssOpacity: clamped };
  }

  dispose(): void {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    if (this.gl && this.program) {
      this.gl.deleteProgram(this.program);
    }
    this.gl = null;
    this.program = null;
    this.ctx2d = null;
  }
}
