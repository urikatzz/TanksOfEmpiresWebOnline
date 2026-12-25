const KEY = 'tanks-of-empires/played';

/** Tells a player's very first game from all later ones. Remembered in this browser. */
export class FirstGame {
  /** `storage` is a function because merely touching localStorage throws in some private windows. */
  constructor(storage = () => localStorage) {
    this.storage = storage; this.played = false; try { this.played = storage().getItem(KEY) !== null; } catch { /* storage is optional */ }
  }
  /** True for the first game ever, and never again: a game counts from the moment it starts. */
  claim() {
    if (this.played) return false;
    this.played = true; try { this.storage().setItem(KEY, '1'); } catch { /* then it holds until the page is closed */ } return true;
  }
}
