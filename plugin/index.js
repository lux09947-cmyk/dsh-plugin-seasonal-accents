/**
 * Host entry for dsh-plugin-seasonal-accents.
 *
 * Seasonal Accents is a purely client-side plugin: the browser module
 * (`./client.js`) registers the Composer adapter and the settings section via
 * `window.__ModuleLoader__` and the host Cordis client APIs. This entry only
 * satisfies the DSH bundle contract with an explicit no-op.
 */
export const name = 'dsh-plugin-seasonal-accents';

/** No host services are required. */
export const inject = [];

/** Intentional no-op: all behaviour lives in the web client bundle. */
export function apply() {}
