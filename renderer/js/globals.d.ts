// Vendored browser builds (pixi.min.js / live2d.min.js) attach this global.
// The app keeps the WebGL path; the surface below is what this renderer calls.
interface PixiLive2DModel {
  alpha: number;
  internalModel: {
    breath: unknown;
    eyeBlink: unknown;
    coreModel: {
      getModel(): {
        parameters: { ids: string[] };
        parts: { ids: string[] };
      };
      getParameterValueByIndex(index: number): number;
      setParameterValueByIndex(index: number, value: number): void;
      getParameterMinimumValue(index: number): number;
      getParameterMaximumValue(index: number): number;
      setPartOpacityByIndex(index: number, value: number): void;
    };
    on(event: 'afterMotionUpdate' | 'beforeModelUpdate', handler: () => void): void;
  };
}

interface PixiNamespace {
  extensions: { add(plugin: unknown): void };
  live2d: {
    Live2DPlugin: unknown;
    Live2DModel: {
      from(url: string, options: Record<string, unknown>): Promise<PixiLive2DModel>;
    };
  };
  Assets: { setPreferences(preferences: { preferWorkers: boolean }): void };
  Application: new () => {
    init(options: Record<string, unknown>): Promise<void>;
    stage: { addChild(child: unknown): void };
    destroy(removeView?: boolean, options?: Record<string, unknown>): void;
  };
  RenderTexture: {
    create(options: { width: number; height: number; scaleMode?: string }): unknown;
  };
  Geometry: new (options: { attributes: Record<string, unknown> }) => unknown;
  Shader: { from(options: Record<string, unknown>): unknown };
  Mesh: new (options: { geometry: unknown; shader: unknown }) => {
    shader: { resources: { uTexture: unknown; uTexelSize: { uniform: Float32Array } } };
  };
  Texture: { EMPTY: { source: unknown } };
}

declare const PIXI: any;

interface Window {
  maita: any;
  maitaVideo: any;
  maitaVideoHost: any;
}

// Renderer code treats looked-up elements as the controls they are in index.html.
interface HTMLElement {
  value: any;
  disabled: any;
  checked: any;
  max: any;
  min: any;
  width: any;
  height: any;
  open: any;
  files: any;
  hidden: any;
  showModal(): void;
  close(): void;
}

interface Element {
  value: any;
}

interface EventTarget {
  value: any;
  closest(selector: string): Element | null;
}
