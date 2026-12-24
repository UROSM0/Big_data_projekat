# Distribuirani sistem za skladištenje i analizu potrošnje električne energije u zgradama primenom HDFS-a

Cilj projekta je poređenje dnevne i mesečne potrošnje dve zgrade na osnovu satnih merenja iz skupa [BDG2](https://github.com/buds-lab/building-data-genome-project-2).

**Faza 3** dodaje pripremu podataka i referentne rezultate. HDFS klaster radi zasebno. Spring Boot i React još nisu povezani sa HDFS-om. Dugme „Proveri ponovo“ šalje zahtev na `GET /api/health` preko Vite proksija. Odgovor `{"status":"UP"}` potvrđuje samo dostupnost API-ja.

## Pokretanje na Windowsu

Za HDFS pokreni Docker Desktop u režimu Linux kontejnera sa WSL 2. Provereno sa Docker Desktop 4.103.0, Engine 29.10.2 i Compose 5.8.1. Za aplikacije su potrebni JDK 17 sa podešenom promenljivom `JAVA_HOME` i Node.js 22.18.0 sa npm 10.9.3. Maven Wrapper preuzima Maven 3.9.16 pri prvom pokretanju. Za prvo preuzimanje zavisnosti i Docker slike potreban je internet.

Za novi klon u PowerShell-u pokreni

```powershell
git clone https://github.com/UROSM0/Big_data_projekat.git
Set-Location Big_data_projekat
```

Ako već imaš lokalni projekat, počni u njegovom korenskom folderu.

### Pokretanje i provera HDFS-a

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

### Pokretanje aplikacija

Otvori dva PowerShell terminala u korenu projekta.

### Backend u prvom terminalu

```powershell
Set-Location backend
& "$env:JAVA_HOME\bin\javac.exe" -version
.\mvnw.cmd clean verify
& "$env:JAVA_HOME\bin\java.exe" -jar target\energy-backend-0.1.0.jar
```

Kompajler treba da prijavi verziju 17. Ako je terminal otvoren pre promene korisničke promenljive, osveži je komandom `$env:JAVA_HOME = [Environment]::GetEnvironmentVariable('JAVA_HOME', 'User')`.

Za razvoj u IntelliJ IDEA otvori `backend/pom.xml` kao Maven projekat, izaberi JDK 17 kao Project SDK i pokreni klasu `EnergyApplication`. Koristi samo jedan način pokretanja da bi port 8080 bio slobodan.

### Frontend u drugom terminalu

Otvori folder `frontend` u VS Code-u. Sledeće komande polaze iz korena repozitorijuma.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run build
npm.cmd run dev
```

Otvori [aplikaciju](http://127.0.0.1:5173). Kada oba procesa rade, očekivana poruka je „API je dostupan“. Za direktnu proveru otvori [API](http://127.0.0.1:8080/api/health). Zaustavi backend i klikni na „Proveri ponovo“ da vidiš poruku o prekidu veze. Zaustavi procese u terminalima pomoću `Ctrl+C`.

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

[Testni CSV](data/sample/test-energy.csv) je ručno konstruisan za proveru buduće Spark obrade. [Očekivani rezultati](data/sample/expected.csv) važe za **30. januar – 2. februar 2016. uključivo**. Poslednji red od 3. februara proverava gornju granicu. Komanda `node scripts/check-sample.mjs` nezavisno izračunava rezultate malog primera i poredi ih sa očekivanim.

Prazne, nenumeričke i negativne vrednosti izostavljamo. Nula je validna. Za svaku zgradu i sat posmatramo različite validne numeričke vrednosti. Jednu vrednost računamo jednom čak i kada se ponavlja. Ako postoje različite validne vrednosti, izostavljamo sporni sat samo za tu zgradu. Na primer, 31. januara u 04 h vrednosti 6 i 7 za A su konflikt, a dve dvojke za B daju 2 kWh ukupno.

| Period | Očekivani sati | A kWh | A sati | B kWh | B sati |
|---|---:|---:|---:|---:|---:|
| 30. januar | 24 | 0 | 1 | — | 0 |
| 31. januar | 24 | 4 | 2 | 10 | 5 |
| 1. februar | 24 | 24 | 24 | 300 | 24 |
| 2. februar | 24 | 5 | 2 | — | 0 |
| Januar, izabrani dani | 48 | 4 | 3 | 10 | 5 |
| Februar, izabrani dani | 48 | 29 | 26 | 300 | 24 |

Manje validnih sati od očekivanog znači nepotpun period. Crta označava odsustvo očitavanja, odnosno `null` u budućem API-ju. Mesečni zbir uključuje samo izabrane dane.

### Nezavisna provera u Excelu

1. Preko **Data → From Text/CSV** uvezi testni CSV. Izaberi zarez za razdvajanje kolona. U Power Query zadrži vremensku oznaku kao tekst, a za B i C koristi decimalni broj uz lokalitet English (United States) zbog decimalne tačke. Zameni greške sa `null`. Učitaj u A1 sa zaglavljem u prvom redu.
2. U radnoj kopiji isprazni B4 i C4 zbog ponovljenog sata, B8 i B9 zbog konflikta i C9 zbog identične vrednosti. Sačuvaj redove na mestu. Ako si učitao originalne tekstualne greške, isprazni i B7 i C35.
3. Za 31. januar proveri `=SUM(B3:B9)` i `=COUNT(B3:B9)`, pa ponovi za C. Za januar u izabranom periodu koristi redove 2–9, za 1. februar 10–33, za 2. februar 34–35 i za izabrani deo februara 10–35. Ako je COUNT nula, prikaži prazno polje čak i kada SUM daje nulu. Red 36 je van perioda.
4. Za stvarnu proveru uvezi podskup na isti način. Kolone B i C su `Bear_public_Orville` i `Bear_education_Lidia`. Za 1. januar 2016. saberi redove 2–25, a za 2. januar 26–49. Zaokruženo na četiri decimale očekuj 300,5108 i 189,5000 kWh prvog dana, zatim 302,5000 i 198,2500 kWh drugog dana. Svaka grupa ima 24 očitavanja.

## Planirana arhitektura

React šalje CSV Spring Boot aplikaciji, koja ga preko Hadoop Java API-ja upisuje u HDFS. Jedan NameNode upravlja metapodacima, a tri DataNode kontejnera čuvaju blokove. Spark SQL će čitati iz HDFS-a i lokalno obrađivati podatke na istom računaru. Pregledač će dobijati samo agregate za izabrane zgrade i period.
