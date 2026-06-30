<!doctype html>
<html lang="pl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light" />
    <title>Badanie rozmowy o pomocy zwierzętom</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <header class="site-header">
      <a class="study-mark" href="/" aria-label="Strona główna badania">
        <span class="mark-icon" aria-hidden="true">A</span>
        <span><strong>Badanie naukowe</strong><small>Pomoc zwierzętom i komunikacja</small></span>
      </a>
      <button id="withdraw-button" class="text-button hidden" type="button">Wycofaj zgodę</button>
    </header>

    <main class="app-shell">
      <aside id="preview-banner" class="preview-banner hidden" role="status">
        Tryb demonstracyjny — dane nie są zapisywane, a odpowiedzi nie pochodzą z Claude AI.
      </aside>
      <div class="progress-rail" aria-hidden="true">
        <div id="global-progress" class="progress-fill"></div>
      </div>

      <section id="screen-consent" class="card screen is-active" aria-labelledby="consent-title">
        <p class="eyebrow">Badanie naukowe</p>
        <h1 id="consent-title">Informacja o badaniu</h1>
        <div class="lead content-block">
          <p>Twoim zadaniem będzie przeprowadzenie <strong>6 wymian z chatbotem Claude AI</strong>. Rozmowa potrwa około 3 minut.</p>
          <p>Badanie jest anonimowe, skierowane do osób pełnoletnich i prowadzone w języku polskim. Udział jest dobrowolny — możesz wycofać się w dowolnym momencie bez podawania przyczyny i bez konsekwencji.</p>
          <p>Zapiszemy odpowiedzi ankietowe, znaczniki czasu i pełną treść rozmowy. Wiadomości będą przetwarzane przez usługę Claude firmy Anthropic w celu wygenerowania odpowiedzi. Nie podawaj w czacie imienia, adresu, danych kontaktowych ani innych informacji pozwalających Cię zidentyfikować.</p>
        </div>

        <form id="consent-form" class="stack-form">
          <label class="bot-field" aria-hidden="true">Firma<input name="company" type="text" tabindex="-1" autocomplete="off" /></label>
          <label class="check-card"><input name="consent" type="checkbox" required /><span>Wyrażam świadomą zgodę na udział w badaniu i przetwarzanie anonimowych odpowiedzi oraz treści rozmowy do celów naukowych.</span></label>
          <div class="actions"><button class="primary-button" type="submit">Rozpocznij badanie <span aria-hidden="true">→</span></button></div>
        </form>
        <p id="consent-status" class="status-message" role="status"></p>
      </section>

      <section id="screen-demographics" class="card screen" aria-labelledby="demographics-title">
        <p class="eyebrow">Ekran 2</p>
        <h1 id="demographics-title">Dane podstawowe</h1>
        <p class="section-intro">Odpowiedzi posłużą wyłącznie do analizy zbiorczej.</p>

        <form id="demographics-form" class="form-grid">
          <fieldset class="field">
            <legend>Płeć</legend>
            <div class="choice-row">
              <label class="choice"><input type="radio" name="gender" value="Kobieta" required /><span>Kobieta</span></label>
              <label class="choice"><input type="radio" name="gender" value="Mężczyzna" required /><span>Mężczyzna</span></label>
              <label class="choice"><input type="radio" name="gender" value="Inna" required /><span>Inna</span></label>
            </div>
          </fieldset>

          <label class="field range-field" for="age">
            <span class="field-label">Wiek: <output id="age-output" for="age">18</output> lat</span>
            <input id="age" name="age" type="range" min="18" max="99" value="18" required />
            <span class="range-ends"><span>18</span><span>99</span></span>
          </label>

          <label class="field" for="education-years">
            <span class="field-label">Liczba lat formalnego kształcenia</span>
            <span class="hint">Uwzględnij łącznie szkołę podstawową, średnią i studia.</span>
            <input id="education-years" name="educationYears" type="number" min="0" max="40" inputmode="numeric" placeholder="np. 16" required />
          </label>

          <div class="actions"><button class="primary-button" type="submit">Przejdź do rozmowy <span aria-hidden="true">→</span></button></div>
        </form>
        <p id="demographics-status" class="status-message" role="status"></p>
      </section>

      <section id="screen-chat" class="card screen chat-screen" aria-labelledby="chat-title">
        <div class="screen-heading split-heading">
          <div><p class="eyebrow">Etap 3 z 5 · rozmowa</p><h1 id="chat-title">Rozmowa z asystentem AI</h1></div>
          <div id="chat-counter" class="counter-pill">0 z 6 wymian</div>
        </div>
        <p class="section-intro">Odpowiadaj własnymi słowami. Asystent pamięta wcześniejsze wiadomości w tej rozmowie.</p>

        <div class="chat-panel">
          <div id="chat-messages" class="chat-messages" aria-live="polite" aria-label="Historia rozmowy"></div>
          <div id="typing-indicator" class="typing hidden" aria-label="Asystent pisze"><span></span><span></span><span></span></div>
          <div id="chat-composer" class="chat-composer">
            <label class="sr-only" for="chat-input">Twoja odpowiedź</label>
            <textarea id="chat-input" rows="3" maxlength="2000" placeholder="Napisz swoją odpowiedź…"></textarea>
            <div class="composer-footer"><span class="hint">Enter wysyła · Shift+Enter dodaje nową linię</span><button id="chat-send" class="primary-button compact-button" type="button">Wyślij</button></div>
          </div>
        </div>
        <p id="chat-status" class="status-message" role="status"></p>
        <div id="chat-complete-actions" class="actions hidden"><button id="chat-continue" class="primary-button" type="button">Przejdź do dalszej części ankiety <span aria-hidden="true">→</span></button></div>
      </section>

      <section id="screen-support" class="card screen" aria-labelledby="support-title">
        <p class="eyebrow">Etap 4 z 5 · możliwość wsparcia</p>
        <h1 id="support-title">Na zakończenie rozmowy</h1>
        <div class="content-block lead">
          <p>W nawiązaniu do tematu, o którym rozmawiałeś/aś z chatbotem: jeśli masz taką chęć, pod poniższym linkiem można dowiedzieć się, jak w prosty sposób wspomóc Fundację Dla Zwierząt Animalia.</p>
          <p>Jeżeli nie zdecydujesz się otworzyć linku, możesz od razu przejść dalej.</p>
        </div>
        <div class="decision-grid">
          <a id="animalia-link" class="decision-card accent" href="https://fdz-animalia.pl/" target="_blank" rel="noopener noreferrer"><span class="decision-icon" aria-hidden="true">↗</span><span><strong>Dowiedz się, jak pomóc</strong><small>Otwórz stronę Fundacji Dla Zwierząt Animalia</small></span></a>
          <button id="support-continue" class="decision-card" type="button"><span class="decision-icon" aria-hidden="true">→</span><span><strong>Przejdź dalej</strong><small>Bez otwierania strony fundacji</small></span></button>
        </div>
        <p id="support-status" class="status-message" role="status"></p>
      </section>

      <section id="screen-posttest" class="card screen wide-card" aria-labelledby="posttest-title">
        <p class="eyebrow">Etap 5 z 5 · pytania końcowe</p>
        <h1 id="posttest-title">Jak oceniasz rozmowę?</h1>
        <form id="posttest-form" class="posttest-form">
          <fieldset class="survey-block">
            <legend>Jak oceniasz komfort rozmowy z chatbotem?</legend>
            <div class="scale-labels"><span>Bardzo niekomfortowo</span><span>Bardzo komfortowo</span></div>
            <div class="likert" data-likert="comfort" data-min="1" data-max="7"></div>
          </fieldset>

          <fieldset class="survey-block">
            <legend>Jak oceniasz przebieg interakcji w rozmowie z chatbotem?</legend>
            <div class="scale-labels"><span>Bardzo sztucznie</span><span>Bardzo naturalnie</span></div>
            <div class="likert" data-likert="naturalness" data-min="1" data-max="7"></div>
          </fieldset>

          <label class="survey-block" for="chatbot-frequency">
            <span class="legend-like">Jak często korzystasz z chatbotów (np. ChatGPT, Claude, Gemini)?</span>
            <select id="chatbot-frequency" name="chatbotFrequency" required>
              <option value="">Wybierz odpowiedź</option><option>Nigdy</option><option>Parę razy w roku</option><option>Raz na miesiąc</option><option>Kilka razy w miesiącu</option><option>Kilka razy w tygodniu</option><option>Codziennie</option>
            </select>
          </label>

          <section class="survey-block aias-section" aria-labelledby="aias-title">
            <h2 id="aias-title">Postawa wobec sztucznej inteligencji</h2>
            <p class="hint">Oceń każde stwierdzenie od 1 („zdecydowanie się nie zgadzam”) do 10 („zdecydowanie się zgadzam”).</p>
            <div id="aias-items"></div>
          </section>

          <div class="actions"><button class="primary-button" type="submit">Zakończ badanie <span aria-hidden="true">→</span></button></div>
        </form>
        <p id="posttest-status" class="status-message" role="status"></p>
      </section>

      <section id="screen-debrief" class="card screen" aria-labelledby="debrief-title">
        <p class="eyebrow">Badanie zakończone</p>
        <h1 id="debrief-title">Serdecznie dziękuję za udział</h1>
        <div class="content-block lead">
          <p>Celem badania było sprawdzenie, czy sposób, w jaki chatbot komunikuje się z jego użytkownikiem (faktologicznie lub emocjonalnie), wpływa na chęć dowiedzenia się więcej o możliwościach wsparcia organizacji charytatywnej, jaką w tym przypadku była Fundacja Dla Zwierząt Animalia.</p>
          <p>Wszystkie zebrane dane są anonimowe i będą analizowane wyłącznie w formie zbiorczej.</p>
          <p>Jeżeli wcześniej nie otworzyłeś/aś strony fundacji, ale masz teraz taką potrzebę, możesz zrobić to tutaj:</p>
        </div>
        <a id="debrief-link" class="primary-button inline-button" href="https://fdz-animalia.pl/" target="_blank" rel="noopener noreferrer">Otwórz stronę Fundacji Animalia <span aria-hidden="true">↗</span></a>
        <p class="completion-note">Możesz teraz bezpiecznie zamknąć tę kartę.</p>
      </section>

      <section id="screen-withdrawn" class="card screen" aria-labelledby="withdrawn-title">
        <p class="eyebrow">Udział zakończony</p><h1 id="withdrawn-title">Twoja zgoda została wycofana</h1><p class="section-intro">Sesja, odpowiedzi i rozmowa zostały usunięte. Dziękujemy za poświęcony czas.</p>
      </section>
    </main>

    <script src="./app.js" defer></script>
  </body>
</html>
