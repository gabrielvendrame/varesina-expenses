export const MAX_DATE_RANGE_DAYS = 900;

/**
 * Link iCloud per installare la Shortcut iOS: su iPhone apre direttamente
 * Comandi, mentre il file scaricato dalla web app finiva su una pagina bianca.
 * Dopo ogni modifica a shortcuts/build_shortcut.py: importare il file da
 * public/downloads come copia separata rispondendo "TOKEN" alla domanda (mai
 * il token vero), condividere quella copia e aggiornare il link qui. Prima,
 * verificare con l'API iCloud (.../shortcuts/api/records/<id>) che la domanda
 * di importazione ci sia e che non contenga token: ricondividere la propria
 * copia già configurata ha prodotto un link con il token dentro.
 */
export const SHORTCUT_INSTALL_URL = 'https://www.icloud.com/shortcuts/fda8bf3167b1466db4501fe52f7dc77a';
