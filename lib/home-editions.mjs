// Newest first so a returning guest's latest actual exposure receives the booking.
export const editions = /** @type {const} */ ([3, 2, 1]);
export const currentEdition = editions[0];
/** @param {number} edition */
export const editionCookie = (edition) => 'treepod_portada_v' + edition;
