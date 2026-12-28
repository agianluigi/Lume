# LUME

Baseline locale per sviluppo e test. Il codice in src comprende simulatore,
analisi e integrazioni. dashboard contiene server e interfaccia. tests
contiene anche prove di integrazione. scripts include il runner del manifest.

## Primo avvio offline

Usare Bun 1.4.4 dalla radice della copia, senza servizi o credenziali.
Per verificare simulatore storico e calcoli con dati sintetici basta eseguire

    bun --no-env-file test ./tests/benchmark.test.ts ./tests/leverage-plan.test.ts

Queste prove non richiedono config.json. Il benchmark confronta la strategia
con un paniere equiponderato e, quando disponibile, con il paniere limitato
dal tetto di esposizione. La valorizzazione finale usa il bid.

## Sviluppo

config.example.json illustra parametri inventati per simulazione. Solo se
un test isolato richiede un file, copiarlo in config.local.json ignorato da Git.
Verificare prima gli accessi esterni di ogni altro comando. La CLI, la dashboard
e la suite completa possono avviare processi o interagire con servizi.
La copia non include runtime, configurazione operativa, stato o launcher Windows.

Lavorare su un ramo dedicato. Per nuovi file aggiungere singole eccezioni
in .gitignore dopo la revisione. Controllare git status e git diff --cached
prima del commit. Non inserire dati personali, credenziali, ordini o database.
