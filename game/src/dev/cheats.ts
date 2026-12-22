/**
 * Mod switches. Plain flags that the game reads. They are never saved:
 * every reload starts with all of them off.
 */
export const cheats = {
  /** No damage, no hunger or thirst loss, free sprinting. */
  god: false,
  /** Fly: no gravity. Space goes up, C or Ctrl goes down. */
  fly: false,
  /** Walk and run speed multiplier (1 = normal, 3 = three times faster). */
  speed: 1,
  /** Stop the clock where it is. */
  freezeTime: false,
};
