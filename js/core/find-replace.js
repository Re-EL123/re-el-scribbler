// Replace controls are mounted by editor-expansion. This module retains the
// original public API while delegating actual matching/replacement to it.

export function initFindReplace() {
  return {
    highlight: () => {},
    replaceOne: () => {},
    replaceAll: () => {}
  };
}
