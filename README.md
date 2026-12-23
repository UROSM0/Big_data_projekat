# Distribuirani sistem za skladištenje i analizu potrošnje električne energije u zgradama primenom HDFS-a

Cilj projekta je poređenje dnevne i mesečne potrošnje dve zgrade na osnovu satnih merenja iz skupa [BDG2](https://github.com/buds-lab/building-data-genome-project-2).

**Faza 2** obuhvata lokalni HDFS klaster i proveru čuvanja datoteke. Spring Boot i React još rade nezavisno od HDFS-a. Dugme „Proveri ponovo“ šalje zahtev na `GET /api/health` preko Vite proksija. Odgovor `{"status":"UP"}` potvrđuje samo dostupnost API-ja.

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

## Planirana arhitektura

React šalje CSV Spring Boot aplikaciji, koja ga preko Hadoop Java API-ja upisuje u HDFS. Jedan NameNode upravlja metapodacima, a tri DataNode kontejnera čuvaju blokove. Spark SQL će čitati iz HDFS-a i lokalno obrađivati podatke na istom računaru. Pregledač će dobijati samo agregate za izabrane zgrade i period.
