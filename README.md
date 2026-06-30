# Badanie komunikacji o pomocy zwierzętom

Aplikacja realizuje dwugrupowy eksperyment online opisany w konspekcie badawczym:

1. świadoma zgoda i kryteria udziału,
2. metryczka (płeć, wiek 18–99, lata formalnego kształcenia),
3. równoważona randomizacja do stylu faktologicznego albo emocjonalnego,
4. dokładnie 6 pełnych wymian z Claude AI z pamięcią całej rozmowy,
5. rejestracja kliknięcia linku Fundacji Dla Zwierząt Animalia,
6. post-test i cztery pozycje AIAS-4-PL,
7. debriefing.

Pozycje AIAS-4-PL i skala 1–10 pochodzą z: Juranek, J. F., Pochwatko, G. (2026), *The Polish adaptation of the artificial intelligence attitude scale: AIAS-4-PL*, Current Psychology, 45, 410, https://doi.org/10.1007/s12144-025-08930-5.

Pełna konwersacja i znaczniki czasu są zapisywane w PostgreSQL. Aplikacja nie zapisuje adresów IP, user-agentów ani innych technicznych identyfikatorów uczestnika.

Po szóstej wymianie serwer zapisuje pomocnicze flagi jakości dla powtarzanych, przeważnie bardzo krótkich lub nienaturalnie szybkich odpowiedzi. Są to wyłącznie wskazówki do ręcznej oceny kryteriów wyłączenia — aplikacja nie odrzuca uczestnika automatycznie.

## Uruchomienie lokalne

Wymagane są Node.js 20+, PostgreSQL i klucz Anthropic API.

```powershell
Copy-Item .env.example .env
# Ustaw zmienne z .env w środowisku PowerShell lub narzędziu uruchomieniowym.
npm install
npm test
npm start
```

Serwer automatycznie tworzy potrzebne tabele. Klucz `ANTHROPIC_API_KEY` jest używany wyłącznie po stronie serwera i nigdy nie trafia do przeglądarki.

## Bezpłatny pokaz dla promotora

Folder `docs` zawiera statyczną wersję demonstracyjną przeznaczoną dla GitHub Pages. W repozytorium wybierz `Settings` → `Pages` → `Deploy from a branch`, następnie gałąź `main` i folder `/docs`. Ta wersja nie wywołuje Claude API i nie zapisuje danych; jest wyraźnie oznaczona jako demonstracyjna.

## Wdrożenie na Render

Plik `render.yaml` tworzy usługę webową i bazę PostgreSQL. W panelu Render trzeba ustawić tajną zmienną `ANTHROPIC_API_KEY`. `ADMIN_EXPORT_TOKEN` jest generowany automatycznie; zachowaj jego wartość, bo chroni eksport danych.

Domyślny model można zmienić przez `CLAUDE_MODEL` bez modyfikowania kodu.

## Eksport danych

Eksport JSON zachowuje wygodną strukturę rozmów; CSV zawiera rozmowę jako pole JSON w jednym wierszu sesji.

```powershell
$headers = @{ Authorization = "Bearer $env:ADMIN_EXPORT_TOKEN" }
Invoke-WebRequest "$env:APP_URL/api/admin/export.json" -Headers $headers -OutFile data.json
Invoke-WebRequest "$env:APP_URL/api/admin/export.csv" -Headers $headers -OutFile data.csv
```

Eksport zawiera warunek, metryczkę, odpowiedzi, wynik kliknięcia, znaczniki czasu, pełne wiadomości i zdarzenia techniczne — bez tokenów sesji.

## Ważne przed właściwym badaniem

- Uzupełnij formalną informację o administratorze danych, podstawie prawnej, okresie retencji i kontakcie do badacza/komisji etycznej zgodnie z decyzją komisji i wymaganiami uczelni.
- Wykonaj badanie pilotażowe obu warunków i sprawdź, czy manipulacja stylem jest wystarczająco silna.
- Bezpłatna baza Render wygasa po 30 dniach i nie ma kopii zapasowych. Przed prawdziwym badaniem zmień plan bazy na `basic-256mb` albo wyższy i skonfiguruj regularne eksporty.
- Ustal okres przechowywania rozmów; mimo braku pól identyfikacyjnych uczestnik może sam wpisać dane osobowe w czacie.
- Nie zmieniaj treści AIAS-4-PL ani jej skali 1–10 bez uzasadnienia metodologicznego.
