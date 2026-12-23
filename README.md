# Distribuirani sistem za skladištenje i analizu potrošnje električne energije u zgradama primenom HDFS-a

Cilj projekta je poređenje dnevne i mesečne potrošnje dve zgrade na osnovu satnih merenja iz skupa [BDG2](https://github.com/buds-lab/building-data-genome-project-2).

**Faza 1** obuhvata Spring Boot API i React ekran za proveru veze. Dugme „Proveri ponovo“ šalje zahtev na `GET /api/health` preko Vite proksija. Odgovor `{"status":"UP"}` potvrđuje dostupnost API-ja. HDFS, Spark i analiza CSV datoteka dolaze u narednim fazama.

## Pokretanje na Windowsu

Potrebni su Git, JDK 17 sa podešenom promenljivom `JAVA_HOME` i Node.js 22.18.0 sa npm 10.9.3. Maven Wrapper preuzima Maven 3.9.16 pri prvom pokretanju. Za prvo preuzimanje zavisnosti potreban je internet. Docker u ovoj fazi nije potreban.

Za novi klon u PowerShell-u pokreni

```powershell
git clone https://github.com/UROSM0/Big_data_projekat.git
Set-Location Big_data_projekat
```

Ako već imaš lokalni projekat, počni u njegovom korenskom folderu. Otvori dva PowerShell terminala u tom folderu.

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
