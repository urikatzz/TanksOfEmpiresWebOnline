const KEY = 'tanks-of-empires/graphics';

/** The picture the player asked for: a quality level, and whether it may be lowered to hold 60 frames a second. Remembered in this browser. */
export class GraphicsSettings {
  /**
   * `levels` are all that can be chosen, best first, and `advised` is the one that suits this machine.
   * `storage` is a function because merely touching localStorage throws in some private windows.
   */
  constructor(levels, advised, storage = () => localStorage) {
    this.levels = levels; this.level = this.advised = advised; this.auto = true; this.storage = storage; this.onChange = () => {};
    let saved = null; try { saved = JSON.parse(storage().getItem(KEY)); } catch { /* storage is optional */ }
    if (levels.includes(saved?.level)) this.level = saved.level; if (typeof saved?.auto === 'boolean') this.auto = saved.auto;
  }
  /** The chosen level and everything below it, which is as far as the automatic may go. */
  get allowed() { return this.levels.slice(this.levels.indexOf(this.level)); }
  /** `change` holds a new `level`, a new `auto`, or both. */
  set(change) {
    Object.assign(this, change); try { this.storage().setItem(KEY, JSON.stringify({ level: this.level, auto: this.auto })); } catch { /* fine */ }
    this.onChange();
  }
}
