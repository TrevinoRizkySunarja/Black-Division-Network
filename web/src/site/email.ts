/**
 * The business address, or an empty string when the build has none. It comes from the build variable
 * VITE_CONTACT_EMAIL, never from a source file, and only script puts it on the page.
 */
export const contactEmail = (): string => ((import.meta.env.VITE_CONTACT_EMAIL as string | undefined) ?? '').trim()
