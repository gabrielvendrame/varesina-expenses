#!/usr/bin/env python3
"""
Genera la Shortcut iOS "Varesina Expenses" e la firma per l'installazione.

Questo file è il sorgente versionato: il .shortcut firmato è un binario non
leggibile, quindi le modifiche si fanno qui e si rigenera con

    python3 shortcuts/build_shortcut.py

Richiede macOS (usa `plutil` e `shortcuts sign`, che contatta Apple).
Output: public/downloads/Varesina-Expenses.shortcut, servito dall'app.

Flusso della Shortcut:
  1. riceve in input la transazione Wallet (passata dall'automazione); se
     l'importo manca (lanciata a mano, o banca che non lo fornisce) lo chiede
  2. scarica le categorie dell'utente del token e ne fa scegliere una
  3. invia la spesa all'API e mostra una notifica di esito

Il token NON è mai scritto qui: è una "domanda di importazione", chiesta a
chi installa la Shortcut. Non versionare mai un .shortcut esportato dal
telefono senza controllare che non contenga un token.
"""
import argparse
import plistlib
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUTPUT = ROOT / 'public' / 'downloads' / 'Varesina-Expenses.shortcut'
DEFAULT_BASE_URL = 'https://varesina-expenses.vercel.app'
OBJ = '￼'  # segnaposto che Shortcuts usa per le variabili dentro un testo


def new_uuid() -> str:
    return str(uuid.uuid4()).upper()


# --- Riferimenti a variabili -------------------------------------------------

def var_ref(name: str) -> dict:
    return {'Type': 'Variable', 'VariableName': name}


def output_ref(action_uuid: str, output_name: str) -> dict:
    return {'Type': 'ActionOutput', 'OutputUUID': action_uuid, 'OutputName': output_name}


def attachment(ref: dict) -> dict:
    return {'Value': ref, 'WFSerializationType': 'WFTextTokenAttachment'}


def text(*parts) -> dict:
    """Testo con variabili: parti str sono letterali, parti dict sono riferimenti."""
    string, attachments = '', {}
    for part in parts:
        if isinstance(part, str):
            string += part
        else:
            # Le posizioni sono in unità UTF-16, come le conta Shortcuts.
            position = len(string.encode('utf-16-le')) // 2
            attachments[f'{{{position}, 1}}'] = part
            string += OBJ
    value = {'string': string}
    if attachments:
        value['attachmentsByRange'] = attachments
    return {'Value': value, 'WFSerializationType': 'WFTextTokenString'}


def dictionary(items: list[tuple[str, int, dict]]) -> dict:
    """items: (chiave, tipo, valore). Tipo 0 = testo, 3 = numero."""
    return {
        'Value': {'WFDictionaryFieldValueItems': [
            {'WFKey': text(key), 'WFItemType': item_type, 'WFValue': value}
            for key, item_type, value in items
        ]},
        'WFSerializationType': 'WFDictionaryFieldValue',
    }


def action(identifier: str, **params) -> dict:
    return {'WFWorkflowActionIdentifier': f'is.workflow.actions.{identifier}',
            'WFWorkflowActionParameters': params}


def wallet_property(name: str, coerce: bool = False) -> dict:
    """Proprietà della transazione Wallet ricevuta come input della Shortcut."""
    aggrandizements = []
    if coerce:
        aggrandizements.append({'Type': 'WFCoercionVariableAggrandizement',
                                'CoercionItemClass': 'WFWalletTransactionContentItem'})
    aggrandizements.append({'Type': 'WFPropertyVariableAggrandizement', 'PropertyName': name})
    return {'Type': 'ExtensionInput', 'Aggrandizements': aggrandizements}


# --- Shortcut ----------------------------------------------------------------

def build(base_url: str) -> dict:
    u = {k: new_uuid() for k in (
        'token', 'merchant', 'amount_raw', 'amount_clean', 'amount_number',
        'categories_response', 'categories', 'chosen', 'post', 'tx_id',
        'if_categories', 'if_ok', 'if_amount', 'ask_amount', 'ask_description',
    )}
    auth_header = ('Authorization', 0, text('Bearer ', var_ref('Token')))

    actions = [
        # 0 — il token: valore chiesto all'installazione (WFWorkflowImportQuestions)
        action('gettext', UUID=u['token'], WFTextActionText=''),
        action('setvariable', WFVariableName='Token',
               WFInput=attachment(output_ref(u['token'], 'Testo'))),

        # Dati della transazione Wallet
        action('gettext', UUID=u['merchant'],
               WFTextActionText=text(wallet_property('Merchant', coerce=True))),
        action('setvariable', WFVariableName='Esercente',
               WFInput=attachment(output_ref(u['merchant'], 'Testo'))),
        action('gettext', UUID=u['amount_raw'],
               WFTextActionText=text(wallet_property('Amount', coerce=True))),
        # "12,50 €" -> "12,50" -> 12.5 (il numero viene letto nel locale del telefono)
        action('text.replace', UUID=u['amount_clean'],
               WFInput=text(output_ref(u['amount_raw'], 'Testo')),
               WFReplaceTextFind=r'[^\d.,]', WFReplaceTextRegularExpression=True,
               WFReplaceTextCaseSensitive=False),
        action('detect.number', UUID=u['amount_number'],
               WFInput=attachment(output_ref(u['amount_clean'], 'Testo aggiornato'))),
        action('setvariable', WFVariableName='Importo',
               WFInput=attachment(output_ref(u['amount_number'], 'Numeri'))),

        # Importo mancante o 0: Shortcut lanciata a mano, automazione avviata con
        # il tasto play (passa un input vuoto che vale 0) oppure banca che non
        # passa l'importo a Wallet. "Se Importo > 0 … Altrimenti chiedi" copre sia
        # il valore assente sia lo zero, che "non ha alcun valore" non intercetta.
        action('conditional', GroupingIdentifier=u['if_amount'], WFControlFlowMode=0,
               WFCondition=2, WFNumberValue=0,  # "è maggiore di 0"
               WFInput={'Type': 'Variable', 'Variable': attachment(var_ref('Importo'))}),
        action('conditional', GroupingIdentifier=u['if_amount'], WFControlFlowMode=1),
        action('ask', UUID=u['ask_amount'], WFInputType='Number', WFAllowsDecimalNumbers=True,
               WFAskActionPrompt='Importo della spesa'),
        action('setvariable', WFVariableName='Importo',
               WFInput=attachment(output_ref(u['ask_amount'], 'Input fornito'))),
        action('ask', UUID=u['ask_description'], WFInputType='Text',
               WFAskActionPrompt='Descrizione', WFAskActionDefaultAnswer=text(var_ref('Esercente'))),
        action('setvariable', WFVariableName='Esercente',
               WFInput=attachment(output_ref(u['ask_description'], 'Input fornito'))),
        action('conditional', GroupingIdentifier=u['if_amount'], WFControlFlowMode=2),

        # Categorie dell'utente del token
        action('downloadurl', UUID=u['categories_response'],
               WFURL=f'{base_url}/api/shortcut/categories', WFHTTPMethod='GET',
               ShowHeaders=True, WFHTTPHeaders=dictionary([auth_header])),
        action('getvalueforkey', UUID=u['categories'], WFGetDictionaryValueType='Value',
               WFDictionaryKey='categories',
               WFInput=attachment(output_ref(u['categories_response'], 'Contenuti dell’URL'))),

        # Token non valido o server irraggiungibile: niente lista da cui scegliere
        action('conditional', GroupingIdentifier=u['if_categories'], WFControlFlowMode=0,
               WFCondition=100,
               WFInput={'Type': 'Variable',
                        'Variable': attachment(output_ref(u['categories'], 'Valore dizionario'))}),
        action('choosefromlist', UUID=u['chosen'],
               WFChooseFromListActionPrompt=text('Categoria per ', var_ref('Esercente')),
               WFInput=attachment(output_ref(u['categories'], 'Valore dizionario'))),
        action('setvariable', WFVariableName='Categoria',
               WFInput=attachment(output_ref(u['chosen'], 'Elemento selezionato'))),
        action('conditional', GroupingIdentifier=u['if_categories'], WFControlFlowMode=1),
        action('notification', WFNotificationActionTitle='Varesina Expenses',
               WFNotificationActionBody=text(
                   'Spesa non registrata: token non valido o server non raggiungibile. ',
                   var_ref('Esercente'), ' ', var_ref('Importo'))),
        action('exit'),
        action('conditional', GroupingIdentifier=u['if_categories'], WFControlFlowMode=2),

        # Invio della spesa
        action('downloadurl', UUID=u['post'],
               WFURL=f'{base_url}/api/shortcut/transactions', WFHTTPMethod='POST',
               ShowHeaders=True, WFHTTPBodyType='JSON',
               WFHTTPHeaders=dictionary([auth_header,
                                         ('Content-Type', 0, text('application/json'))]),
               WFJSONValues=dictionary([
                   ('amount', 3, text(var_ref('Importo'))),
                   ('description', 0, text(var_ref('Esercente'))),
                   ('category', 0, text(var_ref('Categoria'))),
                   ('type', 0, text('expense')),
               ])),
        action('getvalueforkey', UUID=u['tx_id'], WFGetDictionaryValueType='Value',
               WFDictionaryKey='transactionId',
               WFInput=attachment(output_ref(u['post'], 'Contenuti dell’URL'))),
        action('conditional', GroupingIdentifier=u['if_ok'], WFControlFlowMode=0,
               WFCondition=100,
               WFInput={'Type': 'Variable',
                        'Variable': attachment(output_ref(u['tx_id'], 'Valore dizionario'))}),
        action('notification', WFNotificationActionTitle='Spesa registrata',
               WFNotificationActionBody=text(var_ref('Importo'), ' · ', var_ref('Esercente'),
                                             ' · ', var_ref('Categoria'))),
        action('conditional', GroupingIdentifier=u['if_ok'], WFControlFlowMode=1),
        action('notification', WFNotificationActionTitle='Errore Varesina Expenses',
               WFNotificationActionBody=text(output_ref(u['post'], 'Contenuti dell’URL'))),
        action('conditional', GroupingIdentifier=u['if_ok'], WFControlFlowMode=2),
    ]

    return {
        'WFWorkflowClientVersion': '4528.0.4.3',
        'WFWorkflowMinimumClientVersion': 900,
        'WFWorkflowMinimumClientVersionString': '900',
        'WFWorkflowIcon': {'WFWorkflowIconStartColor': 2071128575, 'WFWorkflowIconGlyphNumber': 59395},
        'WFWorkflowTypes': ['WFWorkflowTypeShowInSearch'],
        'WFWorkflowHasShortcutInputVariables': True,
        'WFWorkflowInputContentItemClasses': ['WFWalletTransactionContentItem', 'WFStringContentItem'],
        'WFWorkflowOutputContentItemClasses': [],
        'WFWorkflowHasOutputFallback': False,
        'WFQuickActionSurfaces': [],
        'WFWorkflowImportQuestions': [{
            'ActionIndex': 0,
            'Category': 'Parameter',
            'ParameterKey': 'WFTextActionText',
            'DefaultValue': '',
            'Text': 'Incolla il token che hai generato nella pagina “Shortcut” di Varesina Expenses',
        }],
        'WFWorkflowActions': actions,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--base-url', default=DEFAULT_BASE_URL)
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--unsigned', action='store_true',
                        help='scrive solo il plist XML non firmato (per ispezionarlo)')
    args = parser.parse_args()

    workflow = build(args.base_url.rstrip('/'))
    args.output.parent.mkdir(parents=True, exist_ok=True)

    if args.unsigned:
        args.output.write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_XML))
        print(f'plist non firmato: {args.output}')
        return 0

    with tempfile.TemporaryDirectory() as tmp:
        unsigned = Path(tmp) / 'unsigned.shortcut'
        unsigned.write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
        result = subprocess.run(
            ['shortcuts', 'sign', '--mode', 'anyone', '--input', str(unsigned), '--output', str(args.output)],
            capture_output=True, text=True,
        )
        if result.returncode != 0 or not args.output.exists():
            print(result.stderr or result.stdout, file=sys.stderr)
            return 1

    print(f'Shortcut firmata: {args.output}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
