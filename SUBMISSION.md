## co zbudowałeś/aś w Kroku 3 (własna funkcja) i dlaczego

Zacząłem od samego klasyfikatora, czyli endpointu "POST /api/classify". Bierze on "message" i "company", woła "gpt-4o-mini" i jednym strzałem zwraca cztery rzeczy: kategorię, priorytet, gotowy "draft_reply" po polsku i "confidence". Jeden request do modelu robi więc i klasyfikację, i tekst odpowiedzi. Jak "message" albo "company"jest pusty, oddaję od razu 400 i nie ruszam nawet do API. Ale samo "AI napisało odpowiedź" to dla mnie jeszcze nie produkt. Najważniejsze pytanie brzmi: czym operator ma się zająć najpierw? I to jest sedno mojej zmiany — zrobiłem inteligentną priorytetyzację kolejki, czyli triaż wg pewności AI plus kolejkę SLA.
Działa to tak. Każda wiadomość dostaje etykietę "wymaga uwagi" albo "AI pewny". Wymaga uwagi, jeśli pewność jest niska, to reklamacja, albo priorytet jest high. Dzięki temu operator od razu oddziela sprawy dla człowieka od tych, gdzie AI sobie poradziło i wystarczy kliknąć "Zatwierdź".
Lista sama się sortuje. Na górze idą sprawy przeterminowane, niżej te wymagające uwagi, a na dole rzeczy już zamknięte. W ramach jednej grupy wyżej jest ten, kto czeka dłużej. Przy każdej karcie leci licznik "czeka X min", a po przekroczeniu SLA, czyli 15 minut dla reklamacji i high, karta robi się czerwona z dopiskiem "po SLA". Licznik odświeża się sam co pół minuty, więc nie trzeba przeładowywać strony.



## jakich narzędzi AI używałeś/aś

Claude Code.

## jeden konkretny prompt który zadziałał - wklej go dosłownie

Jesteś asystentem obsługi klienta. Napisz mi endpoint POST /api/classify w Next.js 15 na App Routerze, w TypeScripcie. Ma przyjmować JSON z polami message i company. W środku uderz do OpenAI na modelu gpt-4o-mini i poproś go, żeby zaklasyfikował wiadomość klienta do jednej z czterech kategorii: zamówienie, pytanie, reklamacja albo spam. Do tego niech ustali priorytet high, medium albo low i napisze gotową odpowiedź po polsku, w tonie pasującym do firmy i do kategorii. Dorzuć jeszcze confidence od 0 do 1, żebym wiedział na ile model jest pewny swojej klasyfikacji.Jak message albo company jest puste, zwróć od razu 400. Trzymaj się typów, które są w src/types i nie ruszaj stałych MODEL ani MAX_TOKENS.

## gdzie AI się pomylił/a i co poprawiłeś/aś ręcznie
Pierwsza wersja promptu klasyfikowała "Chciałbym zamówić 10 krzeseł, czy są dostępne?"
jako pytanie zamiast zamówienia. Model dał się zmylić temu, że zdanie kończyło się pytaniem o dostępność. Dopisałem w system prompcie regułę, że intencja zakupu ma pierwszeństwo nad formą pytania, i po poprawce ten sam przypadek wraca jako zamówienie z confidence 0.95, a czyste pytanie o dostawę dalej zostaje pytaniem. Zabezpieczyłem też parsowanie odpowiedzi: zdejmuję markdownowe płoty z JSON-a, sprawdzam kategorię i priorytet względem dozwolonych wartości i przycinam confidence do zakresu 0–1. Model potrafi czasem oddać wartość spoza zakresu albo w innym formacie i nie chcę, żeby to wywaliło UI.

jakieś 80% wygenerowane, 20% napisane lub poprawione ręcznie. Ręcznie szły głównie prompt klasyfikatora, reguły triażu z progami SLA i logika edycji draftu.

## Jak to sprawdzić

Żeby nie testować wszystkiego curlem z terminala, dorzuciłem mały panel testowy w UI. W prawym dolnym rogu "/queue" jest żółty przycisk "Test klasyfikatora". Otwiera popup, gdzie wpisuję message i company albo klikam gotowy preset, wysyłam prawdziwe żądanie do "/api/classify" i od razu widzę status HTTP, czas odpowiedzi i pełny wynik modelu. Jest też przycisk "Dodaj do kolejki", który wrzuca sklasyfikowaną wiadomość na żywo do listy. Dobrze wtedy widać, jak nowa sprawa układa się w triażu i liczniku SLA.

