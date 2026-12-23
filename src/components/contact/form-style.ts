/** Put this on a <form>: room for the sticky header when a field with an error gets the focus. */
export const formStyle = "[&_:is(input,textarea,button)]:scroll-mt-36";

/** One step of a form: a quiet panel. Put the <fieldset> inside it, so its legend does not sit on the border. */
export const formPanel = "rounded-panel border border-line bg-ink-2 p-5 sm:p-8";

/** Red box for an error that belongs to the whole form. */
export const formErrorBox = "rounded-lg border border-danger/40 bg-danger/10 p-4 text-[0.9375rem] leading-relaxed text-danger";
