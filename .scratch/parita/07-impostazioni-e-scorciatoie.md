# Ondata 7: finestra delle impostazioni, scorciatoie, ricerca, disposizione semplice

## Obiettivo
Le impostazioni stanno in una finestra 886x720 con raggio 24: a sinistra ricerca e indice, a destra i gruppi in card con righe divise. Ci sono la pagina delle scorciatoie, la ricerca delle conversazioni con Ctrl+K e la palette dei comandi con Ctrl+Shift+P. C'è la scelta fra disposizione completa e disposizione semplice.

## File da toccare
- un componente nuovo `src/renderer/src/command-center/components/SettingsDialog.tsx`
- `src/renderer/src/command-center/components/KeplerLeftSidebar.tsx` (l'elenco delle impostazioni a `:943` diventa l'indice della finestra)
- `src/renderer/src/command-center/components/CommandPalette.tsx`
- `src/renderer/src/command-center/CommandCenterApp.tsx` (scorciatoie a `:293`)
- `src/renderer/src/command-center/views/ThemeStudioView.tsx`, `views/BenchView.tsx`, `views/GovernorView.tsx` (si aprono dentro la finestra)
- `src/renderer/src/command-center/commandCenter.css`

## Cosa fare
1. Indice: Generale, Applicazione, Aspetto, Scorciatoie, Notifiche, Modelli e banco, Browser, poi un elemento per ogni progetto. Ricerca che filtra le righe di tutte le pagine.
2. Generale: disposizione (completa o semplice, due card), livello dei permessi predefinito, regole degli strumenti e della rete (aprono le viste di oggi), messaggi in coda o subito, tasto di invio.
3. Aspetto: tema (lo studio dei temi di oggi), contrasto normale o forte, dimensione del testo 13-16 px, dettaglio dei passi normale o completo.
4. Modelli e banco: la vista del banco di oggi più l'uso degli abbonamenti, se il server lo conosce; altrimenti la scritta «Uso non disponibile».
5. Scorciatoie: tabella delle scorciatoie divisa in Navigazione, Conversazione, Disposizione. Ctrl+K ricerca conversazioni, Ctrl+Shift+P palette, Ctrl+N nuova conversazione, Ctrl+B barra laterale, Ctrl+Shift+B pannello, Ctrl+J terminale, Ctrl+, impostazioni, Ctrl+L focus sul compositore, Ctrl+W chiudi scheda, Alt+Su e Alt+Giù conversazione precedente e seguente.
6. Disposizione semplice: nasconde ramo e worktree, riquadro dei file cambiati e gruppi di passi; mostra il progresso in una riga. Tutto il resto funziona uguale.
7. Le impostazioni si salvano con le rotte che esistono; nessun archivio nuovo.

## Criteri verificabili
- P7-1: a 1440x900 la finestra misura 886x720 (±8) e si chiude con Esc ridando il focus.
- P7-2: la ricerca «tema» mostra la riga del tema e nient'altro.
- P7-3: test di ogni scorciatoia del punto 5 (una prova per tasto).
- P7-4: test che la disposizione semplice nasconde il menu del ramo e lascia il compositore funzionante.
- P7-5: ogni vista che oggi si apriva dall'elenco delle impostazioni si apre dalla finestra. Elenco nell'esito.
