declare module 'drag-on-drop' {
  export default class DragonDrop {
    constructor(container: Element | Element[], options?: Record<string, unknown>);
    on(event: 'grabbed' | 'dropped' | 'reorder' | 'cancel', cb: (...args: any[]) => void): this;
    initElements(container: Element): this;
    dragula?: { destroy(): void };
    liveRegion?: { region?: HTMLElement };
  }
}
