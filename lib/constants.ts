export const MAX_DATE_RANGE_DAYS = 900;

/**
 * Link iCloud per installare la Shortcut iOS: su iPhone apre direttamente
 * Comandi, mentre il file scaricato dalla web app finiva su una pagina bianca.
 * Dopo ogni modifica a shortcuts/build_shortcut.py: importare il file da
 * public/downloads, ricondividerla e aggiornare il link qui, verificando che
 * il link non contenga il token (API iCloud .../shortcuts/api/records/<id>).
 */
export const SHORTCUT_INSTALL_URL = 'https://www.icloud.com/shortcuts/a0c328e530464e38b1994b81b51dc741';
