/**
 * `ref` for a heading (with `tabIndex={-1}`) that replaces a form once it has been sent. The button that had the
 * keyboard focus is gone, so without this the focus drops to the top of the page and the message may go unread.
 */
export const focusOnMount = (el: HTMLElement | null) => el?.focus({ preventScroll: true });
