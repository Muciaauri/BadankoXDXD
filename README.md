# Badanie komunikacji o pomocy zwierzętom — Gemini

Projekt ankiety z zachowanymi etapami, warunkami faktologicznym/emocjonalnym, sześcioma wymianami rozmowy i zapisem danych w PostgreSQL. Domyślnym dostawcą AI jest Google Gemini.

## Co zostało przygotowane
- Przeniesiono pliki do poprawnej struktury `public/` i `lib/` wymaganej przez `server.js`.
- Podłączono Gemini przez serwer (klucz API nigdy nie trafia do przeglądarki).
- Zachowano oryginalne prompty, losowanie warunku, przebieg ankiety i zapis rozmowy.
- Dodano przełącznik dostawcy `AI_PROVIDER`. `gemini` jest gotowe; adapter Claude pozostaje jako opcja (`claude`) po skonfigurowaniu klucza Anthropic.
- Nie zmieniano treści pytań badawczych poza nazwą modelu w informacji dla uczestnika.

## Uruchomienie
Wymagane: Node.js 20+, PostgreSQL oraz klucz Google AI Studio.

1. Skopiuj `.env.example` do `.env`.
2. Ustaw `GEMINI_API_KEY` na prywatny klucz z https://aistudio.google.com/apikey.
3. Ustaw `DATABASE_URL` na adres PostgreSQL.
4. Uruchom `npm install`, potem `npm start`.
5. Otwórz `http://localhost:3000`.

## Wdrożenie na Render
1. Wypchnij zawartość projektu do repozytorium GitHub.
2. W Render wybierz New → Blueprint i wskaż repozytorium.
3. Render odczyta `render.yaml` i utworzy usługę oraz bazę.
4. W ustawieniach usługi dodaj `GEMINI_API_KEY` jako Secret.
5. Sprawdź `/health`.

Uwaga: darmowy plan bazy Render może mieć ograniczony czas życia i brak kopii zapasowych. Nie używaj go do właściwego badania bez zapewnienia trwałego przechowywania, kopii zapasowych i przetestowania eksportu danych.

## Zmiana modelu w przyszłości
W Render ustaw:
- `AI_PROVIDER=claude`
- `ANTHROPIC_API_KEY` jako Secret
- opcjonalnie `CLAUDE_MODEL` (domyślnie `claude-sonnet-4-6`)

Dla Gemini:
- `AI_PROVIDER=gemini`
- `GEMINI_API_KEY` jako Secret
- opcjonalnie `GEMINI_MODEL` (domyślnie `gemini-2.5-flash`)

## Ważne przed zbieraniem danych
Wykonaj pilotaż obu warunków. Różne modele mogą inaczej realizować instrukcje, więc zmiana dostawcy/modelu w trakcie badania może wpłynąć na porównywalność wyników. Ustal i odnotuj jeden model na cały etap zbierania danych. Uzupełnij też informację o administratorze danych, podstawie prawnej, okresie retencji i kontakcie badacza zgodnie z wymaganiami uczelni/komisji etycznej. Nie zbieraj danych identyfikujących uczestników.
