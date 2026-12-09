# Antigravity 2.39.0: reverse dell'app desktop

Documento di riferimento. Ogni affermazione viene da una osservazione fatta sul pacchetto
spedito `/opt/Antigravity/resources/app.asar`, non da fonti esterne.

## Cosa si può e non si può recuperare

| Cosa | Stato reale | Perché |
|---|---|---|
| JavaScript dell'app, leggibile | **Sì, già così nel pacchetto** | `dist/` è output di `tsc`, non un bundle minificato |
| Nomi di funzione e variabili | **Sì** | `tsc` li conserva; 0 occorrenze di minificazione |
| Commenti JSDoc | **Sì**, 2.402 blocchi | il codice sorgente dei commenti è spedito |
| Grafo IPC, finestre, bridge | **Sì**, estratti con REA e verificati sui file |
| Source map del codice app | **No**, 0 file `.map` in `dist/` | non sono state spedite |
| File TypeScript `.ts` originali | **No**, 0 file `.ts` | stanno solo nel repo di chi ha compilato |
| Tipi, interfacce, generics TS | **No** | si perdono nella compilazione verso JS |

In breve: la logica si legge quasi come il sorgente, i tipi no. Nessun offuscamento da rimuovere.

## Identità del pacchetto

- `package.json` dentro l'asar: `name: antigravity`, `productName: Antigravity`, `version: 2.39.0`,
  `main: dist/main.js`, `description: "Antigravity - Agentic Desktop Application"`
- Pacchetto pacman: `antigravity 2.39.0-1`
- Contenuto: 1.194 file, 202 file JS in `dist/`, 78.161 righe, 2.402 blocchi JSDoc, nessun `.ts`

Altre due installazioni sulla stessa macchina, diverse e non confuse con questa:

- `/opt/antigravity-ide`: **Antigravity IDE 2.9.0**, fork di VS Code (`product.json` con
  `applicationName: antigravity-ide`, `dataFolderName: .antigravity-ide`)
- `/usr/bin/agy`: **antigravity-cli 1.5.26**, la CLI senza interfaccia

## Architettura delle connessioni

Tre livelli, tutti osservati.

### 1. Renderer → main via IPC

Il preload espone **17 nomi di bridge** con `contextBridge.exposeInMainWorld` (alcuni esposti due
volte, per la finestra locale e quella SSH: `electronNative`, `desktopMic`, `sshRemote`), il main
registra **102 canali distinti** su 107 punti di registrazione. Le API esposte al renderer:

| API (`window.*`) | membri | canali | cosa fa |
|---|---|---|---|
| `electronNative` | 67 | 60 | webview, download, JS in world isolato, finestre |
| `wcvBrowser` | 32 | 26 | browser controllato (navigate, click, capture, find) |
| `computerPreview` | 25 | 25 | anteprima e permessi di controllo computer |
| `updaterAPI` | 5 | 5 | aggiornamenti |
| `sshRemote` | — | — | sessioni SSH (locale e remota) |
| `desktopMic` | 3 | 3 | microfono |
| `notificationAPI` | 3 | 3 | notifiche |
| `storageAPI` | 3 | 3 | storage locale |
| `dialogAPI` | 2 | 2 | finestre di dialogo |
| `deepLinkAPI` | 2 | 2 | deep link |
| `wslAPI` | 2 | 2 | WSL |
| `agentAPI` | 1 | 1 | conteggio agenti attivi |
| `logsAPI`, `extensionsAPI`, `ideAPI` | 1 | 1 | log, autorità estensioni, IDE installata |

In più `agyMcpAppHost` è esposto dal preload separato `dist/mcpAppViewPreload.js`.

### 2. Guardia locale/remota su 58 canali

Quasi tutti i canali che toccano il sistema verificano il mittente: se è un contenuto remoto
(finestra SSH) il comando viene rifiutato o instradato al backend remoto. Il commento nel codice:

```js
// The tray counts local agents (remote ones outlive quitting).
if ((0, remoteWindowSecurity_1.isRemoteContents)(event?.sender)) return;
```

Lo stesso schema in `extensions:send-authorities`: se il mittente è remoto, la richiesta passa
da `remoteBackendOf` e senza rotte risponde `is not available in this SSH window`.

### 3. Protocolli e processi

- `dist/customScheme.js`: registrazione schema privilegiato alle righe 30, 36, 42, `handle` alla 111.
  Schema letterale osservato: `plugin` (righe 19 e 84). Gli altri tre sono espressioni dinamiche,
  quindi il valore a runtime resta ignoto.
- `dist/main.js:266`: `setAsDefaultProtocolClient` per il deep link dell'app.
- Processi figli, tutti concentrati: `dist/computerActuator/scriptRunner.js` (spawn con `env: {}`,
  argomenti vuoti, `binaryPath` configurabile), `dist/computer/permissionGuide.js`,
  `dist/computer/desktopHelper.js`, `dist/ideInstall/service.js` (unzip/tar/mv per installare la IDE),
  `dist/languageServer.js`, `dist/remote/sshPrompts.js`, `dist/wsl.js`.

## Sicurezza delle finestre

Tutte le 14 `BrowserWindow` dichiarano le opzioni sicure: **10** `nodeIntegration: false`,
**11** `contextIsolation: true`, **11** `sandbox: true`, zero `nodeIntegration: true`.
Non ho trovato `webSecurity: false`.

Il controllo degli agenti sul browser passa da permessi negati esplicitamente
(`dist/guestPermissionPolicy.js`):

```js
exports.AGENT_DENIED_PERMISSIONS = new Set([
  'fullscreen', 'automatic-fullscreen', 'pointerLock', 'keyboardLock',
]);
```

Il motivo, dal commento nel file: fullscreen lascia a una pagina coprire la chrome dell'Hub
(tab strip, barra URL, overlay agente), pointer lock e keyboard lock completano lo spoof nascondendo
il cursore e mangiandosi Escape e le scorciatoie di sistema.

Gli agenti di pagina girano in un world isolato chiamato `agy_page_agent`
(`dist/guestFramePolicy.js:13`).

## Inventario completo dei canali IPC

#### `agent` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `agent:update-active-count` | `dist/ipcHandlers.js` | 477 | `ipcMain.handle` |

#### `app` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `app:relaunch` | `dist/ipcHandlers.js` | 649 | `ipcMain.handle` |

#### `computer-preview` — 7 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `computer-preview:answer` | `dist/computer/previewIpc.js` | 168 | `ipcMain.handle` |
| `computer-preview:close` | `dist/computer/previewIpc.js` | 179 | `ipcMain.handle` |
| `computer-preview:get-active` | `dist/computer/previewIpc.js` | 156 | `ipcMain.handle` |
| `computer-preview:get-active-agent-scopes` | `dist/computer/previewIpc.js` | 164 | `ipcMain.handle` |
| `computer-preview:get-active-agents` | `dist/computer/previewIpc.js` | 160 | `ipcMain.handle` |
| `computer-preview:open` | `dist/computer/previewIpc.js` | 116 | `ipcMain.handle` |
| `computer-preview:renew` | `dist/computer/previewIpc.js` | 171 | `ipcMain.handle` |

#### `deep-link` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `deep-link:get-stored` | `dist/main.js` | 449 | `ipcMain.handle` |

#### `dialog` — 4 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `dialog:get-default-download-dir` | `dist/ipcHandlers.js` | 227 | `localOnly` |
| `dialog:open-workspace` | `dist/ipcHandlers.js` | 216 | `localOnly` |
| `dialog:open-workspaces` | `dist/ipcHandlers.js` | 258 | `localOnly` |
| `dialog:select-download-dir` | `dist/ipcHandlers.js` | 820 | `localOnly` |

#### `extensions` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `extensions:send-authorities` | `dist/ipcHandlers.js` | 458 | `ipcMain.handle` |

#### `ide` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `ide:is-installed` | `dist/ipcHandlers.js` | 862 | `localOnly` |

#### `logs` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `logs:electron` | `dist/ipcHandlers.js` | 445 | `localOnly` |

#### `mic` — 3 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `mic:get-access-status` | `dist/ipcHandlers.js` | 369 | `ipcMain.handle` |
| `mic:open-system-preferences` | `dist/ipcHandlers.js` | 415 | `ipcMain.handle` |
| `mic:request-access` | `dist/ipcHandlers.js` | 379 | `localOnly` |

#### `notification` — 2 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `notification:open-system-preferences` | `dist/ipcHandlers.js` | 315 | `ipcMain.handle` |
| `notification:send` | `dist/ipcHandlers.js` | 280 | `ipcMain.handle` |

#### `script-jail` — 3 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `script-jail:abort` | `dist/ipcHandlers.js` | 1173 | `localOnly` |
| `script-jail:run` | `dist/ipcHandlers.js` | 1170 | `localOnly` |
| `script-jail:warm` | `dist/ipcHandlers.js` | 1176 | `localOnly` |

#### `shell` — 2 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `shell:open-external` | `dist/ipcHandlers.js` | 685 | `ipcMain.handle` |
| `shell:reveal-in-file-picker` | `dist/ipcHandlers.js` | 698 | `localOnly` |

#### `ssh` — 13 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `ssh:choose-config-file` | `dist/remote/sshBridge.js` | 100 | `ipcMain.handle` |
| `ssh:choose-config-file` | `dist/remote/sshBridge.js` | 101 | `localOnly` |
| `ssh:connect` | `dist/remote/sshBridge.js` | 104 | `ipcMain.handle` |
| `ssh:connect` | `dist/remote/sshBridge.js` | 105 | `localOnly` |
| `ssh:forget-recent-host` | `dist/remote/sshBridge.js` | 96 | `ipcMain.handle` |
| `ssh:forget-recent-host` | `dist/remote/sshBridge.js` | 97 | `localOnly` |
| `ssh:get-state` | `dist/remote/sshBridge.js` | 81 | `ipcMain.handle` |
| `ssh:get-state` | `dist/remote/sshBridge.js` | 84 | `localOnly` |
| `ssh:list-hosts` | `dist/remote/sshBridge.js` | 88 | `ipcMain.handle` |
| `ssh:list-hosts` | `dist/remote/sshBridge.js` | 89 | `localOnly` |
| `ssh:open-local-window` | `dist/remote/sshBridge.js` | 146 | `ipcMain.handle` |
| `ssh:stop-server` | `dist/remote/sshBridge.js` | 141 | `ipcMain.handle` |
| `ssh:take-intent` | `dist/remote/sshBridge.js` | 137 | `ipcMain.handle` |

#### `storage` — 3 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `storage:get-items` | `dist/ipcHandlers.js` | 438 | `ipcMain.handle` |
| `storage:get-items-sync` | `dist/ipcHandlers.js` | 433 | `ipcMain.on` |
| `storage:update-items` | `dist/ipcHandlers.js` | 441 | `ipcMain.handle` |

#### `updater` — 4 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `updater:apply` | `dist/ipcHandlers.js` | 272 | `localOnly` |
| `updater:check-for-updates` | `dist/ipcHandlers.js` | 681 | `localOnly` |
| `updater:get-state` | `dist/ipcHandlers.js` | 276 | `localOnly` |
| `updater:quit-and-install` | `dist/ipcHandlers.js` | 275 | `localOnly` |

#### `wcv` — 22 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `wcv:acquire` | `dist/wcvIpcHandlers.js` | 426 | `registerHandle` |
| `wcv:capture-page` | `dist/wcvIpcHandlers.js` | 690 | `registerHandle` |
| `wcv:control` | `dist/wcvIpcHandlers.js` | 595 | `registerHandle` |
| `wcv:demote` | `dist/wcvIpcHandlers.js` | 556 | `registerHandle` |
| `wcv:dispose` | `dist/wcvIpcHandlers.js` | 693 | `registerHandle` |
| `wcv:elevate` | `dist/wcvIpcHandlers.js` | 548 | `registerHandle` |
| `wcv:find` | `dist/wcvIpcHandlers.js` | 560 | `registerHandle` |
| `wcv:focus-hub` | `dist/wcvIpcHandlers.js` | 577 | `registerHandle` |
| `wcv:hide` | `dist/wcvIpcHandlers.js` | 468 | `registerHandle` |
| `wcv:insert-text` | `dist/wcvIpcHandlers.js` | 671 | `registerHandle` |
| `wcv:navigate` | `dist/wcvIpcHandlers.js` | 589 | `registerHandle` |
| `wcv:send-key` | `dist/wcvIpcHandlers.js` | 665 | `registerHandle` |
| `wcv:send-mouse` | `dist/wcvIpcHandlers.js` | 659 | `registerHandle` |
| `wcv:set-agent-controlling` | `dist/wcvIpcHandlers.js` | 522 | `registerHandle` |
| `wcv:set-drag-over` | `dist/wcvIpcHandlers.js` | 552 | `registerHandle` |
| `wcv:set-overlay-active` | `dist/wcvIpcHandlers.js` | 540 | `registerHandle` |
| `wcv:set-pinned` | `dist/wcvIpcHandlers.js` | 518 | `registerHandle` |
| `wcv:set-portal-overlay-open` | `dist/wcvIpcHandlers.js` | 544 | `registerHandle` |
| `wcv:set-theme-color` | `dist/wcvIpcHandlers.js` | 507 | `registerHandle` |
| `wcv:set-viewport-size` | `dist/wcvIpcHandlers.js` | 677 | `registerHandle` |
| `wcv:show` | `dist/wcvIpcHandlers.js` | 444 | `registerHandle` |
| `wcv:stop-find` | `dist/wcvIpcHandlers.js` | 570 | `registerHandle` |

#### `webview` — 23 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `webview:cancel-download` | `dist/ipcHandlers.js` | 778 | `localOnly` |
| `webview:clear-network-requests` | `dist/ipcHandlers.js` | 1021 | `localOnly` |
| `webview:download-image` | `dist/ipcHandlers.js` | 800 | `localOnly` |
| `webview:execute-js-frame-isolated-world` | `dist/ipcHandlers.js` | 1163 | `localOnly` |
| `webview:execute-js-isolated-world` | `dist/ipcHandlers.js` | 958 | `localOnly` |
| `webview:get-memory-usage` | `dist/ipcHandlers.js` | 873 | `localOnly` |
| `webview:get-network-requests` | `dist/ipcHandlers.js` | 1012 | `localOnly` |
| `webview:handle-file-chooser` | `dist/ipcHandlers.js` | 1137 | `localOnly` |
| `webview:handle-javascript-dialog` | `dist/ipcHandlers.js` | 1076 | `localOnly` |
| `webview:list-frames` | `dist/ipcHandlers.js` | 1162 | `localOnly` |
| `webview:open-download` | `dist/ipcHandlers.js` | 764 | `localOnly` |
| `webview:resolve-download` | `dist/ipcHandlers.js` | 785 | `localOnly` |
| `webview:resolve-upload-files` | `dist/ipcHandlers.js` | 1154 | `localOnly` |
| `webview:set-agent-controlled` | `dist/ipcHandlers.js` | 729 | `localOnly` |
| `webview:set-dialog-policy` | `dist/ipcHandlers.js` | 1051 | `localOnly` |
| `webview:set-download-dir` | `dist/ipcHandlers.js` | 707 | `localOnly` |
| `webview:set-file-chooser-policy` | `dist/ipcHandlers.js` | 1130 | `localOnly` |
| `webview:set-input-files` | `dist/ipcHandlers.js` | 1147 | `localOnly` |
| `webview:show-download-in-folder` | `dist/ipcHandlers.js` | 771 | `localOnly` |
| `webview:webmcp-call-tool` | `dist/ipcHandlers.js` | 1046 | `localOnly` |
| `webview:webmcp-cancel-tool-call` | `dist/ipcHandlers.js` | 1050 | `localOnly` |
| `webview:webmcp-list-tools` | `dist/ipcHandlers.js` | 1045 | `localOnly` |
| `webview:webmcp-set-enabled` | `dist/ipcHandlers.js` | 1038 | `localOnly` |

#### `window` — 12 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `window:close` | `dist/ipcHandlers.js` | 532 | `ipcMain.handle` |
| `window:close-context-menu` | `dist/ipcHandlers.js` | 626 | `ipcMain.handle` |
| `window:is-maximized` | `dist/ipcHandlers.js` | 528 | `ipcMain.handle` |
| `window:maximize` | `dist/ipcHandlers.js` | 516 | `ipcMain.handle` |
| `window:minimize` | `dist/ipcHandlers.js` | 510 | `ipcMain.handle` |
| `window:reset-zoom` | `dist/ipcHandlers.js` | 647 | `ipcMain.handle` |
| `window:set-title-bar-overlay` | `dist/ipcHandlers.js` | 484 | `ipcMain.handle` |
| `window:show-context-menu` | `dist/ipcHandlers.js` | 586 | `ipcMain.handle` |
| `window:toggle-devtools` | `dist/ipcHandlers.js` | 538 | `ipcMain.handle` |
| `window:unmaximize` | `dist/ipcHandlers.js` | 522 | `ipcMain.handle` |
| `window:zoom-in` | `dist/ipcHandlers.js` | 645 | `ipcMain.handle` |
| `window:zoom-out` | `dist/ipcHandlers.js` | 646 | `ipcMain.handle` |

#### `wizard` — 1 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `wizard:complete` | `dist/ideInstall/wizard.js` | 100 | `ipcMain.handle` |

#### `wsl` — 2 canali

| canale | file | riga | registrazione |
|---|---|---|---|
| `wsl:connect` | `dist/ipcHandlers.js` | 949 | `localOnly` |
| `wsl:get-state` | `dist/ipcHandlers.js` | 931 | `localOnly` |

## Aree del codice per dimensione

| Area | dimensione | contenuto |
|---|---|---|
| `dist/remote/` | 484 KB | SSH, transport, sign-in, host di config |
| `dist/computerActuator/` | 424 KB | esecuzione azioni sul computer |
| `dist/computer/` | 296 KB | permessi, anteprima, helper desktop |
| `dist/desktopHost/` | 220 KB | host desktop |
| `dist/browserStream/` | 160 KB | cattura e streaming del browser |
| `dist/wcv*` | 260 KB | registry e z-order (controllo browser) |
| `dist/ideInstall/` | — | installazione della IDE |
| `dist/vendor/`, `dist/proto/` | 168 KB | codice di terzi e protobuf |

## Ignoti dichiarati

- Copertura dell'analisi statica: **parziale**. 38 sorgenti che caricano Electron non sono state
  esaminate del tutto; 143 sorgenti hanno semantica non risolta.
- Accoppiamento chiamata renderer → handler: **ambiguo per 149 trasmissioni su 150**, perché più
  handler candidati condividono il canale o l'identità è dinamica. Non affermo quale handler serve
  quale chiamata.
- 31 operazioni IPC con canale espresso in modo dinamico: valore ignoto.
- Nessuna esecuzione: raggiungibilità a runtime, registrazione effettiva dei protocolli e permessi
  non sono provati. Il parsing è inerte.
- Analisi fatta con `semantic_analysis: structure-only`: nessun grafo semantico, 2.000 record
  semantici non trattenuti sono dichiarati ignoti.
- Le 50 source map presenti sono solo di `builder-util-runtime` in `node_modules`, non del codice
  dell'app.

## Dove sta l'estrazione

`~/.cache/rea-antigravity/out/` (24 MB). L'asar originale in `/opt/Antigravity/resources/app.asar`
non è stato modificato.
