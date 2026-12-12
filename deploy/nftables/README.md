# Firewall di input (K-1)

Il PC non ha un firewall vivo: `nftables.service` è spento e `/etc/nftables.conf` non viene applicato.
Il file che c'è è una policy drop con solo ssh e icmp, e accenderlo così com'è taglierebbe Tailscale e
Docker. Per questo la guardia vive in una **tabella separata**, `inet kepler_guard`: si applica, si
prova e si cancella senza toccare le regole di ufw e di Docker.

## Cosa tiene e cosa butta

| tiene | perché |
| --- | --- |
| `lo` | il desktop parla con il suo worker su 127.0.0.1 |
| `tailscale0` | canale di gestione: tagliarlo vuol dire perdere la macchina |
| `ct state established,related` | risposte al traffico in uscita |
| DHCP v4/v6 e ICMPv6 ND | senza, la macchina perde indirizzo o i neighbor IPv6 |
| `docker0`, `br-*` | container che raggiungono una porta pubblicata da Docker |
| `tcp/22` | percorso dell'operatore; si toglie per tenere SSH solo sulla tailnet |
| `udp/41641` | connessioni dirette di Tailscale, altrimenti tutto passa dal relay |

Tutto il resto in ingresso è scartato e contato, compreso AnyDesk sulla 7070 dall'internet e dalla LAN.
CUPS (631), mDNS (5353), samba e VNC non sono aperti: si scommentano solo se servono.

## Come si chiude

Da una sessione SSH o dalla tailnet, non da una console locale:

```bash
sudo ./scripts/chiudi-k1.sh
```

Lo script controlla la sintassi con `nft -c` prima di applicare, mostra le porte in ascolto, applica la
tabella e lascia **180 secondi** per confermare che la macchina risponda. Se la sessione cade o la
risposta non arriva, cancella la tabella da solo: la macchina torna com'era. Confermando, installa
`/etc/nftables/kepler-guard.nft` e l'unità `kepler-guard.service`, che riapplica il file a ogni avvio.

Per tornare indietro: `sudo ./scripts/chiudi-k1.sh --revert`.

## Cosa è stato provato, e cosa no

Provato in un network namespace privato (`unshare -rn`): la tabella si carica, `nft list table` la
mostra e il loopback continua a funzionare.

Non provato: il traffico da internet e dalla LAN, perché su questa macchina non c'è una seconda
interfaccia. La prova vera è la conferma dopo l'applicazione, ed è per questo che lo script si annulla
da solo.

K-1 resta **aperto** finché l'owner non lancia lo script e conferma.
