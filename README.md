# Distribuirani sistem za skladištenje i analizu potrošnje električne energije u zgradama primenom HDFS-a

Cilj projekta je poređenje dnevne i mesečne potrošnje dve zgrade na osnovu satnih merenja iz skupa [BDG2](https://github.com/buds-lab/building-data-genome-project-2).

U prikazu **Datoteke** korisnik učitava CSV u HDFS preko Spring Boot API-ja i Hadoop Java klijenta 3.4.1. U prikazu **Analiza potrošnje** bira dve zgrade i period. Spark SQL 3.5.10 čita podatke iz HDFS-a, a React prikazuje dnevne ili mesečne zbirove na interaktivnom grafikonu pomoću biblioteke Recharts 3.11.3.

## Pokretanje na Windowsu

Za HDFS pokreni Docker Desktop u režimu Linux kontejnera sa WSL 2. Provereno sa Docker Desktop 4.103.0, Engine 29.10.2 i Compose 5.8.1. Za aplikacije su potrebni JDK 17 sa podešenom promenljivom `JAVA_HOME` i Node.js 22.18.0 sa npm 10.9.3. Maven Wrapper preuzima Maven 3.9.16 pri prvom pokretanju. Za prvo preuzimanje zavisnosti i Docker slike potreban je internet.

Za novi klon u PowerShell-u pokreni

```powershell
git clone https://github.com/UROSM0/Big_data_projekat.git
Set-Location Big_data_projekat
```

Ako već imaš lokalni projekat, počni u njegovom korenskom folderu.

### Pokretanje backenda i HDFS-a

Zaustavi lokalnu instancu iz IntelliJ-a ako koristi port 8080. U PowerShell-u iz korena projekta pokreni

```powershell
Push-Location backend
.\mvnw.cmd clean verify
Pop-Location
docker compose --profile app up -d --build --wait --wait-timeout 180
docker compose --profile app ps
```

Nastavi sa Docker komandom tek kada Maven prijavi BUILD SUCCESS. Posle promene Java koda ponovi build i Compose komandu. IntelliJ koristi za uređivanje i testove. Backend se izvršava u kontejneru kako bi video imena svih HDFS čvorova. Profil `app` dodaje backend sa limitom od 3 GiB i dva CPU jezgra. JVM koristi najviše 1536 MiB za heap. Za pauzu celog sistema koristi `docker compose --profile app stop`, za nastavak `docker compose --profile app up -d --wait`.

### Provera API-ja bez frontenda

Iz korena projekta pokreni sledeće komande. Za drugi POST prvo [pripremi BDG2 podskup](#priprema-podataka-bdg2).

```powershell
$api = 'http://127.0.0.1:8080/api/datasets'
curl.exe -i -F "file=@data/sample/test-energy.csv;type=text/csv" $api
curl.exe -i -F "file=@data/processed/bdg2-bear-50.csv;type=text/csv" $api
Invoke-RestMethod $api | Format-Table
Invoke-RestMethod "$api/test-energy.csv/buildings"
(Invoke-RestMethod "$api/bdg2-bear-50.csv/buildings").Count
docker compose exec -T namenode hdfs dfs -ls /energy/datasets
docker compose exec -T namenode hdfs fsck /energy/datasets -files -blocks -locations
```

U Postman-u za POST izaberi Body → form-data, ključ `file`, tip File i priloži CSV. Za GET zahteve možeš koristiti i pregledač.

| Zahtev | Rezultat |
|---|---|
| `POST /api/datasets` | HTTP 201 i metapodaci sačuvane datoteke |
| `GET /api/datasets` | Lista od najnovije do najstarije, sa poljima `id`, `name`, `sizeBytes` i `uploadedAt` (UTC) |
| `GET /api/datasets/{id}/buildings` | ID-jevi iz zaglavlja izvornim redosledom, 2 za testni i 50 za BDG2 primer |

Identifikator je naziv fajla sa ekstenzijom. Osnovni naziv počinje slovom ili cifrom, ima do 120 znakova i dopušta engleska slova, cifre, crticu i donju crtu. Isto ime vraća 409 bez prepisivanja. Isti sadržaj pod drugim imenom je zasebna datoteka. Neispravan unos vraća 400, nepoznat fajl 404, prekoračenje veličine 413, a greška pristupa HDFS-u 503.

Prihvata se UTF-8 CSV do 32 MiB, sa zarezom, bez navodnika, do 65.536 znakova po redu. Zaglavlje čine `timestamp` i 2–2.000 jedinstvenih ID-jeva do 100 znakova (engleska slova, cifre, donja crta i crtica). Svaki red mora imati isti broj polja i ispravnu oznaku punog sata. Prazna i neispravna očitavanja i duplikati ostaju za obradu u Spark-u. Za učitavanje koristi pripremljeni podskup jer je originalni BDG2 veći od limita.

Spring privremeno smešta multipart sadržaj na disk. Backend proverava CSV red po red, pa prenosi izvorne bajtove u privremeni HDFS fajl. Tek posle uspešnog zatvaranja preimenuje ga u konačan naziv. Direktorijum `/energy/datasets` podešava se kroz `app.hdfs.directory`. Za pregled otvori [NameNode](http://127.0.0.1:9870) i izaberi Utilities → Browse the file system.

### Spark analiza preko REST API-ja

Posle učitavanja pozovi `GET /api/datasets/{id}/consumption`. Ako su datoteke već na listi, preskoči ponovni POST. Prvi zahtev pokreće Spark sesiju pa može trajati duže od narednih.

```powershell
$api = 'http://127.0.0.1:8080/api/datasets'
$sample = "$api/test-energy.csv/consumption?buildingA=Zgrada_A&buildingB=Zgrada_B&start=2016-01-30&end=2016-02-02"
Invoke-RestMethod "$sample&aggregation=daily" | ConvertTo-Json -Depth 5
Invoke-RestMethod "$sample&aggregation=monthly" | ConvertTo-Json -Depth 5
$real = "$api/bdg2-bear-50.csv/consumption?buildingA=Bear_public_Orville&buildingB=Bear_education_Lidia&start=2016-01-01&end=2017-12-31"
Invoke-RestMethod "$real&aggregation=monthly" | ConvertTo-Json -Depth 5
```

Obavezni su različiti ID-jevi `buildingA` i `buildingB` iz zaglavlja, datumi `start` i `end` u formatu `yyyy-MM-dd` i `aggregation=daily` ili `aggregation=monthly`. Oba datuma su uključena. Jedan zahtev može obuhvatiti od 1 do 731 dana, dovoljno za ceo skup. Datumi van pokrivenosti CSV-a daju periode bez merenja.

Rezultat je rastući niz perioda. Prvi element testnog dnevnog upita pokazuje nultu potrošnju za A i odsustvo podataka za B.

```json
{
  "period": "2016-01-30",
  "expectedHours": 24,
  "first": {"building": "Zgrada_A", "kWh": 0, "validHours": 1, "incomplete": true},
  "second": {"building": "Zgrada_B", "kWh": null, "validHours": 0, "incomplete": true}
}
```

Za mesečni prikaz oznaka je `yyyy-MM`. Broj očekivanih sati i zbir odnose se samo na dane u preseku meseca i traženog raspona. API vraća 400 za neispravne parametre, 404 za nepostojeći CSV, 429 ako je analiza već u toku, 503 za neuspešan pristup zaglavlju na HDFS-u i 500 za grešku tokom Spark obrade.

### Ponovljiva provera analize

Maven testovi proveravaju validaciju i formiranje vremenske serije bez pokretanja klastera. Za proveru stvarnog toka pokreni sledeću komandu iz korena projekta dok radi profil `app`. Oba CSV-a moraju biti učitana pod izvornim imenima, a BDG2 podskup mora biti i u lokalnom direktorijumu `data/processed`.

```powershell
node scripts/check-consumption.mjs
```

Skripta poredi API sa `data/sample/expected.csv`, proverava prazan dan i šest pogrešnih zahteva. Zatim nezavisno čita lokalni BDG2 red po red i računa zbirove za prve dve zgrade. Za 731 dan i 24 meseca proverava redosled, identifikatore, očekivane i validne sate, nepotpunost i kWh uz apsolutnu toleranciju od 0,0000001 kWh. Poređenje koristi lokalni referentni CSV samo u skripti. Backend učitava merenja iz HDFS-a.

### Zasebna provera HDFS-a bez backenda

Sve komande pokreni iz foldera sa datotekom `compose.yaml`. Bash skripte se izvršavaju unutar kontejnera.

```powershell
docker compose up -d --build --wait --wait-timeout 150
docker compose ps
docker compose exec -T namenode timeout 210 bash check.sh
```

Na [NameNode stranici](http://127.0.0.1:9870/dfshealth.html#tab-datanode) pogledaj karticu **Datanodes**. Očekuju se tri aktivna čvora. U meniju **Utilities → Browse the file system** otvori `/checks/phase2`. Za čitanje sadržaja koristi komande ispod jer su DataNode adrese dostupne samo unutar Docker mreže.

Skripta čeka izlazak iz bezbednog režima i registraciju tri čvora. Svakim pokretanjem zamenjuje samo sintetičku datoteku `/checks/phase2/probe.csv`. Upoređuje SHA-256 lokalnog i pročitanog sadržaja, zatim proverava broj živih replika pomoću `fsck`. Očekivani rezultat je `Live_repl=3` i završna poruka `OK`. Fajl ima 58 bajtova, a `du` za tri kopije prijavljuje 174 bajta bez dodatnih troškova sistema datoteka.

Za pojedinačne provere koristi

```powershell
docker compose exec -T namenode hdfs dfsadmin -report -live
docker compose exec -T namenode hdfs dfs -cat /checks/phase2/probe.csv
docker compose exec -T namenode hdfs fsck /checks/phase2/probe.csv -files -blocks -locations
```

### Trajnost podataka i zaustavljanje

Docker Desktop čuva imenovane volumene u svom Linux skladištu. `energy-hdfs_metadata` sadrži NameNode metapodatke u `/data/name`, a `energy-hdfs_blocks1`, `energy-hdfs_blocks2` i `energy-hdfs_blocks3` čuvaju blokove odgovarajućih čvorova u `/data/blocks`. NameNode se formatira samo na praznom volumenu.

Za proveru trajnosti posle prvog upisa ukloni kontejnere, ponovo ih pokreni i pročitaj postojeći fajl iz zasebnog Hadoop klijenta bez novog upisa.

```powershell
docker compose down
docker compose up -d --wait --wait-timeout 150
docker run --rm --network energy-hdfs_default --entrypoint timeout energy-hadoop:3.4.1 210 bash check.sh verify
```

Za pauzu koristi `docker compose stop`, a za nastavak `docker compose up -d --wait`. **Opcija `docker compose down -v` briše i podatke klastera.** U slučaju greške proveri `docker compose logs --tail 50`.

### Mreža i resursi

Slika je zasnovana na Apache Hadoop 3.4.1. Svaki od četiri kontejnera ima limit od 1 GiB i jednog CPU jezgra. NameNode prima zahteve na `hdfs://namenode:8020`, a klijenti pristupaju blokovima preko imena `datanode1`, `datanode2` i `datanode3` na portu 9866 u mreži `energy-hdfs_default`. Windowsu je izložen samo lokalni veb-interfejs na portu 9870. Klaster je namenjen razvoju na jednom računaru. Otkaz laptopa zaustavlja sve čvorove.

### Pokretanje frontenda

Otvori folder `frontend` u VS Code-u. Sledeće komande polaze iz korena repozitorijuma.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
npm.cmd run dev
```

Otvori [Datoteke](http://127.0.0.1:5173/#datoteke). Vite prosleđuje zahteve sa putanje `/api` na port 8080. Pokreni profil `app` pre provere. Zaustavi Vite pomoću `Ctrl+C` u njegovom terminalu.

1. Klikni na **Izaberi CSV** ili prevuci [test-upload.csv](data/sample/test-upload.csv) na označeno polje. To je sintetički primer sa tri zgrade i četiri satna reda na prelazu između januara i februara 2016.
2. Proveri naziv i veličinu. Klikni na **Učitaj u HDFS**. Pregledač šalje fajl kao multipart bez parsiranja satnih vrednosti. Posle uspešnog upisa lista se automatski osvežava.
3. Tabela prikazuje naziv, logičku veličinu bez replika i vreme učitavanja u lokalnoj zoni pregledača. Oznaka „HDFS povezan“ znači da je poslednji zahtev za listu uspeo. Dugme **Osveži** ponavlja proveru.
4. Klikni na naziv ili **Analiza**. Aplikacija dobija identifikatore iz zaglavlja. Ako izabereš zgradu koja je već u drugom polju, zgrade zamene mesta. Vrati se preko **Datoteke**.
5. Ponovno slanje istog naziva prikazuje grešku i čuva postojeću datoteku. Za ponavljanje demonstracije uspešnog upisa koristi kopiju sa novim nazivom, na primer `demo-01.csv`.

### Prvi grafikon u pregledaču

1. U prikazu [Datoteke](http://127.0.0.1:5173/#datoteke) učitaj [test-energy.csv](data/sample/test-energy.csv) ako već nije na listi. Klikni na **Analiza** u njegovom redu.
2. Ostavi `Zgrada_A` i `Zgrada_B`, period od 30. januara do 2. februara 2016. i **Dnevni** prikaz. Klikni na **Uporedi**. Oba datuma ulaze u obračun. Pri prvom zahtevu sačekaj pokretanje Spark sesije.
3. Pređi mišem preko 30. januara. Za A treba da vidiš 0 kWh iz jednog očitavanja, za B „Nema podataka“. Prazan kružić označava nepotpun zbir, pun kružić kompletan period. Linija se prekida gde nedostaju sva merenja. Kod dužih serija grafikon izostavlja većinu punih kružića radi preglednosti.
4. Izaberi **Mesečni** i ponovo klikni **Uporedi**. Otvori **Vrednosti po mesecima** ispod grafikona. Januar ima 4 i 10 kWh, februar 29 i 300 kWh. Svaki mesec obuhvata samo dva izabrana dana, odnosno 48 mogućih sati. Legenda iznad grafikona sabira prikazane vrednosti za ceo raspon i prikazuje broj validnih sati. Nepotpuni zbirovi mogu otežati poređenje.
5. Za stvarne podatke izaberi `bdg2-bear-50.csv`, prve dve zgrade i **Mesečni** prikaz od 1. januara 2016. do 31. decembra 2017. Klikni **Uporedi**. Dobijaš 24 meseca. Za januar 2016. očekuj 21.273,5397 i 9.990,5663 kWh. Dnevni prikaz istog raspona sadrži 731 dan.

Početni datumi za `test-energy.csv` i `test-upload.csv` pokrivaju testni prelaz meseca. Za ostale nazive forma predlaže ceo period BDG2. Za sopstveni CSV izaberi odgovarajuće datume. Promena parametara uklanja stari rezultat dok ponovo ne klikneš **Uporedi**.

## Eksperiment dostupnosti HDFS-a

Cilj je proveriti da li klijent može da pročita identičan sadržaj dok je jedan od čvorova sa replikom zaustavljen. Potrebni su Docker Desktop, PowerShell 7.3 ili noviji (`pwsh`) i slobodan port 9870. Backend i frontend mogu biti ugašeni. Iz korena projekta pokreni

```powershell
docker compose up -d --build --wait --wait-timeout 150
pwsh -NoProfile -File .\scripts\replication-test.ps1
```

Ako klaster već radi, dovoljna je druga komanda. Pokreći po jedan test. Sačekaj završnu poruku **OK**. Skripta obnavlja samo `/checks/phase8/rf1.bin` i `/checks/phase8/rf3.bin`. Putanje korisničkih CSV datoteka u `/energy/datasets` ostaju odvojene. Za vreme testa jedan DataNode privremeno nije dostupan celom klasteru.

### Postupak za odbranu

1. Skripta proverava Docker zdravlje, registraciju i sveže javljanje sva tri čvora preko NameNode JMX interfejsa. Čeka da NameNode izađe iz bezbednog režima.
2. Za obe datoteke generiše isti niz od 1 MiB nultih bajtova. Svaka ima jedan blok. Pomoću `-setrep -w` čeka replikaciju, a sa `-du` meri logičku veličinu i broj bajtova sa replikama.
3. Iz `fsck -files -blocks -locations` proverava broj živih replika i povezuje adrese blokova sa imenima kontejnera preko JMX-a. Upoređuje SHA-256 sadržaja pročitanog iz obe datoteke sa izvornim sadržajem.
4. Zaustavlja jedan od potvrđenih vlasnika RF=3 bloka, pri čemu čvor sa jedinom RF=1 kopijom ostaje aktivan. Novi poziv `hdfs dfs -cat` čita RF=3 datoteku iz HDFS-a i prosleđuje bajtove u `sha256sum`. Dva ispisa `exited` potvrđuju da je kontejner zaustavljen pre i posle ovog čitanja. NameNode može još neko vreme prikazivati stari status čvora dok čeka sledeće javljanje.
5. Blok `finally` pokreće isti kontejner čak i pri grešci čitanja. Skripta ponovo proverava zdravlje, javljanje i tri žive replike. Provera spremnosti klastera ima rok od 120 sekundi, a svaka komanda u NameNode kontejneru do 90 sekundi.

### Izmereni rezultati

U prvom pokretanju izmerene su sledeće veličine i lokacije.

| Datoteka | Faktor | Logička veličina | Sa replikama | Lokacije |
|---|---:|---:|---:|---|
| rf1.bin | 1 | 1.048.576 B | 1.048.576 B | datanode3 |
| rf3.bin | 3 | 1.048.576 B | 3.145.728 B | datanode1, datanode2, datanode3 |

HDFS je za RF=3 prijavio tri puta više prostora za sadržaj. Ova mera ne uključuje sve režijske troškove Docker volumena i sistema datoteka. Zaustavljen je `datanode1`, na kome je bila replika bloka `blk_1073741830`. RF=3 datoteka je ostala čitljiva. Pre i tokom prekida dobijen je isti SHA-256.

```text
30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58
```

U drugom pokretanju jedina RF=1 kopija bila je na `datanode1`. Skripta je zaustavila `datanode2` sa replikom bloka `blk_1073741832`. Čitanje je ponovo uspelo sa istim SHA-256. U oba pokretanja nakon povratka čvora potvrđene su sve tri replike.

ID bloka, adrese i izbor čvora mogu se promeniti između pokretanja. RF=1 služi za poređenje prostora. Test ne meri dostupnost RF=1 nakon gubitka njegove jedine replike. Simulira se prekid jednog DataNode procesa na istom fizičkom računaru. Otkaz računara ili jedinog NameNode-a prekida rad sistema.

Ako se terminal prinudno zatvori ili se Docker ugasi tokom testa, pokreni Docker Desktop i proveri oporavak iz korena projekta.

```powershell
docker compose up -d --wait --wait-timeout 150
docker compose ps
docker compose exec -T namenode hdfs dfsadmin -report -live
docker compose exec -T namenode hdfs fsck /checks/phase8/rf3.bin -files -blocks -locations
```

## Priprema podataka BDG2

Iz korena projekta u PowerShell-u pokreni sledeće komande. Potrebni su Node.js 22 i `curl.exe`. Dodatni npm paketi, Python i pokrenut Docker nisu potrebni.

```powershell
pwsh -NoProfile -File .\scripts\prepare-dataset.ps1
Get-FileHash .\data\processed\bdg2-bear-50.csv -Algorithm SHA256
node .\scripts\check-sample.mjs
```

Ako koristiš ugrađeni Windows PowerShell 5.1, umesto `pwsh` koristi `powershell.exe`. Priprema preuzima oko 175 MB preko Git LFS servisa. Skripta proverava SHA-256 oba fajla prema izvornim LFS pokazivačima. Pri ponovnom pokretanju koristi već preuzete fajlove i prekida rad ako se njihov sadržaj razlikuje od očekivanog. Uspešna priprema zamenjuje lokalni izlazni CSV.

### Izvor i izbor zgrada

Koristimo BUDS Lab [izvorna merenja električne energije](https://github.com/buds-lab/building-data-genome-project-2/blob/9b97ccbe90096aff42ed4fd6493bf7ae692d7118/data/meters/raw/electricity.csv) i [metapodatke](https://github.com/buds-lab/building-data-genome-project-2/blob/9b97ccbe90096aff42ed4fd6493bf7ae692d7118/data/metadata/metadata.csv) iz iste revizije. Autori skupa opisuju lokalno vreme i jedinice u radu [Miller i saradnici, Scientific Data 7, 368 (2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7591488/).

1. Skripta u `data/raw` smešta `electricity.csv` i `metadata.csv`. Izvorni CSV ima kolonu `timestamp` i 1.578 kolona zgrada.
2. Iz metapodataka bira zgrade sa `site_id=Bear`, `timezone=US/Pacific` i `electricity=Yes`. Uzima prvih 50 odgovarajućih identifikatora po redosledu kolona izvornog CSV-a. Tako sve zgrade imaju isti lokalni kalendar. Izbor predstavlja jednu lokaciju i ne pokriva sve lokacije BDG2.
3. Node.js čita red po red i proverava broj polja i neprekinut redosled sati od `2016-01-01 00:00:00` do `2017-12-31 23:00:00`. Neočekivan, ponovljen ili preskočen sat u ovom zaključanom izvoru prekida pripremu.
4. U `data/processed/bdg2-bear-50.csv` čuva vremensku oznaku i 50 kolona bez promene vrednosti. Oba direktorijuma su isključena iz Git-a. Biraj ovaj CSV za buduće učitavanje u HDFS.

Satna vrednost predstavlja energiju u kWh. Oznaka `yyyy-MM-dd HH:mm:ss` predstavlja lokalni sat zgrade bez UTC pomaka. Koristimo datum zapisan u CSV-u i 24 satne oznake po danu iz objavljene matrice. Nema konverzije prema vremenskoj zoni računara ni dodatnog pomeranja pri promeni letnjeg vremena.

| Rezultat pripreme | Broj |
|---|---:|
| Satni redovi bez zaglavlja | 17.544 |
| Moguća očitavanja | 877.200 |
| Validna očitavanja | 850.608 |
| Od toga nule | 30 |
| Prazna polja | 26.592 |
| Ostale neispravne vrednosti | 0 |

Očekivani SHA-256 podskupa sa LF krajevima redova je `2F104EA2362D69597CE86A5254F78E5F1A32C2D3346BC34F7842417344E80479`.

## Sintetički primer i referentni rezultati

[Testni CSV](data/sample/test-energy.csv) je ručno konstruisan za proveru Spark obrade. [Očekivani rezultati](data/sample/expected.csv) važe za **30. januar – 2. februar 2016. uključivo**. Poslednji red od 3. februara proverava gornju granicu. Komanda `node scripts/check-sample.mjs` nezavisno izračunava rezultate malog primera i poredi ih sa očekivanim.

Prazne, nenumeričke i negativne vrednosti izostavljamo. Nula je validna. Za svaku zgradu i sat posmatramo različite validne numeričke vrednosti. Jednu vrednost računamo jednom čak i kada se ponavlja. Ako postoje različite validne vrednosti, izostavljamo sporni sat samo za tu zgradu. Na primer, 31. januara u 04 h vrednosti 6 i 7 za A su konflikt, a dve dvojke za B daju 2 kWh ukupno.

| Period | Očekivani sati | A kWh | A sati | B kWh | B sati |
|---|---:|---:|---:|---:|---:|
| 30. januar | 24 | 0 | 1 | — | 0 |
| 31. januar | 24 | 4 | 2 | 10 | 5 |
| 1. februar | 24 | 24 | 24 | 300 | 24 |
| 2. februar | 24 | 5 | 2 | — | 0 |
| Januar, izabrani dani | 48 | 4 | 3 | 10 | 5 |
| Februar, izabrani dani | 48 | 29 | 26 | 300 | 24 |

Manje validnih sati od očekivanog znači nepotpun period. Crta označava odsustvo očitavanja, odnosno `null` u API odgovoru. Mesečni zbir uključuje samo izabrane dane.

### Nezavisna provera u Excelu

1. Preko **Data → From Text/CSV** uvezi testni CSV. Izaberi zarez za razdvajanje kolona. U Power Query zadrži vremensku oznaku kao tekst, a za B i C koristi decimalni broj uz lokalitet English (United States) zbog decimalne tačke. Zameni greške sa `null`. Učitaj u A1 sa zaglavljem u prvom redu.
2. U radnoj kopiji isprazni B4 i C4 zbog ponovljenog sata, B8 i B9 zbog konflikta i C9 zbog identične vrednosti. Sačuvaj redove na mestu. Ako si učitao originalne tekstualne greške, isprazni i B7 i C35.
3. Za 31. januar proveri `=SUM(B3:B9)` i `=COUNT(B3:B9)`, pa ponovi za C. Za januar u izabranom periodu koristi redove 2–9, za 1. februar 10–33, za 2. februar 34–35 i za izabrani deo februara 10–35. Ako je COUNT nula, prikaži prazno polje čak i kada SUM daje nulu. Red 36 je van perioda.
4. Za stvarnu proveru uvezi podskup na isti način. Kolone B i C su `Bear_public_Orville` i `Bear_education_Lidia`. Za 1. januar 2016. saberi redove 2–25, a za 2. januar 26–49. Zaokruženo na četiri decimale očekuj 300,5108 i 189,5000 kWh prvog dana, zatim 302,5000 i 198,2500 kWh drugog dana. Svaka grupa ima 24 očitavanja.

## Arhitektura obrade

NameNode upravlja metapodacima, a tri DataNode kontejnera čuvaju replike blokova. Spark SQL radi u JVM-u Spring Boot aplikacije sa dve lokalne niti (`local[2]`). Jedna sesija se kreira pri prvoj analizi i deli između zahteva do gašenja aplikacije. Zbog ograničenja memorije istovremeno se izvršava jedna analiza.

1. Backend proverava parametre i čita zaglavlje preko Hadoop API-ja. Spark dobija punu putanju, na primer `hdfs://namenode:8020/energy/datasets/bdg2-bear-50.csv`.
2. Spark čita CSV kao tekst, poredi prvih deset znakova vremenske oznake sa datumima i preoblikuje izabrane kolone u redove po zgradi pomoću `explode`. Ne konvertuje lokalne sate u vremensku zonu računara.
3. Nakon uklanjanja okolnih razmaka prihvata nenegativne decimalne vrednosti sa najviše 12 cifara pre tačke i do 20 posle nje. Za svaku zgradu i sat zadržava jednu vrednost ako su minimum i maksimum jednaki.
4. Spark grupiše preostale sate po zgradi i danu ili mesecu, sabira kWh i broji sate. Samo agregati prelaze u Java listu. Backend dodaje prazne periode i označava nepotpune rezultate.
