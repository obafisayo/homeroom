/** Moves the keyboard to the part of the page that matters next, once React has drawn it. */
export const moveFocus = (id: string) =>
  setTimeout(() => document.getElementById(id)?.focus({ preventScroll: id !== "group" }), 50);
