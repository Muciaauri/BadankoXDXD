const GENDERS = new Set(['Kobieta', 'Mężczyzna', 'Inna']);
const FREQUENCIES = new Set([
  'Nigdy',
  'Parę razy w roku',
  'Raz na miesiąc',
  'Kilka razy w miesiącu',
  'Kilka razy w tygodniu',
  'Codziennie',
]);

export function validateDemographics(body) {
  const age = Number(body?.age);
  const educationYears = Number(body?.educationYears);
  const gender = body?.gender;

  if (!Number.isInteger(age) || age < 18 || age > 99) {
    return { error: 'Wiek musi być liczbą całkowitą od 18 do 99.' };
  }
  if (!GENDERS.has(gender)) {
    return { error: 'Wybierz jedną z dostępnych odpowiedzi dotyczących płci.' };
  }
  if (!Number.isInteger(educationYears) || educationYears < 0 || educationYears > 40) {
    return { error: 'Liczba lat formalnego kształcenia musi mieścić się w zakresie 0–40.' };
  }

  return { value: { age, gender, educationYears } };
}

export function validateMessage(content) {
  const value = String(content ?? '').trim();
  if (value.length < 2) return { error: 'Napisz nieco dłuższą odpowiedź.' };
  if (value.length > 2000) return { error: 'Wiadomość może mieć maksymalnie 2000 znaków.' };
  return { value };
}

export function validatePosttest(body) {
  const comfort = Number(body?.comfort);
  const naturalness = Number(body?.naturalness);
  const chatbotFrequency = body?.chatbotFrequency;
  const aias = Array.isArray(body?.aias) ? body.aias.map(Number) : [];

  if (!Number.isInteger(comfort) || comfort < 1 || comfort > 7) {
    return { error: 'Oceń komfort rozmowy w skali od 1 do 7.' };
  }
  if (!Number.isInteger(naturalness) || naturalness < 1 || naturalness > 7) {
    return { error: 'Oceń przebieg interakcji w skali od 1 do 7.' };
  }
  if (!FREQUENCIES.has(chatbotFrequency)) {
    return { error: 'Wybierz częstotliwość korzystania z chatbotów.' };
  }
  if (aias.length !== 4 || aias.some((value) => !Number.isInteger(value) || value < 1 || value > 10)) {
    return { error: 'Odpowiedz na wszystkie cztery stwierdzenia AIAS-4-PL w skali 1–10.' };
  }

  return { value: { comfort, naturalness, chatbotFrequency, aias } };
}
