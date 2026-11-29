// Theme Engine, I18n & Core State

const STORAGE_KEY_THEME = 'knihovnicek_theme';
const STORAGE_KEY_LANG = 'knihovnicek_lang';
const STORAGE_KEY_BOOKS = 'knihovnicek_books';
const STORAGE_KEY_LIBRARIES = 'knihovnicek_libraries';
const STORAGE_KEY_ACTIVE_LIB = 'knihovnicek_active_lib';
const STORAGE_KEY_REVIEWS = 'knihovnicek_reviews';
const STORAGE_KEY_FOLLOWS = 'knihovnicek_follows';

const DEFAULT_LIBRARY_ID = 'lib_favorites';
const DEFAULT_LIBRARY_NAME = 'Oblíbené knihy';

let activeLibraryId = DEFAULT_LIBRARY_ID;
let selectedGenreFilter = 'all';
let selectedLetterFilter = null;
let currentLibrarySortMode = 'added_desc';

function openScannerForCurrentLibrary() {
  navigateTo('screen-scanner');
}

function handleSortChange(event) {
  currentLibrarySortMode = event.target.value;
  renderLibrary();
}

function toggleLibraryFilters() {
  const panel = document.getElementById('library-filters-panel');
  const toggle = document.getElementById('library-filters-toggle');
  const arrow = document.getElementById('library-filters-arrow');
  if (!panel || !toggle) return;

  const isOpening = panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !isOpening);
  toggle.setAttribute('aria-expanded', String(isOpening));
  toggle.classList.toggle('is-open', isOpening);
  if (arrow) arrow.textContent = isOpening ? '⌃' : '⌄';
}

function moveBookInLibrary(bookId, direction, event) {
  if (event) event.stopPropagation();

  const currentLibId = getActiveLibraryId();
  const books = getStoredBooks();

  // Find index among books in this library
  const libBooks = books.filter(b => {
    const libIds = Array.isArray(b.libraryIds) ? b.libraryIds : [b.libraryId || DEFAULT_LIBRARY_ID];
    if (currentLibId === DEFAULT_LIBRARY_ID && b.isFavorite) return true;
    return libIds.includes(currentLibId);
  });

  const idx = libBooks.findIndex(b => b.id === bookId);
  if (idx === -1) return;

  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= libBooks.length) return;

  // Swap order property or array positions in main books array
  const itemA = libBooks[idx];
  const itemB = libBooks[targetIdx];

  const posA = books.findIndex(b => b.id === itemA.id);
  const posB = books.findIndex(b => b.id === itemB.id);

  if (posA !== -1 && posB !== -1) {
    const temp = books[posA];
    books[posA] = books[posB];
    books[posB] = temp;
    saveStoredBooks(books);
    renderLibrary();
  }
}

// --- GENRE CONFIGURATION & AUTOMATIC CLASSIFICATION ---

const BOOK_GENRES = [
  {
    id: "roman",
    name: "Román",
    color: "#dce8c6", // Rich Red
    textColor: "#425149",
    description: "Rozsáhlý vyprávěcí příběh s propracovaným dějem a postavami."
  },
  {
    id: "detektivka",
    name: "Detektivka",
    color: "#dce6f5", // Rich Blue
    textColor: "#425149",
    description: "Příběh o vyšetřování zločinu a hledání pachatele."
  },
  {
    id: "thriller",
    name: "Thriller a napětí",
    color: "#f4e7c7", // Rich Warm Yellow
    textColor: "#425149",
    description: "Dramatické dílo s vysokou mírou napětí a nebezpečí."
  },
  {
    id: "scifi",
    name: "Sci-fi",
    color: "#d5ebe5", // Rich Teal/Cyan
    textColor: "#425149",
    description: "Příběhy založené na vědeckých objevech, vesmíru nebo budoucích technologiích."
  },
  {
    id: "fantasy",
    name: "Fantasy",
    color: "#e6def3", // Rich Purple
    textColor: "#425149",
    description: "Světy s prvky magie, nadpřirozena nebo mýtických bytostí."
  },
  {
    id: "horor",
    name: "Horor",
    color: "#e2e9d8", // Rich Green
    textColor: "#425149",
    description: "Literatura budící strach, úzkost nebo napětí prostřednictvím temných motivů."
  },
  {
    id: "romantika",
    name: "Romantické knihy",
    color: "#f4dfe7", // Rich Pink
    textColor: "#425149",
    description: "Důraz na milostné vztahy a citový vývoj postav."
  }
];

function detectBookGenre(title = '', author = '', description = '') {
  const text = `${title} ${author} ${description}`.toLowerCase();

  if (/(detektiv|vražd|zločin|sherlock|holmes|christie|inspektor|vyšetř|kriminál|záhad)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'detektivka');
  }
  if (/(sci-fi|scifi|vědeckofantast|vesmír|robot|mlok|krakatit|1984|orwell|marťan|budouc|technolog|dystop|kyber)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'scifi');
  }
  if (/(fantasy|tolkien|hobit|prsten|magie|čaroděj|meč|drak|mýt|elf|trpaslík)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'fantasy');
  }
  if (/(horor|strach|upír|fuks|spalovač|duch|strašid|temný|děs|monstrum|proklet)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'horor');
  }
  if (/(romant|láska|milost|austen|brontë|eyrová|pýcha a předsudek|polibek|srdce|vášeň)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'romantika');
  }
  if (/(thriller|napětí|katastrof|drama|nebezpečí|psycholog|oběť|štvanec|vrah)/i.test(text)) {
    return BOOK_GENRES.find(g => g.id === 'thriller');
  }

  return BOOK_GENRES.find(g => g.id === 'roman');
}

let html5QrCode = null;
let isScannerRunning = false;
let isScannerStarting = false;
let cameraRequestedOn = false;
let scannerStartToken = 0;
let scannerLibraryRetryCount = 0;
let isProcessingScan = false;
let isbnSearchInProgress = false;
let currentScannedBook = null;

// Array of inspiring literary quotes for cycling on banner click
const LITERARY_QUOTES = [
  { text_cs: "„Kniha musí být sekerou na zamrzlé moře v nás.“", text_pl: "„Książka musi być siekierą na zamarznięte morze w nas.”", text_en: "“A book must be the axe for the frozen sea within us.”", author: "— Franz Kafka" },
  { text_cs: "„Nemilovat knihy znamená nemilovat moudrost. Nemilovat moudrost však znamená stávat se hluprákem.“", text_pl: "„Nie kochać książek to nie kochać mądrości.”", text_en: "“Not to love books is not to love wisdom.”", author: "— Jan Amos Komenský" },
  { text_cs: "„Sober sobě světlem, člověče, a čti knihy.“", text_pl: "„Bądź sobie światłem i czytaj książki.”", text_en: "“Be a light unto yourself and read books.”", author: "— Karel Čapek" },
  { text_cs: "„Dobré knihy neprozradí všechna svá tajemství najednou.“", text_pl: "„Dobre książki nie zdradzają wszystkich swoich sekretów naraz.”", text_en: "“Good books do not surrender all their secrets at once.”", author: "— Stephen King" },
  { text_cs: "„Dům bez knih je jako tělo bez duše.“", text_pl: "„Dom bez książek jest jak ciało bez duszy.”", text_en: "“A room without books is like a body without a soul.”", author: "— Marcus Tullius Cicero" },
  { text_cs: "„Vždy jsem si představoval ráj jako knihovnu.“", text_pl: "„Zawsze wyobrażałem sobie raj jako bibliotekę.”", text_en: "“I have always imagined that Paradise will be a kind of library.”", author: "— Jorge Luis Borges" },
  { text_cs: "„Nemusíte pálit knihy, abyste zničili kulturu. Stačí přimět lidi, aby je přestali číst.“", text_pl: "„Nie trzeba palić książek, aby zniszczyć kulturę. Wystarczy sprawić, by ludzie przestali je czytać.”", text_en: "“You don't have to burn books to destroy a culture. Just get people to stop reading them.”", author: "— Ray Bradbury" },
  { text_cs: "„Ne každý, kdo bloudí, je ztracen.“", text_pl: "„Nie każdy, kto błądzi, jest zagubiony.”", text_en: "“Not all those who wander are lost.”", author: "— J. R. R. Tolkien" },
  { text_cs: "„Neexistuje větší utrpení než nosit nevypověděný příběh v sobě.“", text_pl: "„Nie ma większej udręki niż nosić w sobie niewypowiedzianą historię.”", text_en: "“There is no greater agony than bearing an untold story inside you.”", author: "— Maya Angelou" },
  { text_cs: "„Čtete-li jen knihy, které čtou všichni ostatní, můžete myslet jen to, co myslí všichni ostatní.“", text_pl: "„Jeśli czytasz tylko książki, które czytają wszyscy inni, możesz myśleć tylko to, co myślą wszyscy inni.”", text_en: "“If you only read the books that everyone else is reading, you can only think what everyone else is thinking.”", author: "— Haruki Murakami" }
];
let currentQuoteIndex = 0;

function cycleQuote() {
  currentQuoteIndex = (currentQuoteIndex + 1) % LITERARY_QUOTES.length;
  updateBannerQuoteDisplay();
}

function updateBannerQuoteDisplay() {
  const lang = getCurrentLang();
  const quote = LITERARY_QUOTES[currentQuoteIndex];
  const qText = quote[`text_${lang}`] || quote.text_cs;
  const textElem = document.getElementById('banner-quote-text');
  const authorElem = document.getElementById('banner-quote-author');
  const content = document.querySelector('.quote-content');
  const applyQuote = () => {
    if (textElem) textElem.innerText = qText;
    if (authorElem) authorElem.innerText = quote.author;
    if (content) {
      content.classList.remove('quote-is-exiting');
      content.classList.add('quote-is-entering');
      window.setTimeout(() => content.classList.remove('quote-is-entering'), 620);
    }
  };
  if (!content || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    applyQuote();
    return;
  }
  if (window.quoteChangeTimeout) window.clearTimeout(window.quoteChangeTimeout);
  content.classList.remove('quote-is-entering');
  content.classList.add('quote-is-exiting');
  window.quoteChangeTimeout = window.setTimeout(applyQuote, 160);
}

// Czech alphabet sequence for jump navigation
const CZECH_ALPHABET = ['A','B','C','Č','D','E','F','G','H','CH','I','J','K','L','M','N','O','P','R','Ř','S','Š','T','U','V','W','X','Y','Z','Ž'];

// Translation Dictionary (Czech, Polish, English)
const TRANSLATIONS = {
  cs: {
    quote_text: "„Kniha musí být sekerou na zamrzlé moře v nás.“",
    quote_author: "— Franz Kafka",
    reading_label: "Právě čtu",
    reading_streak_suffix: "dní v řadě",
    reading_prompt: "Už jsi dneska četl?",
    reading_prompt_desc: "Zaznamenej si dnešní čtení a udržuj svou sérii.",
    reading_yes: "Ano, četl/a jsem",
    reading_no: "Ne, dnes ne",
    reading_book_title: "Kniha, kterou právě čtu",
    reading_book_name: "Název knihy",
    reading_book_name_placeholder: "Např. Malý princ",
    reading_book_author: "Autor",
    reading_book_author_placeholder: "Jméno autora",
    reading_book_isbn: "ISBN (nepovinné)",
    reading_book_isbn_placeholder: "Zadej ISBN pro přesnější obálku",
    reading_book_hint: "Obálku najdu podle ISBN nebo názvu knihy.",
    reading_book_save: "Uložit knihu",
    reading_book_cancel: "Zrušit",
    reading_cover_credit: "Obálka přes Open Library",
    reading_edit: "Změnit knihu",
    profile_settings_title: "Moje postavička",
    profile_settings_hint: "Vyber si maskota a přezdívku pro svůj účet.",
    profile_nickname_label: "Přezdívka",
    profile_nickname_placeholder: "Např. Knižní víla",
    profile_avatar_label: "Vyber postavičku",
    profile_save_button: "Uložit přezdívku",
    profile_open_account: "Otevřít účet",
    profile_account_title: "Můj čtenářský účet",
    profile_account_subtitle: "Tvoje malá čtenářská vizitka",
    profile_edit_button: "Upravit profil",
    profile_default_nickname: "Čtenářka",
    profile_no_reading: "Zatím nemáš nastavenou právě čtenou knihu.",
    profile_current_book: "Právě čteš",
    avatar_fox: "Liška",
    avatar_cat: "Kočka",
    avatar_owl: "Sova",
    avatar_frog: "Žabka",
    avatar_bear: "Medvěd",
    avatar_dragon: "Dráček",
    avatar_axolotl: "Axolotl",
    avatar_ghost: "Duch",
    avatar_hedgehog: "Ježek",
    avatar_raccoon: "Mýval",
    reading_book_searching: "Hledám knihy…",
    reading_book_no_results: "Nenašla jsem vhodné vydání. Zkus jiný název.",
    reading_book_results: "Nalezená vydání",
    rating_none: "Zatím bez hodnocení",
    rating_reviews_one: "1 hodnocení",
    rating_reviews_many: "hodnocení",
    rating_input_title: "Ohodnoť knihu",
    reviews_title: "Čtenářské recenze",
    color_pink: "Růžová",
    color_blue: "Modrá",
    color_yellow: "Žlutá",
    color_green: "Zelená",
    color_orange: "Oranžová",
    color_purple: "Fialová",
    library_color_preview: "Barva složky",
    menu_scan_title: "Skenovat / Zadat ISBN",
    menu_scan_desc: "Naskenujte kód fotoaparátem nebo zadejte ručně",
    menu_library_title: "Moje Knihovny",
    menu_library_desc: "Prohlížet a spravovat vaše knihovny",
    menu_recommended_title: "Doporučené knihy",
    menu_recommended_desc: "Doporučené tituly, hodnocení a recenze",
    menu_social_title: "Sledování & Přátelé",
    menu_social_desc: "Sledování účtů a pozvánky do aplikace",
    menu_settings_title: "Nastavení",
    menu_settings_desc: "Vzhled, jazyk a možnosti aplikace",
    btn_back: "ZPĚT",
    scanner_header: "Skener & Zadání ISBN",
    camera_loading: "Načítám fotoaparát...",
    toggle_camera: "Vypnout / Zapnout kameru",
    scan_from_image: "Naskenovat z obrázku",
    scan_image_error: "Na obrázku se nepodařilo přečíst platné ISBN.",
    invalid_isbn: "Zadejte platné ISBN-10 nebo ISBN-13 včetně kontrolní číslice.",
    camera_ready: "Namiřte fotoaparát na čárový kód knihy.",
    camera_off: "Fotoaparát je vypnutý.",
    camera_unavailable: "Kamera není dostupná. Zadejte ISBN ručně nebo vyberte obrázek kódu.",
    camera_secure: "Kamera funguje pouze na zabezpečené stránce HTTPS.",
    camera_api_unavailable: "Tento prohlížeč nepodporuje přístup ke kameře.",
    camera_library_unavailable: "Skener se nenačetl. Zkontrolujte připojení a zkuste to znovu.",
    camera_permission_denied: "Povolte aplikaci přístup ke kameře v nastavení prohlížeče a zkuste to znovu.",
    camera_not_found: "V zařízení se nenašla dostupná kamera.",
    camera_in_use: "Kameru používá jiná aplikace. Zavřete ji a zkuste to znovu.",
    camera_start_failed: "Kameru se nepodařilo spustit. Zkuste ji vypnout a znovu zapnout.",
    camera_turn_on: "Zapnout kameru",
    camera_turn_off: "Vypnout kameru",
    scan_image_loading: "Čtu kód z obrázku...",
    or_manual: "nebo zadejte ručně",
    isbn_label: "Číslo ISBN nebo EAN kód:",
    search_btn: "Hledat",
    isbn_hint: "Podporuje ISBN-10 i ISBN-13 (i s pomlčkami)",
    library_header: "Moje Knihovna",
    search_placeholder: "Hledat knihu dle názvu...",
    books_count_label: "knih",
    recommended_header: "Doporučené knihy",
    recommended_card_title: "Vybraná doporučená literatura",
    recommended_card_desc: "Prohlédněte si výběr klasik, ohodnoťte je 1-5 hvězdičkami a přidejte svůj slovní komentář!",
    social_header: "Sledování & Přátelé",
    invite_card_title: "Pozvat přátele do aplikace",
    invite_card_desc: "Sdílejte odkaz na aplikaci se svými kolegy knihovníky a přáteli.",
    invite_btn: "Pozvat přátele",
    follow_card_title: "Doporučené knihovnické účty k sledování",
    follow_card_desc: "Sledujte ostatní čtenáře a inspirujte se jejich knihovnou.",
    settings_header: "Nastavení",
    setting_theme_title: "Režim zobrazení",
    setting_lang_title: "Jazyk aplikace",
    setting_lang_desc: "Vyberte preferovaný jazyk rozhraní",
    setting_app_info: "Informace o aplikaci",
    theme_dark: "Tmavý režim",
    theme_light: "Světlý režim",
    btn_close: "Zavřít",
    book_found_title: "Nalezená kniha",
    duplicate_warning_text: "Tato kniha už je ve vaší knihovně!",
    loading_text: "Vyhledávám knihu v databázích...",
    error_title: "Vyskytl se problém",
    error_unfound: "Vyskytl se problém a nelze knihu načíst.",
    error_return_btn: "Rozumím - Návrat na Hlavní menu",
    add_review_label: "Přidat hodnocení a komentář:",
    write_comment_placeholder: "Napište svůj slovní komentář...",
    submit_review_btn: "Odeslat hodnocení",
    user_reviews_label: "Uživatelská hodnocení:",
    no_reviews_yet: "Zatím žádná hodnocení. Buďte první!",
    empty_library_title: "Vaše knihovna je zatím prázdná",
    empty_library_desc: "Přidejte první knihy naskenováním čárového kódu nebo zadáním ISBN.",
    scan_first_book_btn: "Skenovat knihu",
    no_search_results: "Žádné výsledky"
  },
  pl: {
    quote_text: "„Książka musi być siekierą na zamarznięte morze w nas.”",
    quote_author: "— Franz Kafka",
    reading_label: "Czytam teraz",
    reading_streak_suffix: "dni z rzędu",
    reading_prompt: "Czy czytałaś już dzisiaj?",
    reading_prompt_desc: "Zapisz dzisiejsze czytanie i podtrzymaj swoją serię.",
    reading_yes: "Tak, czytałam",
    reading_no: "Nie, jeszcze nie",
    reading_book_title: "Książka, którą teraz czytam",
    reading_book_name: "Tytuł książki",
    reading_book_name_placeholder: "Np. Mały Książę",
    reading_book_author: "Autor",
    reading_book_author_placeholder: "Imię i nazwisko autora",
    reading_book_isbn: "ISBN (opcjonalnie)",
    reading_book_isbn_placeholder: "Wpisz ISBN, aby znaleźć okładkę",
    reading_book_hint: "Znajdę okładkę według ISBN lub tytułu.",
    reading_book_save: "Zapisz książkę",
    reading_book_cancel: "Anuluj",
    reading_cover_credit: "Okładka z Open Library",
    reading_edit: "Zmień książkę",
    profile_settings_title: "Moja postać",
    profile_settings_hint: "Wybierz maskotkę i pseudonim do swojego profilu.",
    profile_nickname_label: "Pseudonim",
    profile_nickname_placeholder: "Np. Czytelniczka",
    profile_avatar_label: "Wybierz postać",
    profile_save_button: "Zapisz pseudonim",
    profile_open_account: "Otwórz konto",
    profile_account_title: "Moje konto czytelnicze",
    profile_account_subtitle: "Twoja mała wizytówka czytelnicza",
    profile_edit_button: "Edytuj profil",
    profile_default_nickname: "Czytelniczka",
    profile_no_reading: "Nie ustawiono jeszcze aktualnie czytanej książki.",
    profile_current_book: "Czytasz teraz",
    avatar_fox: "Lis",
    avatar_cat: "Kot",
    avatar_owl: "Sowa",
    avatar_frog: "Żabka",
    avatar_bear: "Miś",
    avatar_dragon: "Smok",
    avatar_axolotl: "Aksolotl",
    avatar_ghost: "Duszek",
    avatar_hedgehog: "Jeż",
    avatar_raccoon: "Szop",
    reading_book_searching: "Szukam książek…",
    reading_book_no_results: "Nie znaleziono pasującego wydania. Spróbuj innego tytułu.",
    reading_book_results: "Znalezione wydania",
    rating_none: "Brak ocen",
    rating_reviews_one: "1 ocena",
    rating_reviews_many: "ocen",
    rating_input_title: "Oceń książkę",
    reviews_title: "Recenzje czytelników",
    color_pink: "Różowy",
    color_blue: "Niebieski",
    color_yellow: "Żółty",
    color_green: "Zielony",
    color_orange: "Pomarańczowy",
    color_purple: "Fioletowy",
    library_color_preview: "Kolor folderu",
    menu_scan_title: "Skanuj / Wpisz ISBN",
    menu_scan_desc: "Zeskanuj kod aparatem lub wpisz ręcznie",
    menu_library_title: "Moja Biblioteka",
    menu_library_desc: "Przeglądaj i wyszukuj zapisane książki",
    menu_recommended_title: "Polecane książki",
    menu_recommended_desc: "Polecane tytuły, oceny i recenzje",
    menu_social_title: "Obserwowani i Znajomi",
    menu_social_desc: "Obserwowanie kont i zapraszanie znajomych",
    menu_settings_title: "Ustawienia",
    menu_settings_desc: "Wygląd, język i opcje aplikacji",
    btn_back: "POWRÓT",
    scanner_header: "Skaner i Wprowadzanie ISBN",
    camera_loading: "Ładowanie aparatu...",
    toggle_camera: "Włącz / Wyłącz aparat",
    scan_from_image: "Skanuj z obrazu",
    scan_image_error: "Nie udało się odczytać prawidłowego ISBN z obrazu.",
    invalid_isbn: "Wpisz prawidłowy ISBN-10 lub ISBN-13 z cyfrą kontrolną.",
    camera_ready: "Skieruj aparat na kod kreskowy książki.",
    camera_off: "Aparat jest wyłączony.",
    camera_unavailable: "Aparat jest niedostępny. Wpisz ISBN ręcznie lub wybierz obraz kodu.",
    camera_secure: "Aparat działa tylko na bezpiecznej stronie HTTPS.",
    camera_api_unavailable: "Ta przeglądarka nie obsługuje dostępu do aparatu.",
    camera_library_unavailable: "Nie udało się wczytać skanera. Sprawdź połączenie i spróbuj ponownie.",
    camera_permission_denied: "Zezwól aplikacji na dostęp do aparatu w ustawieniach przeglądarki i spróbuj ponownie.",
    camera_not_found: "Nie znaleziono dostępnego aparatu w urządzeniu.",
    camera_in_use: "Aparat jest używany przez inną aplikację. Zamknij ją i spróbuj ponownie.",
    camera_start_failed: "Nie udało się uruchomić aparatu. Wyłącz go i włącz ponownie.",
    camera_turn_on: "Włącz aparat",
    camera_turn_off: "Wyłącz aparat",
    scan_image_loading: "Odczytywanie kodu z obrazu...",
    or_manual: "lub wpisz ręcznie",
    isbn_label: "Numer ISBN lub kod EAN:",
    search_btn: "Szukaj",
    isbn_hint: "Obsługuje ISBN-10 oraz ISBN-13",
    library_header: "Moja Biblioteka",
    search_placeholder: "Szukaj książki po tytule...",
    books_count_label: "książek",
    recommended_header: "Polecane książki",
    recommended_card_title: "Wybrana literatura polecana",
    recommended_card_desc: "Przejrzyj klasykę, oceń w skali 1-5 gwiazdek i dodaj komentarz!",
    social_header: "Obserwowani i Znajomi",
    invite_card_title: "Zaproś znajomych do aplikacji",
    invite_card_desc: "Udostępnij link do aplikacji bibliotekarzom i znajomym.",
    invite_btn: "Zaproś znajomych",
    follow_card_title: "Polecane konta biblioteczne",
    follow_card_desc: "Obserwuj innych czytelników i inspiruj się ich biblioteką.",
    settings_header: "Ustawienia",
    setting_theme_title: "Tryb wyświetlania",
    setting_lang_title: "Język aplikacji",
    setting_lang_desc: "Wybierz preferowany język interfejsu",
    setting_app_info: "Informacje o aplikacji",
    theme_dark: "Tryb ciemny",
    theme_light: "Tryb jasny",
    btn_close: "Zamknij",
    book_found_title: "Znaleziona książka",
    duplicate_warning_text: "Ta książka jest już w Twojej bibliotece!",
    loading_text: "Wyszukiwanie książki w bazach...",
    error_title: "Wystąpił problem",
    error_unfound: "Wystąpił problem i nie można wczytać książki.",
    error_return_btn: "Rozumiem - Powrót do menu głównego",
    add_review_label: "Dodaj ocenę i komentarz:",
    write_comment_placeholder: "Napisz swój komentarz...",
    submit_review_btn: "Wyślij ocenę",
    user_reviews_label: "Oceny użytkowników:",
    no_reviews_yet: "Brak ocen. Bądź pierwszy!",
    empty_library_title: "Twoja biblioteka jest pusta",
    empty_library_desc: "Dodaj pierwsze książki, skanując kod kreskowy lub wpisując ISBN.",
    scan_first_book_btn: "Zeskanuj książkę",
    no_search_results: "Brak wyników"
  },
  en: {
    quote_text: "“A book must be the axe for the frozen sea within us.”",
    quote_author: "— Franz Kafka",
    reading_label: "Currently reading",
    reading_streak_suffix: "days in a row",
    reading_prompt: "Have you read today?",
    reading_prompt_desc: "Log today's reading and keep your streak going.",
    reading_yes: "Yes, I have",
    reading_no: "Not today",
    reading_book_title: "The book I'm reading",
    reading_book_name: "Book title",
    reading_book_name_placeholder: "e.g. The Little Prince",
    reading_book_author: "Author",
    reading_book_author_placeholder: "Author's name",
    reading_book_isbn: "ISBN (optional)",
    reading_book_isbn_placeholder: "Add an ISBN to find the cover",
    reading_book_hint: "I'll find a cover by ISBN or book title.",
    reading_book_save: "Save book",
    reading_book_cancel: "Cancel",
    reading_cover_credit: "Cover via Open Library",
    reading_edit: "Change book",
    profile_settings_title: "My character",
    profile_settings_hint: "Choose a mascot and a nickname for your profile.",
    profile_nickname_label: "Nickname",
    profile_nickname_placeholder: "e.g. Book lover",
    profile_avatar_label: "Choose a character",
    profile_save_button: "Save nickname",
    profile_open_account: "Open account",
    profile_account_title: "My reading account",
    profile_account_subtitle: "Your little reader profile",
    profile_edit_button: "Edit profile",
    profile_default_nickname: "Reader",
    profile_no_reading: "You haven't set a current book yet.",
    profile_current_book: "Currently reading",
    avatar_fox: "Fox",
    avatar_cat: "Cat",
    avatar_owl: "Owl",
    avatar_frog: "Frog",
    avatar_bear: "Bear",
    avatar_dragon: "Dragon",
    avatar_axolotl: "Axolotl",
    avatar_ghost: "Ghost",
    avatar_hedgehog: "Hedgehog",
    avatar_raccoon: "Raccoon",
    reading_book_searching: "Searching for books…",
    reading_book_no_results: "No matching edition found. Try another title.",
    reading_book_results: "Matching editions",
    rating_none: "Not rated yet",
    rating_reviews_one: "1 rating",
    rating_reviews_many: "ratings",
    rating_input_title: "Rate this book",
    reviews_title: "Reader reviews",
    color_pink: "Pink",
    color_blue: "Blue",
    color_yellow: "Yellow",
    color_green: "Green",
    color_orange: "Orange",
    color_purple: "Purple",
    library_color_preview: "Folder color",
    menu_scan_title: "Scan / Enter ISBN",
    menu_scan_desc: "Scan barcode with camera or enter manually",
    menu_library_title: "My Library",
    menu_library_desc: "Browse and search saved books",
    menu_recommended_title: "Recommended Books",
    menu_recommended_desc: "Featured titles, ratings and reviews",
    menu_social_title: "Following & Friends",
    menu_social_desc: "Follow accounts and invite friends",
    menu_settings_title: "Settings",
    menu_settings_desc: "Appearance, language, and app options",
    btn_back: "BACK",
    scanner_header: "Scanner & ISBN Input",
    camera_loading: "Loading camera...",
    toggle_camera: "Turn Camera Off / On",
    scan_from_image: "Scan from image",
    scan_image_error: "Could not read a valid ISBN from this image.",
    invalid_isbn: "Enter a valid ISBN-10 or ISBN-13 with its check digit.",
    camera_ready: "Point the camera at the book barcode.",
    camera_off: "Camera is off.",
    camera_unavailable: "Camera is unavailable. Enter the ISBN manually or choose a barcode image.",
    camera_secure: "Camera access requires a secure HTTPS page.",
    camera_api_unavailable: "This browser does not support camera access.",
    camera_library_unavailable: "The scanner could not load. Check your connection and try again.",
    camera_permission_denied: "Allow camera access in your browser settings, then try again.",
    camera_not_found: "No available camera was found on this device.",
    camera_in_use: "The camera is being used by another app. Close it and try again.",
    camera_start_failed: "The camera could not start. Turn it off and on again.",
    camera_turn_on: "Turn camera on",
    camera_turn_off: "Turn camera off",
    scan_image_loading: "Reading code from image...",
    or_manual: "or enter manually",
    isbn_label: "ISBN or EAN barcode number:",
    search_btn: "Search",
    isbn_hint: "Supports ISBN-10 and ISBN-13 (with hyphens)",
    library_header: "My Library",
    search_placeholder: "Search book by title...",
    books_count_label: "books",
    recommended_header: "Recommended Books",
    recommended_card_title: "Curated Classics",
    recommended_card_desc: "Explore classics, rate them 1-5 stars, and leave a written review!",
    social_header: "Following & Friends",
    invite_card_title: "Invite friends to the app",
    invite_card_desc: "Share the app link with librarians and fellow readers.",
    invite_btn: "Invite friends",
    follow_card_title: "Recommended Library Accounts",
    follow_card_desc: "Follow fellow readers and get inspired by their collection.",
    settings_header: "Settings",
    setting_theme_title: "Display Mode",
    setting_lang_title: "App Language",
    setting_lang_desc: "Select preferred interface language",
    setting_app_info: "App Information",
    theme_dark: "Dark mode",
    theme_light: "Light mode",
    btn_close: "Close",
    book_found_title: "Book Found",
    duplicate_warning_text: "This book is already in your library!",
    loading_text: "Searching catalog databases...",
    error_title: "A problem occurred",
    error_unfound: "Could not retrieve book details.",
    error_return_btn: "Understood - Return to Main Menu",
    add_review_label: "Add rating and review:",
    write_comment_placeholder: "Write your written review...",
    submit_review_btn: "Submit Review",
    user_reviews_label: "User Reviews:",
    no_reviews_yet: "No reviews yet. Be the first!",
    empty_library_title: "Your library is empty",
    empty_library_desc: "Add your first books by scanning barcodes or typing ISBN.",
    scan_first_book_btn: "Scan a book",
    no_search_results: "No results"
  }
};

// Recommended Featured Books with reliable Wikimedia/OpenLibrary public cover images
const RECOMMENDED_BOOKS = [
  {
    id: "rec_1",
    isbn: "9788020718501",
    title: "Farma zvířat",
    author: "George Orwell",
    publisher: "Odeon",
    year: "2015",
    cover: "https://upload.wikimedia.org/wikipedia/commons/7/7e/Animal_Farm_1st_edition.jpg",
    description: "Alegorický satirický román ukazující formou bajky formy totalitní diktatury."
  },
  {
    id: "rec_2",
    isbn: "9788073356070",
    title: "Obraz Doriana Graye",
    author: "Oscar Wilde",
    publisher: "Leda",
    year: "2019",
    cover: "https://upload.wikimedia.org/wikipedia/commons/2/24/Picture_of_Dorian_Gray_1890.jpg",
    description: "Příběh mladého muže, jehož krása nevadne, zatímco jeho portrét zachycuje stopy hříchů."
  },
  {
    id: "rec_3",
    isbn: "9788000035048",
    title: "Malý princ",
    author: "Antoine de Saint-Exupéry",
    publisher: "Albatros",
    year: "2014",
    cover: "https://upload.wikimedia.org/wikipedia/commons/7/7d/The_Little_Prince_1943_edition_cover.jpg",
    description: "Světoznámé filozofické dílo o přátelství, lásce a lidských hodnotách."
  },
  {
    id: "rec_4",
    isbn: "9788025223833",
    title: "Duna",
    author: "Frank Herbert",
    publisher: "Baronet",
    year: "2021",
    genre: "Sci-fi",
    bestseller: true,
    cover: "",
    description: "Vesmírná sága o moci, ekologii a osudu planety Arrakis."
  },
  {
    id: "rec_5",
    isbn: "9788076615518",
    title: "Kde zpívají raci",
    author: "Delia Owens",
    publisher: "Jota",
    year: "2022",
    genre: "Román",
    bestseller: true,
    cover: "",
    description: "Citlivý příběh dospívání, přírody a tajemství v močálech Severní Karolíny."
  },
  {
    id: "rec_6",
    isbn: "9788073068577",
    title: "Muži, kteří nenávidí ženy",
    author: "Stieg Larsson",
    publisher: "Host",
    year: "2020",
    genre: "Krimi",
    bestseller: true,
    cover: "",
    description: "První díl strhující severské detektivní série Millennium."
  },
  {
    id: "rec_7",
    isbn: "9788020421043",
    title: "Harry Potter a Kámen mudrců",
    author: "J. K. Rowling",
    publisher: "Albatros",
    year: "2023",
    genre: "Fantasy",
    bestseller: true,
    cover: "",
    description: "Kouzelnické dobrodružství, které otevřelo jednu z nejúspěšnějších knižních sérií."
  },
  {
    id: "rec_8",
    isbn: "9788076622400",
    title: "Šifra mistra Leonarda",
    author: "Dan Brown",
    publisher: "Argo",
    year: "2022",
    genre: "Thriller",
    bestseller: true,
    cover: "",
    description: "Napínavé pátrání po tajemství ukrytém v umění, historii a symbolech."
  },
  {
    id: "rec_9",
    isbn: "9788072075186",
    title: "Pýcha a předsudek",
    author: "Jane Austenová",
    publisher: "Odeon",
    year: "2021",
    genre: "Romantika",
    bestseller: true,
    cover: "",
    description: "Vtipná a nadčasová klasika o lásce, rodině a prvních dojmech."
  }
];

// Pool of 20 realistic Czech reader profiles with libraries and ratings from Knihovny.cz
const USER_PROFILES_DATABASE = [
  {
    id: "user_1",
    name: "Klára Nováková",
    handle: "@klara_reads",
    desc: "Milovnice české klasiky a poezie",
    avatar: "",
    library: [
      { title: "Babička", author: "Božena Němcová", year: "2018", publisher: "Albatros", cover: "https://upload.wikimedia.org/wikipedia/commons/2/23/Babicka_Nemcova_1862.jpg", rating: 5, review: "Nádherná srdcová záležitost!" },
      { title: "Máj", author: "Karel Hynek Mácha", year: "2015", publisher: "Odeon", cover: "https://upload.wikimedia.org/wikipedia/commons/e/e3/Karel_Hynek_M%C3%A1cha_Maj_1836.jpg", rating: 5, review: "Vrchol české romantiky." },
      { title: "R.U.R.", author: "Karel Čapek", year: "2020", publisher: "Leda", cover: "https://upload.wikimedia.org/wikipedia/commons/d/da/Capek_RUR_1920.jpg", rating: 4, review: "Prorocké dílo o robotech." }
    ]
  },
  {
    id: "user_2",
    name: "Martin Dvořák",
    handle: "@martind_knihy",
    desc: "Knihovník a sběratel scifi",
    avatar: "",
    library: [
      { title: "Farma zvířat", author: "George Orwell", year: "2015", publisher: "Odeon", cover: "https://upload.wikimedia.org/wikipedia/commons/7/7e/Animal_Farm_1st_edition.jpg", rating: 5, review: "Stále děsivě aktuální." },
      { title: "Krakatit", author: "Karel Čapek", year: "2019", publisher: "Vyšehrad", cover: "", rating: 4, review: "Napínavý román o nebezpečí vynálezu." },
      { title: "1984", author: "George Orwell", year: "2017", publisher: "Argo", cover: "", rating: 5, review: "Geniální vize totalitního světa." }
    ]
  },
  {
    id: "user_3",
    name: "Lucie Svobodová",
    handle: "@lucka_knihomolka",
    desc: "Čtu 50 knih ročně | Recenze a tipy",
    avatar: "",
    library: [
      { title: "Malý princ", author: "Antoine de Saint-Exupéry", year: "2014", publisher: "Albatros", cover: "https://upload.wikimedia.org/wikipedia/commons/7/7d/The_Little_Prince_1943_edition_cover.jpg", rating: 5, review: "To podstatné je očím neviditelné." },
      { title: "Obraz Doriana Graye", author: "Oscar Wilde", year: "2019", publisher: "Leda", cover: "https://upload.wikimedia.org/wikipedia/commons/2/24/Picture_of_Dorian_Gray_1890.jpg", rating: 5, review: "Fascinující hluboký psychologický příběh." },
      { title: "Pygmalion", author: "George Bernard Shaw", year: "2016", publisher: "Artur", cover: "", rating: 4, review: "Vtipná a poučná divadelní hra." }
    ]
  },
  {
    id: "user_4",
    name: "Jan Černý",
    handle: "@honza_ctu",
    desc: "Historie, filozofie a životopisy",
    avatar: "",
    library: [
      { title: "Osudy dobrého vojáka Švejka", author: "Jaroslav Hašek", year: "2012", publisher: "Leda", cover: "", rating: 5, review: "Nesmrtelná česká satira!" },
      { title: "Proměna", author: "Franz Kafka", year: "2018", publisher: "Odeon", cover: "", rating: 4, review: "Absurdní klenot světové literatury." }
    ]
  },
  {
    id: "user_5",
    name: "Tereza Procházková",
    handle: "@terka_lit",
    desc: "Studentka bohemistiky na UK",
    avatar: "",
    library: [
      { title: "Krysař", author: "Viktor Dyk", year: "2017", publisher: "Městská knihovna v Praze", cover: "", rating: 5, review: "Úžasná baladická atmosféra." },
      { title: "Spalovač mrtvol", author: "Ladislav Fuks", year: "2021", publisher: "Odeon", cover: "", rating: 5, review: "Mistrovský psychologický horor." }
    ]
  },
  {
    id: "user_6",
    name: "Petr Kučera",
    handle: "@petr_kucera_knihy",
    desc: "Vášnivý čtenář detektivek",
    avatar: "",
    library: [
      { title: "Pes baskervillský", author: "Arthur Conan Doyle", year: "2016", publisher: "Odeon", cover: "", rating: 5, review: "Nejlepší Sherlock Holmes!" },
      { title: "Vražda v Orient-expressu", author: "Agatha Christie", year: "2020", publisher: "Knižní klub", cover: "", rating: 5, review: "Geniální zápletka i rozuzlení." }
    ]
  },
  {
    id: "user_7",
    name: "Michaela Veselá",
    handle: "@misa_knihy",
    desc: "Doporučení pro dlouhé večery",
    avatar: "",
    library: [
      { title: "Jana Eyrová", author: "Charlotte Brontëová", year: "2018", publisher: "Odeon", cover: "", rating: 5, review: "Krásný romantický příběh." },
      { title: "Pýcha a předsudek", author: "Jane Austenová", year: "2019", publisher: "Leda", cover: "", rating: 5, review: "Nezapomenutelná klasika." }
    ]
  },
  {
    id: "user_8",
    name: "Tomáš Mareš",
    handle: "@tomas_mares",
    desc: "Knihy o cestování a přírodě",
    avatar: "",
    library: [
      { title: "Stařec a moře", author: "Ernest Hemingway", year: "2015", publisher: "Odeon", cover: "", rating: 5, review: "Síla lidského ducha a odhodlání." },
      { title: "Na cestě", author: "Jack Kerouac", year: "2017", publisher: "Argo", cover: "", rating: 4, review: "Kultovní bible beatníků." }
    ]
  },
  {
    id: "user_9",
    name: "Veronika Horáková",
    handle: "@verca_books",
    desc: "Fantasy a dobrodružná literatura",
    avatar: "",
    library: [
      { title: "Hobit", author: "J. R. R. Tolkien", year: "2018", publisher: "Argo", cover: "", rating: 5, review: "Začátek celého úžasného světa." },
      { title: "Pán prstenů: Společenstvo Prstenu", author: "J. R. R. Tolkien", year: "2019", publisher: "Argo", cover: "", rating: 5, review: "Absolutní vrchol fantasy zánru." }
    ]
  },
  {
    id: "user_10",
    name: "David Pokorný",
    handle: "@david_knihovnik",
    desc: "Vedoucí krajské knihovny",
    avatar: "",
    library: [
      { title: "Válka s Mloky", author: "Karel Čapek", year: "2018", publisher: "Vyšehrad", cover: "", rating: 5, review: "Nadčasové varování lidstvu." },
      { title: "Bílá nemoc", author: "Karel Čapek", year: "2020", publisher: "Artur", cover: "", rating: 5, review: "Strhující protiválečné drama." }
    ]
  },
  {
    id: "user_11",
    name: "Barbora Šimková",
    handle: "@bara_reads",
    desc: "Miluji českou meziválečnou tvorbu",
    avatar: "",
    library: [
      { title: "Bylo nás pět", author: "Karel Poláček", year: "2017", publisher: "Albatros", cover: "", rating: 5, review: "Úžasný humorný pohled na dětství." },
      { title: "Markéta Lazarová", author: "Vladislav Vančura", year: "2016", publisher: "Odeon", cover: "", rating: 4, review: "Krásný poetický jazyk." }
    ]
  },
  {
    id: "user_12",
    name: "Filip Urban",
    handle: "@filip_urban_knihy",
    desc: "Recenzent a redaktor",
    avatar: "",
    library: [
      { title: "Zločin a trest", author: "Fjodor Michajlovič Dostojevskij", year: "2019", publisher: "Academia", cover: "", rating: 5, review: "Hluboká psychologická sonda." },
      { title: "Mistr a Markétka", author: "Michail Bulgakov", year: "2020", publisher: "Vyšehrad", cover: "", rating: 5, review: "Geniální magický realismus." }
    ]
  },
  {
    id: "user_13",
    name: "Zuzana Králová",
    handle: "@zuzka_kralova",
    desc: "Milovnice historických románů",
    avatar: "",
    library: [
      { title: "Quo vadis", author: "Henryk Sienkiewicz", year: "2015", publisher: "Vyšehrad", cover: "", rating: 5, review: "Strhující obraz starověkého Říma." },
      { title: "Egypťan Sinuhet", author: "Mika Waltari", year: "2018", publisher: "Odeon", cover: "", rating: 5, review: "Jedna z nejlepších knih mého života." }
    ]
  },
  {
    id: "user_14",
    name: "Jakub Beneš",
    handle: "@kuba_benes",
    desc: "Čtenář současné i klasické prózy",
    avatar: "",
    library: [
      { title: "Ostře sledované vlaky", author: "Bohumil Hrabal", year: "2017", publisher: "Mladá fronta", cover: "", rating: 5, review: "Tragikomický příběh z války." },
      { title: "Obsluhoval jsem anglického krále", author: "Bohumil Hrabal", year: "2019", publisher: "Odeon", cover: "", rating: 5, review: "Krásná poetika Bohumila Hrabala." }
    ]
  },
  {
    id: "user_15",
    name: "Simona Fialová",
    handle: "@simona_fialka",
    desc: "Učitelka češtiny na gymnáziu",
    avatar: "",
    library: [
      { title: "Kytice", author: "Karel Jaromír Erben", year: "2020", publisher: "Albatros", cover: "", rating: 5, review: "Základ české poezie." },
      { title: "Romeo a Julie", author: "William Shakespeare", year: "2018", publisher: "Artur", cover: "", rating: 5, review: "Nesmrtelná tragédie lásky." }
    ]
  },
  {
    id: "user_16",
    name: "Ondřej Jelínek",
    handle: "@ondra_jelinek",
    desc: "Sběratel starých tisků a prvotisku",
    avatar: "",
    library: [
      { title: "Labyrint světa a ráj srdce", author: "Jan Amos Komenský", year: "2016", publisher: "Vyšehrad", cover: "", rating: 5, review: "Hluboké alegorické dílo." }
    ]
  },
  {
    id: "user_17",
    name: "Eva Růžičková",
    handle: "@eva_ruzickova",
    desc: "Poezie, drama a esejistika",
    avatar: "",
    library: [
      { title: "Slezské písně", author: "Petr Bezruč", year: "2015", publisher: "Odeon", cover: "", rating: 4, review: "Silný sociální náboj." }
    ]
  },
  {
    id: "user_18",
    name: "Michal Sedláček",
    handle: "@michal_sedlacek",
    desc: "Sci-fi, postapo a komiksy",
    avatar: "",
    library: [
      { title: "Marťan", author: "Andy Weir", year: "2018", publisher: "Knižní klub", cover: "", rating: 5, review: "Skvěle promyšlené sci-fi survival." }
    ]
  },
  {
    id: "user_19",
    name: "Adéla Holubová",
    handle: "@adela_holubova",
    desc: "Knihy pro děti a mládež",
    avatar: "",
    library: [
      { title: "Povídky z jedné a druhé kapsy", author: "Karel Čapek", year: "2019", publisher: "Leda", cover: "", rating: 5, review: "Báječné detektivní povídky." }
    ]
  },
  {
    id: "user_20",
    name: "Václav Kolář",
    handle: "@vaclav_kolar",
    desc: "Filozofie a antická literatura",
    avatar: "",
    library: [
      { title: "Hovory k sobě", author: "Marcus Aurelius", year: "2020", publisher: "Antická knihovna", cover: "", rating: 5, review: "Stojické moudro pro každý den." }
    ]
  }
];

let recommendedAccountOffset = 0;


// --- I18N & LANGUAGE ENGINE ---

function getCurrentLang() {
  return localStorage.getItem(STORAGE_KEY_LANG) || 'cs';
}

function setLanguage(lang) {
  if (!TRANSLATIONS[lang]) lang = 'cs';
  localStorage.setItem(STORAGE_KEY_LANG, lang);
  document.documentElement.setAttribute('lang', lang);

  const langSelect = document.getElementById('language-select');
  if (langSelect) langSelect.value = lang;

  // Apply translations to data-i18n elements
  const t = TRANSLATIONS[lang];
  document.querySelectorAll('[data-i18n]').forEach(elem => {
    const key = elem.getAttribute('data-i18n');
    if (t[key]) {
      elem.innerText = t[key];
    }
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach(elem => {
    const key = elem.getAttribute('data-i18n-placeholder');
    if (t[key]) {
      elem.placeholder = t[key];
    }
  });

  // Update theme text in settings
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  setTheme(currentTheme);

  // Update quote in banner
  updateBannerQuoteDisplay();
  renderCurrentReadingBook();
  renderUserProfileSettings();
  renderHeaderProfileButton();
  updateLibraryIconGallery();
  updateCameraToggleButton();
}

function handleLanguageChange(event) {
  const selectedLang = event.target.value;
  setLanguage(selectedLang);
  renderLibrary();
  renderMonthlyBooks();
  renderSocialAccounts();
}


// --- THEME ENGINE ---

function initTheme() {
  const savedTheme = localStorage.getItem(STORAGE_KEY_THEME) || 'light';
  setTheme(savedTheme);
}

function setTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEY_THEME, theme);

  const switchElem = document.getElementById('theme-toggle-switch');
  const statusText = document.getElementById('theme-status-text');

  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;

  if (theme === 'dark') {
    if (switchElem) switchElem.checked = false;
    if (statusText) statusText.innerText = t.theme_dark;
  } else {
    if (switchElem) switchElem.checked = true;
    if (statusText) statusText.innerText = t.theme_light;
  }
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  setTheme(newTheme);
}

function handleThemeToggleChange(event) {
  const newTheme = event.target.checked ? 'light' : 'dark';
  setTheme(newTheme);
}


// --- NAVIGATION ENGINE ---

function navigateTo(screenId) {
  const screens = document.querySelectorAll('.screen');
  screens.forEach(screen => screen.classList.remove('active'));

  const targetScreen = document.getElementById(screenId);
  if (targetScreen) {
    targetScreen.classList.add('active');
  }
  const readingFab = document.getElementById('reading-fab');
  if (readingFab) readingFab.classList.toggle('hidden', screenId !== 'screen-main-menu');

  if (screenId === 'screen-scanner') {
    startCameraScanner();
  } else {
    stopCameraScanner();
  }

  if (screenId === 'screen-library-selector') {
    renderLibrarySelector();
  } else if (screenId === 'screen-library') {
    renderLibrary();
  } else if (screenId === 'screen-monthly-books') {
    renderMonthlyBooks();
  } else if (screenId === 'screen-social') {
    renderSocialAccounts();
  }

  updateMenuBookCount();
  window.scrollTo(0, 0);
}

function stopScannerAndGoHome() {
  stopCameraScanner();
  navigateTo('screen-main-menu');
}


// --- BARCODE CAMERA SCANNER ---

function getIsbnScannerFormats() {
  if (typeof Html5QrcodeSupportedFormats === "undefined") return [];
  const ean13 = Html5QrcodeSupportedFormats.EAN_13;
  return Number.isInteger(ean13) ? [ean13] : [];
}

function makeIsbnScanner() {
  const formats = getIsbnScannerFormats();
  const config = { useBarCodeDetectorIfSupported: true };
  if (formats.length) config.formatsToSupport = formats;
  return new Html5Qrcode("reader", config);
}

function resetIsbnScanner() {
  if (html5QrCode) {
    try { html5QrCode.clear(); } catch (_) {}
  }
  const reader = document.getElementById("reader");
  if (reader) reader.replaceChildren();
  html5QrCode = makeIsbnScanner();
  return html5QrCode;
}

function getIsbnScannerConfig() {
  const viewportWidth = Math.max(240, Math.floor(document.getElementById("reader")?.clientWidth || 360));
  const viewportHeight = Math.max(180, Math.floor(document.getElementById("reader")?.clientHeight || 270));
  return {
    fps: 15,
    qrbox: (width, height) => ({
      width: Math.max(1, Math.min(Math.floor(width - 16), Math.floor(width * 0.92))),
      height: Math.max(1, Math.min(Math.floor(height - 16), Math.floor(height * 0.34)))
    }),
    aspectRatio: Math.min(1.6, viewportWidth / viewportHeight)
  };
}

function isScannerScreenActive() {
  return Boolean(document.getElementById("screen-scanner")?.classList.contains("active"));
}

function updateCameraToggleButton() {
  const button = document.getElementById("toggle-camera-btn");
  if (!button) return;
  const isOn = cameraRequestedOn || isScannerRunning;
  const key = isOn ? "camera_turn_off" : "camera_turn_on";
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  const label = button.querySelector("span");
  if (label) {
    label.setAttribute("data-i18n", key);
    label.textContent = t[key] || key;
  }
  button.setAttribute("aria-label", t[key] || key);
  button.setAttribute("aria-pressed", String(isOn));
  button.dataset.cameraState = isScannerRunning ? "running" : (isScannerStarting ? "starting" : "off");
}

function setCameraStatus(messageKey) {
  const statusElem = document.getElementById("camera-status");
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  if (statusElem) {
    statusElem.setAttribute("data-i18n", messageKey);
    statusElem.dataset.state = messageKey;
    statusElem.innerText = t[messageKey] || messageKey;
  }
  updateCameraToggleButton();
}

function getCameraErrorStatusKey(error) {
  const name = String(error?.name || "").toLowerCase();
  const message = String(error?.message || error || "").toLowerCase();
  const details = name + " " + message;
  if (/notallowed|permission|denied|securityerror/.test(details)) return "camera_permission_denied";
  if (/notfound|devicesnotfound|overconstrained|no camera/.test(details)) return "camera_not_found";
  if (/notreadable|trackstart|could not start video source|in use/.test(details)) return "camera_in_use";
  if (/secure|insecure/.test(details)) return "camera_secure";
  return "camera_start_failed";
}

function shouldTryCameraDeviceFallback(error) {
  const details = (String(error?.name || "") + " " + String(error?.message || error || "")).toLowerCase();
  return !/notallowed|permission|denied|notreadable|trackstart|securityerror/.test(details);
}

async function startCameraScanner() {
  if (!isScannerScreenActive()) {
    cameraRequestedOn = false;
    updateCameraToggleButton();
    return;
  }
  if (isScannerRunning || isScannerStarting) {
    cameraRequestedOn = true;
    updateCameraToggleButton();
    return;
  }

  cameraRequestedOn = true;
  updateCameraToggleButton();

  if (typeof window === "undefined" || !window.isSecureContext) {
    cameraRequestedOn = false;
    setCameraStatus("camera_secure");
    return;
  }
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    cameraRequestedOn = false;
    setCameraStatus("camera_api_unavailable");
    return;
  }

  if (typeof Html5Qrcode === "undefined") {
    if (scannerLibraryRetryCount < 12) {
      scannerLibraryRetryCount += 1;
      setCameraStatus("camera_loading");
      window.setTimeout(() => {
        if (cameraRequestedOn && isScannerScreenActive()) startCameraScanner();
      }, 400);
    } else {
      scannerLibraryRetryCount = 0;
      cameraRequestedOn = false;
      setCameraStatus("camera_library_unavailable");
    }
    return;
  }

  scannerLibraryRetryCount = 0;
  const requestToken = ++scannerStartToken;
  const config = getIsbnScannerConfig();
  let started = false;
  let lastError = null;
  isScannerStarting = true;
  setCameraStatus("camera_loading");

  try {
    resetIsbnScanner();
  } catch (error) {
    isScannerStarting = false;
    cameraRequestedOn = false;
    console.warn("ISBN scanner setup failed:", error);
    setCameraStatus("camera_library_unavailable");
    return;
  }

  try {
    await html5QrCode.start(
      { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      config,
      onBarcodeScanned,
      onBarcodeScanError
    );
    started = true;
  } catch (error) {
    lastError = error;
    if (requestToken === scannerStartToken && cameraRequestedOn &&
        shouldTryCameraDeviceFallback(error) &&
        typeof Html5Qrcode.getCameras === "function") {
      try {
        const cameras = await Html5Qrcode.getCameras();
        const usableCameras = (cameras || []).filter(camera => camera && camera.id);
        const preferredCamera = usableCameras.find(camera =>
          /back|rear|environment|zadní|tylni/i.test(camera.label || "")
        );
        const orderedCameras = preferredCamera
          ? [preferredCamera, ...usableCameras.filter(camera => camera.id !== preferredCamera.id)]
          : usableCameras;

        for (const camera of orderedCameras) {
          if (requestToken !== scannerStartToken || !cameraRequestedOn) break;
          try {
            resetIsbnScanner();
            await html5QrCode.start(camera.id, config, onBarcodeScanned, onBarcodeScanError);
            started = true;
            break;
          } catch (cameraError) {
            lastError = cameraError;
          }
        }
      } catch (cameraListError) {
        lastError = cameraListError;
      }
    }
  }

  if (!started) {
    isScannerStarting = false;
    isScannerRunning = false;
    if (requestToken !== scannerStartToken) {
      updateCameraToggleButton();
      if (cameraRequestedOn && isScannerScreenActive()) window.setTimeout(startCameraScanner, 0);
      return;
    }
    cameraRequestedOn = false;
    console.warn("Camera start failed:", lastError);
    setCameraStatus(getCameraErrorStatusKey(lastError));
    return;
  }

  if (requestToken !== scannerStartToken || !cameraRequestedOn || !isScannerScreenActive()) {
    try { await html5QrCode.stop(); } catch (_) {}
    isScannerStarting = false;
    isScannerRunning = false;
    updateCameraToggleButton();
    if (cameraRequestedOn && isScannerScreenActive()) {
      window.setTimeout(startCameraScanner, 0);
    } else if (isScannerScreenActive()) {
      setCameraStatus("camera_off");
    }
    return;
  }

  isScannerStarting = false;
  isScannerRunning = true;
  setCameraStatus("camera_ready");
}

async function stopCameraScanner() {
  cameraRequestedOn = false;
  scannerStartToken += 1;
  updateCameraToggleButton();

  if (!html5QrCode || !isScannerRunning) {
    isScannerRunning = false;
    return;
  }

  try {
    await html5QrCode.stop();
  } catch (error) {
    console.warn("Camera stop failed:", error);
  } finally {
    isScannerRunning = false;
    isScannerStarting = false;
    updateCameraToggleButton();
    if (cameraRequestedOn && isScannerScreenActive()) {
      window.setTimeout(startCameraScanner, 0);
    }
  }
}

async function toggleCamera() {
  if (cameraRequestedOn) {
    await stopCameraScanner();
    if (isScannerScreenActive()) setCameraStatus("camera_off");
  } else {
    cameraRequestedOn = true;
    await startCameraScanner();
  }
}

function onBarcodeScanned(decodedText) {
  if (isProcessingScan || isbnSearchInProgress) return;
  const cleanIsbn = extractIsbnCandidate(decodedText);
  if (!cleanIsbn) return;
  isProcessingScan = true;
  if (navigator.vibrate) navigator.vibrate(100);
  stopCameraScanner().finally(() => {
    if (isScannerScreenActive()) setCameraStatus("camera_off");
    processIsbnSearch(cleanIsbn);
  });
}

function onBarcodeScanError() {}

async function handleBarcodeImageFile(event) {
  const input = event && event.target;
  const file = input && input.files && input.files[0];
  if (!file) return;

  if (!file.type || !file.type.startsWith("image/")) {
    setCameraStatus("scan_image_error");
    input.value = "";
    return;
  }
  if (typeof Html5Qrcode === "undefined") {
    setCameraStatus("camera_library_unavailable");
    input.value = "";
    return;
  }

  await stopCameraScanner();
  try {
    if (!html5QrCode) html5QrCode = makeIsbnScanner();
    setCameraStatus("scan_image_loading");
    const decodedText = await html5QrCode.scanFile(file, false);
    const cleanIsbn = extractIsbnCandidate(decodedText);
    if (!cleanIsbn) {
      setCameraStatus("scan_image_error");
      return;
    }
    isProcessingScan = true;
    await processIsbnSearch(cleanIsbn);
  } catch (error) {
    console.info("Image barcode scan did not find an ISBN.", error);
    setCameraStatus("scan_image_error");
  } finally {
    input.value = "";
  }
}

function normalizeIsbn(inputStr) {
  if (!inputStr) return "";
  return String(inputStr)
    .trim()
    .replace(/^(?:ISBN(?:-1[03])?|EAN)[-:\s]*/i, "")
    .replace(/[^0-9Xx]/g, "")
    .toUpperCase();
}

function extractIsbnCandidate(inputText) {
  const normalized = normalizeIsbn(inputText);
  if (isValidIsbn(normalized)) return normalized;

  const digits = normalized.replace(/[^0-9X]/g, "");
  for (const length of [13, 10]) {
    for (let start = 0; start <= digits.length - length; start += 1) {
      const candidate = digits.slice(start, start + length);
      if (isValidIsbn(candidate)) return candidate;
    }
  }
  return "";
}

function convertIsbnTo13(inputIsbn) {
  const clean = normalizeIsbn(inputIsbn);
  if (!isValidIsbn(clean)) return "";
  if (clean.length === 13) return clean;

  const prefixAndBody = "978" + clean.slice(0, 9);
  let sum = 0;
  for (let index = 0; index < prefixAndBody.length; index += 1) {
    sum += Number(prefixAndBody[index]) * (index % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return prefixAndBody + String(checkDigit);
}

function isValidIsbn(isbn) {
  const clean = normalizeIsbn(isbn);
  if (/^\d{9}[\dX]$/.test(clean)) {
    let sum = 0;
    for (let index = 0; index < 10; index += 1) {
      const value = clean[index] === "X" ? 10 : Number(clean[index]);
      sum += value * (10 - index);
    }
    return sum % 11 === 0;
  }
  if (/^\d{13}$/.test(clean) && /^(978|979)/.test(clean)) {
    let sum = 0;
    for (let index = 0; index < 12; index += 1) {
      sum += Number(clean[index]) * (index % 2 === 0 ? 1 : 3);
    }
    return (10 - (sum % 10)) % 10 === Number(clean[12]);
  }
  return false;
}

function matchesTargetIsbn(isbnArray, targetIsbn13) {
  if (!Array.isArray(isbnArray) || !targetIsbn13) return false;
  return isbnArray.some(rawIsbn => {
    const converted = convertIsbnTo13(rawIsbn);
    return converted === targetIsbn13;
  });
}

function trimCatalogPunctuation(str) {
  if (!str) return '';
  return str.replace(/[\s,;:/\-]+$/, '').trim();
}

function cleanAuthorName(nameWithYears) {
  if (!nameWithYears) return '';
  return nameWithYears.replace(/,\s*(?:asi\s*)?\d{3,4}.*$/i, '').trim();
}

function switchSearchMode(mode) {
  const tabIsbn = document.getElementById('tab-mode-isbn');
  const tabTitle = document.getElementById('tab-mode-title');
  const formIsbn = document.getElementById('manual-isbn-form');
  const formTitle = document.getElementById('title-search-form');

  if (mode === 'title') {
    if (tabIsbn) tabIsbn.classList.remove('active');
    if (tabTitle) tabTitle.classList.add('active');
    if (formIsbn) formIsbn.classList.add('hidden');
    if (formTitle) formTitle.classList.remove('hidden');
    stopCameraScanner();
  } else {
    if (tabTitle) tabTitle.classList.remove('active');
    if (tabIsbn) tabIsbn.classList.add('active');
    if (formTitle) formTitle.classList.add('hidden');
    if (formIsbn) formIsbn.classList.remove('hidden');
  }
}

function handleManualIsbnSubmit(event) {
  event.preventDefault();
  const inputElem = document.getElementById("isbn-input");
  if (!inputElem || isbnSearchInProgress) return;

  const cleanIsbn = extractIsbnCandidate(inputElem.value);
  if (!cleanIsbn) {
    const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
    showErrorModal(t.invalid_isbn);
    return;
  }

  stopCameraScanner().finally(() => processIsbnSearch(cleanIsbn));
}

async function handleTitleSearchSubmit(event) {
  event.preventDefault();
  const inputElem = document.getElementById('title-search-input');
  if (!inputElem) return;

  const titleQuery = inputElem.value.trim();
  if (!titleQuery) {
    alert("Zadejte prosím název knihy.");
    return;
  }

  showLoadingModal("Vyhledávám vydání knihy v Knihovny.cz...");

  try {
    const editions = await searchBooksByTitleKnihovnyCz(titleQuery);
    hideLoadingModal();

    if (!editions || editions.length === 0) {
      showErrorModal(`Pro název "${escapeHtml(titleQuery)}" nebyla nalezena žádná kniha.`);
      return;
    }

    showEditionsResultModal(editions);
  } catch (err) {
    hideLoadingModal();
    showErrorModal("Chyba při vyhledávání knih dle názvu.");
  }
}

async function searchBooksByTitleKnihovnyCz(titleQuery) {
  const fields = [
    'id', 'title', 'authors', 'publishers', 'placesOfPublication',
    'publicationDates', 'physicalDescriptions', 'isbns', 'issns', 'cnb', 'formats'
  ];

  const params = new URLSearchParams({
    lookfor: titleQuery,
    type: 'Title',
    limit: '20'
  });
  for (const field of fields) {
    params.append('field[]', field);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const url = 'https://www.knihovny.cz/api/v1/search?' + params.toString();
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) return [];

    const data = await response.json();
    const records = data.records ?? [];

    // Filter books only ("0/BOOKS/") as per instructions
    const bookRecords = records.filter(r => {
      const formats = r.formats ?? [];
      return formats.some(f => f.includes('0/BOOKS/'));
    });

    return bookRecords.map(rec => {
      let rawTitle = rec.title ?? rec.shortTitle ?? '';
      if (rec.subTitle) rawTitle += `: ${rec.subTitle}`;
      const title = trimCatalogPunctuation(rawTitle);

      let authorNames = [];
      if (rec.authors?.primary && typeof rec.authors.primary === 'object') {
        const primaryKeys = Object.keys(rec.authors.primary);
        authorNames.push(...primaryKeys.map(cleanAuthorName));
      }
      if (authorNames.length === 0 && rec.authors?.secondary && typeof rec.authors.secondary === 'object') {
        const secondaryKeys = Object.keys(rec.authors.secondary);
        authorNames.push(...secondaryKeys.map(cleanAuthorName));
      }
      const author = authorNames.filter(Boolean).join(', ');

      const rawPublisher = rec.publishers?.[0] ?? '';
      const publisher = trimCatalogPunctuation(rawPublisher);

      let year = '';
      const rawDateStr = rec.publicationDates?.[0] ?? '';
      const yearMatch = rawDateStr.match(/\d{4}/);
      if (yearMatch) {
        year = yearMatch[0];
      }

      const pages = rec.physicalDescriptions?.[0] ?? '';
      let cover = rec.cover ?? '';
      if (!cover && rec.id) {
        cover = `https://www.knihovny.cz/Cover/Show?id=${encodeURIComponent(rec.id)}&size=medium`;
      }

      const rawIsbn = rec.isbns?.[0] ?? '';
      const cleanIsbn13 = rawIsbn ? convertIsbnTo13(rawIsbn) : '';

      return {
        id: rec.id,
        isbn: cleanIsbn13 || rawIsbn,
        title: title,
        author: author,
        year: year,
        publisher: publisher,
        pages: pages,
        cover: cover
      };
    });
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn("Title search failed:", err);
    return [];
  }
}

let currentFoundEditions = [];

function showEditionsResultModal(editions) {
  currentFoundEditions = editions;
  const modal = document.getElementById('modal-editions-result');
  const listElem = document.getElementById('modal-editions-list');
  const targetSelect = document.getElementById('editions-target-library-select');

  const libs = getStoredLibraries();
  const currentLibId = getActiveLibraryId();
  if (targetSelect) {
    targetSelect.innerHTML = libs.map(l =>
      `<option value="${l.id}" ${l.id === currentLibId ? 'selected' : ''}>${escapeHtml(l.name)}</option>`
    ).join('');
  }

  let html = '';
  editions.forEach((ed, idx) => {
    const detectedGenre = detectBookGenre(ed.title, ed.author, '');
    const coverSrc = getBookCoverSrc(ed);
    const bookSvgPlaceholder = `<div class="book-cover-placeholder" style="width: 50px; height: 70px;"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg></div>`;
    const coverHtml = coverSrc
      ? `<img src="${escapeHtml(coverSrc)}" alt="Obálka: ${escapeHtml(ed.title || "Neznámý název")} — ${escapeHtml(ed.author || "Autor neuveden")}" class="edition-cover-img" data-cover-kind="edition" data-cover-edition-index="${idx}" data-cover-title="${escapeHtml(ed.title || "")}" data-cover-author="${escapeHtml(ed.author || "")}" data-cover-isbn="${escapeHtml(ed.isbn || "")}" onerror="handleCoverError(this)" />`
      : bookSvgPlaceholder;

    html += `
      <div class="edition-card-item">
        ${coverHtml}
        <div style="flex: 1; min-width: 0;">
          <h4 style="font-size: 14px; font-weight: 800; margin-bottom: 2px;">${escapeHtml(ed.title)}</h4>
          <div style="font-size: 12px; color: var(--accent-color); font-weight: 600;">${escapeHtml(ed.author || 'Autor neuveden')}</div>
          <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
            ${ed.year ? `<span>Rok: ${escapeHtml(ed.year)}</span>` : ''}
            ${ed.publisher ? `<span> • ${escapeHtml(ed.publisher)}</span>` : ''}
            ${ed.pages ? `<span> • ${escapeHtml(ed.pages)}</span>` : ''}
          </div>
          ${ed.isbn ? `<div style="font-size: 11px; color: var(--text-muted); margin-top: 1px;">ISBN: ${escapeHtml(ed.isbn)}</div>` : ''}
          <div style="margin-top: 4px;">
            <span class="genre-badge" style="background-color: ${detectedGenre.color}; color: ${detectedGenre.textColor || '#FFF'}; font-size: 10px; padding: 1px 6px;">
              ${escapeHtml(detectedGenre.name)}
            </span>
          </div>
        </div>
        <button class="chunky-btn primary-btn mini-btn" onclick="saveSelectedEdition(${idx})" style="white-space: nowrap;">
          + Uložit
        </button>
      </div>
    `;
  });

  listElem.innerHTML = html;
  if (modal) modal.classList.remove('hidden');
  listElem.querySelectorAll(".edition-cover-img").forEach(image => {
    const index = Number(image.dataset.coverEditionIndex);
    const edition = currentFoundEditions[index];
    if (edition && ((!edition.cover && !normalizeIsbn(edition.isbn || "")) || edition.coverSource === "generated")) {
      requestBookCoverUpgrade(edition, image, "edition", index);
    }
  });
}

function closeEditionsModal() {
  const modal = document.getElementById('modal-editions-result');
  if (modal) modal.classList.add('hidden');
  currentFoundEditions = [];
}

function saveSelectedEdition(idx) {
  const edition = currentFoundEditions[idx];
  if (!edition) return;

  const targetSelect = document.getElementById('editions-target-library-select');
  const targetLibId = targetSelect ? targetSelect.value : getActiveLibraryId();

  const detectedGenre = detectBookGenre(edition.title, edition.author, '');
  const isFav = targetLibId === DEFAULT_LIBRARY_ID;
  const initialLibIds = [targetLibId];
  if (isFav && !initialLibIds.includes(DEFAULT_LIBRARY_ID)) {
    initialLibIds.push(DEFAULT_LIBRARY_ID);
  }

  const books = getStoredBooks();
  const newEntry = {
    ...edition,
    id: 'book_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    libraryId: targetLibId,
    libraryIds: initialLibIds,
    isFavorite: isFav,
    genre: detectedGenre.id,
    addedAt: new Date().toISOString()
  };

  books.push(newEntry);
  saveStoredBooks(books);

  closeEditionsModal();
  openSpecificLibrary(targetLibId);
  const savedCard = document.querySelector('#books-list [data-book-id="' + newEntry.id + '"]');
  animateBookSaved(savedCard);
}


// --- BOOK LOOKUP ENGINE ---

function findFastIsbnMatch(isbn, settleWindowMs = 350, maxWaitMs = 6000) {
  const lookups = [
    fetchBookFromGoogleBooks(isbn),
    fetchBookFromOpenLibrary(isbn),
    fetchBookFromKnihovnyCz(isbn)
  ];

  return new Promise(resolve => {
    const matches = [];
    let settled = 0;
    let finished = false;
    let settleTimer = null;
    const deadlineTimer = window.setTimeout(finish, maxWaitMs);

    function finish() {
      if (finished) return;
      finished = true;
      window.clearTimeout(deadlineTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
      resolve(matches.reduce((best, candidate) => mergeBookData(best, candidate), null));
    }

    lookups.forEach(lookup => {
      Promise.resolve(lookup).then(book => {
        settled += 1;
        if (book && book.title) {
          matches.push(book);
          if (!settleTimer) settleTimer = window.setTimeout(finish, settleWindowMs);
        }
        if (settled === lookups.length) finish();
      }).catch(() => {
        settled += 1;
        if (settled === lookups.length) finish();
      });
    });
  });
}

async function processIsbnSearch(isbn) {
  if (isbnSearchInProgress) return;
  const cleanIsbn = normalizeIsbn(isbn);
  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;

  if (!isValidIsbn(cleanIsbn)) {
    isProcessingScan = false;
    showErrorModal(t.invalid_isbn);
    return;
  }

  isbnSearchInProgress = true;
  isProcessingScan = true;
  showLoadingModal(t.loading_text);

  try {
    const book = await findFastIsbnMatch(cleanIsbn);

    if (book && book.title) {
      currentScannedBook = book;
      showBookResultModal(book);
    } else {
      showErrorModal(t.error_unfound);
    }
  } catch (error) {
    console.warn("ISBN lookup failed:", error);
    showErrorModal(t.error_unfound);
  } finally {
    hideLoadingModal();
    isbnSearchInProgress = false;
    isProcessingScan = false;
  }
}

function mergeBookData(primary, fallback) {
  if (!primary) return fallback;
  if (!fallback) return primary;

  return {
    isbn: primary.isbn || fallback.isbn,
    title: primary.title || fallback.title || 'Neznámý název',
    author: primary.author || fallback.author || 'Neznámý autor',
    year: primary.year || fallback.year || 'Neuvedeno',
    publisher: primary.publisher || fallback.publisher || 'Neuvedeno',
    cover: primary.cover || fallback.cover || ''
  };
}

async function fetchBookFromKnihovnyCz(inputIsbn) {
  const targetIsbn13 = convertIsbnTo13(inputIsbn);
  if (!targetIsbn13) return null;

  const fields = [
    'id', 'title', 'authors', 'publishers', 'placesOfPublication',
    'publicationDates', 'physicalDescriptions', 'isbns', 'issns', 'cnb', 'formats'
  ];

  const params = new URLSearchParams({
    lookfor: targetIsbn13,
    type: 'ISN',
    limit: '10'
  });
  for (const field of fields) {
    params.append('field[]', field);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const url = 'https://www.knihovny.cz/api/v1/search?' + params.toString();
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) return null;

    const data = await response.json();
    const records = data.records ?? [];
    if (records.length === 0) return null;

    let rec = records.find(r => matchesTargetIsbn(r.isbns, targetIsbn13));
    if (!rec) return null;

    let rawTitle = rec.title ?? rec.shortTitle ?? '';
    if (rec.subTitle) rawTitle += `: ${rec.subTitle}`;
    const title = trimCatalogPunctuation(rawTitle);

    let authorNames = [];
    if (rec.authors?.primary && typeof rec.authors.primary === 'object') {
      const primaryKeys = Object.keys(rec.authors.primary);
      authorNames.push(...primaryKeys.map(cleanAuthorName));
    }
    if (authorNames.length === 0 && rec.authors?.secondary && typeof rec.authors.secondary === 'object') {
      const secondaryKeys = Object.keys(rec.authors.secondary);
      authorNames.push(...secondaryKeys.map(cleanAuthorName));
    }
    const author = authorNames.filter(Boolean).join(', ');

    const rawPublisher = rec.publishers?.[0] ?? '';
    const publisher = trimCatalogPunctuation(rawPublisher);

    let year = '';
    const rawDateStr = rec.publicationDates?.[0] ?? '';
    const yearMatch = rawDateStr.match(/\d{4}/);
    if (yearMatch) {
      year = yearMatch[0];
    }

    const pages = rec.physicalDescriptions?.[0] ?? '';
    let cover = rec.cover ?? '';
    if (!cover && rec.id) {
      cover = `https://www.knihovny.cz/Cover/Show?id=${encodeURIComponent(rec.id)}&size=medium`;
    }

    return {
      isbn: targetIsbn13,
      title: title,
      author: author,
      year: year,
      publisher: publisher,
      pages: pages,
      cnb: rec.cnb ?? '',
      cover: cover
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn("Knihovny.cz fetch failed:", err);
  }
  return null;
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;
    return await response.json();
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function fetchBookFromGoogleBooks(isbn) {
  try {
    const normalized = normalizeIsbn(isbn);
    const queryIsbn = convertIsbnTo13(normalized) || normalized;
    const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(queryIsbn)}`;
    const data = await fetchJsonWithTimeout(url);
    if (!data) return null;
    if (data && data.items && data.items.length > 0) {
      const info = data.items[0].volumeInfo;
      let cover = info.imageLinks ? (info.imageLinks.thumbnail || info.imageLinks.smallThumbnail || '').replace('http://', 'https://') : '';

      return {
        isbn: isbn,
        title: info.title || '',
        author: info.authors ? info.authors.join(', ') : '',
        year: info.publishedDate ? info.publishedDate.substring(0, 4) : '',
        publisher: info.publisher || '',
        cover: cover
      };
    }
  } catch (err) {
    console.warn("Google Books fetch failed:", err);
  }
  return null;
}

async function fetchBookFromOpenLibrary(isbn) {
  try {
    const normalized = normalizeIsbn(isbn);
    const url = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(normalized)}&format=json&jscmd=data`;
    const data = await fetchJsonWithTimeout(url);
    if (!data) return null;
    const key = `ISBN:${isbn}`;
    if (data && data[key]) {
      const bookData = data[key];
      return {
        isbn: isbn,
        title: bookData.title || '',
        author: bookData.authors ? bookData.authors.map(a => a.name).join(', ') : '',
        year: bookData.publish_date || '',
        publisher: bookData.publishers ? bookData.publishers.map(p => p.name).join(', ') : '',
        cover: bookData.cover ? (bookData.cover.medium || bookData.cover.small || '') : ''
      };
    }
  } catch (err) {
    console.warn("OpenLibrary fetch failed:", err);
  }
  return null;
}


// --- MODAL & UI HANDLERS ---

function showLoadingModal(text) {
  const modal = document.getElementById('modal-loading');
  const textElem = document.getElementById('loading-text');
  if (textElem) textElem.innerText = text || 'Vyhledávám...';
  if (modal) modal.classList.remove('hidden');
}

function hideLoadingModal() {
  const modal = document.getElementById('modal-loading');
  if (modal) modal.classList.add('hidden');
}

function showErrorModal(message) {
  const modal = document.getElementById('modal-error');
  const msgElem = document.getElementById('error-message');
  if (msgElem) msgElem.innerText = message || 'Vyskytl se problém.';
  if (modal) modal.classList.remove('hidden');
}

function closeErrorAndGoHome() {
  const modal = document.getElementById('modal-error');
  if (modal) modal.classList.add('hidden');
  isProcessingScan = false;
  stopScannerAndGoHome();
}

function showBookResultModal(book) {
  const modal = document.getElementById('modal-book-result');
  const detailsElem = document.getElementById('modal-book-details');
  const warningElem = document.getElementById('duplicate-warning');
  const actionsElem = document.getElementById('modal-actions-container');

  const existingBooks = getStoredBooks();
  const isDuplicate = existingBooks.some(b => normalizeIsbn(b.isbn) === normalizeIsbn(book.isbn));

  const coverSrc = getBookCoverSrc(book);
  const bookSvgPlaceholder = `<div class="book-cover-placeholder"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg></div>`;
  const coverHtml = coverSrc
    ? `<img src="${escapeHtml(coverSrc)}" alt="Obálka: ${escapeHtml(book.title || "Neznámý název")} — ${escapeHtml(book.author || "Autor neuveden")}" class="preview-book-cover" data-cover-kind="pending" data-cover-title="${escapeHtml(book.title || "")}" data-cover-author="${escapeHtml(book.author || "")}" data-cover-isbn="${escapeHtml(book.isbn || "")}" onerror="handleCoverError(this)" />`
    : bookSvgPlaceholder;

  const libs = getStoredLibraries();
  const currentLibId = getActiveLibraryId();

  let libOptionsHtml = libs.map(l =>
    `<option value="${l.id}" ${l.id === currentLibId ? 'selected' : ''}>${escapeHtml(l.name)}</option>`
  ).join('');

  const detectedGenre = detectBookGenre(book.title, book.author, book.description || '');

  detailsElem.innerHTML = `
    <div class="preview-book-card">
      ${coverHtml}
      <div class="preview-book-details">
        <h4 class="preview-title">${escapeHtml(book.title || 'Neznámý název')}</h4>
        <div class="preview-author">${escapeHtml(book.author || 'Neznámý autor')}</div>
        <div class="preview-meta">
          ${book.year ? `<span>Rok: <strong>${escapeHtml(book.year)}</strong></span>` : ''}
          ${book.publisher ? `<span> • ${escapeHtml(book.publisher)}</span>` : ''}
        </div>
        ${book.pages ? `<div class="preview-meta" style="margin-top: 2px;"><span>Rozsah: ${escapeHtml(book.pages)}</span></div>` : ''}
        <div class="preview-meta" style="margin-top: 4px;">
          <span>ISBN: ${escapeHtml(book.isbn)}</span>
        </div>
        <div style="margin-top: 8px;">
          <span class="genre-badge" style="background-color: ${detectedGenre.color}; color: ${detectedGenre.textColor || '#FFF'};">
            Žánr: ${escapeHtml(detectedGenre.name)}
          </span>
        </div>
      </div>
    </div>

    <div style="margin-top: 14px; text-align: left;">
      <label class="input-label" for="save-target-library-select">Uložit do knihovny:</label>
      <select id="save-target-library-select" class="chunky-select" style="width: 100%;">
        ${libOptionsHtml}
      </select>
    </div>
  `;

  if (isDuplicate) {
    warningElem.classList.remove('hidden');
    actionsElem.innerHTML = `
      <button class="chunky-btn primary-btn" onclick="saveCurrentBook(true)">
        <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg> Duplikovat
      </button>
      <button class="chunky-btn outline-btn" onclick="discardCurrentBook()">
        <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m3 3v7m6-7v7"/></svg> Zahodit
      </button>
    `;
  } else {
    warningElem.classList.add('hidden');
    actionsElem.innerHTML = `
      <button class="chunky-btn primary-btn" onclick="saveCurrentBook(false)">
        <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 3v12m-5-5 5 5 5-5M5 20h14"/></svg> Přidat do knihovny
      </button>
      <button class="chunky-btn outline-btn" onclick="discardCurrentBook()">
        <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m3 3v7m6-7v7"/></svg> Zahodit
      </button>
    `;
  }

  if ((!book.cover && !normalizeIsbn(book.isbn || "")) || book.coverSource === "generated") {
    requestBookCoverUpgrade(book, detailsElem.querySelector(".preview-book-cover"), "pending");
  }
  modal.classList.remove('hidden');
}

function discardCurrentBook() {
  const modal = document.getElementById('modal-book-result');
  if (modal) modal.classList.add('hidden');
  currentScannedBook = null;
  isProcessingScan = false;
}


// --- USER AUTH & GOOGLE SIGN-IN ---

// --- LIBRARIES & MULTI-LIBRARY MANAGEMENT ---

function getStoredLibraries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LIBRARIES);
    let libs = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(libs) || libs.length === 0) {
      libs = [{ id: DEFAULT_LIBRARY_ID, name: DEFAULT_LIBRARY_NAME, createdAt: new Date().toISOString() }];
      localStorage.setItem(STORAGE_KEY_LIBRARIES, JSON.stringify(libs));
    }
    return libs;
  } catch (e) {
    return [{ id: DEFAULT_LIBRARY_ID, name: DEFAULT_LIBRARY_NAME, createdAt: new Date().toISOString() }];
  }
}

function saveStoredLibraries(libs) {
  try {
    localStorage.setItem(STORAGE_KEY_LIBRARIES, JSON.stringify(libs));
  } catch (e) {
    console.error("Error saving libraries:", e);
  }
}

function getActiveLibraryId() {
  return localStorage.getItem(STORAGE_KEY_ACTIVE_LIB) || DEFAULT_LIBRARY_ID;
}

function setActiveLibraryId(libId) {
  activeLibraryId = libId;
  localStorage.setItem(STORAGE_KEY_ACTIVE_LIB, libId);
}

let selectedLibraryIcon = "folder";
let selectedLibraryColor = "green";
let selectedLibraryImage = "";
let editingLibraryId = null;
const LIBRARY_COLOR_PALETTE = {
  pink: "#e8a7bb",
  blue: "#9fc5df",
  yellow: "#ecd17d",
  green: "#afd0a5",
  orange: "#efb27b",
  purple: "#c0adde"
};

function renderLibraryPresetIcon(icon) {
  const paths = {
    folder: '<path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M3 5h18v3H3zM4 10h4v8H4zM10 9h4v9h-4zM16 11h4v7h-4zM2 21h20"/>',
    book: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M5 3.5h13a2 2 0 0 1 2 2v15H7a2 2 0 0 1-2-2zM5 18.5a2 2 0 0 1 2-2h13M9 7h7"/>',
    star: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
    leaf: '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M20 4c-9 0-14 3.4-14 10a6 6 0 0 0 6 6c6.6 0 8-7 8-16ZM4 21l9-9"/>'
  };
  return '<svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true">' + (paths[icon] || paths.folder) + '</svg>';
}

function updateLibraryIconGallery() {
  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;
  document.querySelectorAll(".library-color-choice").forEach(button => {
    const color = button.dataset.libraryColor;
    button.classList.toggle("is-selected", color === selectedLibraryColor);
    button.setAttribute("aria-label", t["color_" + color] || color);
    button.title = t["color_" + color] || color;
  });
  const preview = document.getElementById("library-image-preview");
  if (!preview) return;
  preview.innerHTML = selectedLibraryImage
    ? '<img src="' + escapeHtml(selectedLibraryImage) + '" alt="Náhled obrázku knihovny">'
    : '<span class="library-color-preview" style="--library-color:' + (LIBRARY_COLOR_PALETTE[selectedLibraryColor] || LIBRARY_COLOR_PALETTE.green) + '"></span><span>' + escapeHtml(t.library_color_preview || "Barva složky") + '</span>';
}

function selectLibraryIcon(color) {
  selectedLibraryColor = Object.prototype.hasOwnProperty.call(LIBRARY_COLOR_PALETTE, color) ? color : "green";
  selectedLibraryIcon = "folder";
  selectedLibraryImage = "";
  const fileInput = document.getElementById("library-image-file");
  if (fileInput) fileInput.value = "";
  updateLibraryIconGallery();
}

function handleLibraryImageSelection(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    alert("Vyberte prosím obrázek.");
    return;
  }
  const reader = new FileReader();
  reader.onload = loadEvent => {
    const image = new Image();
    image.onload = () => {
      const maxSide = 320;
      const ratio = Math.min(1, maxSide / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const context = canvas.getContext("2d");
      context.fillStyle = "#f7f4e9";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      selectedLibraryImage = canvas.toDataURL("image/jpeg", 0.82);
      updateLibraryIconGallery();
    };
    image.onerror = () => alert("Obrázek se nepodařilo načíst.");
    image.src = loadEvent.target.result;
  };
  reader.onerror = () => alert("Soubor se nepodařilo načíst.");
  reader.readAsDataURL(file);
}

function resetLibraryEditor() {
  editingLibraryId = null;
  selectedLibraryIcon = "folder";
  selectedLibraryColor = "green";
  selectedLibraryImage = "";
  const input = document.getElementById("new-library-name-input");
  const fileInput = document.getElementById("library-image-file");
  const title = document.getElementById("library-modal-title");
  const saveLabel = document.getElementById("library-save-label");
  if (input) input.value = "";
  if (fileInput) fileInput.value = "";
  if (title) title.textContent = "Vytvořit novou knihovnu";
  if (saveLabel) saveLabel.textContent = "Vytvořit knihovnu";
  updateLibraryIconGallery();
}

function openCreateLibraryModal() {
  resetLibraryEditor();
  const modal = document.getElementById("modal-create-library");
  if (modal) modal.classList.remove("hidden");
}

function openEditLibraryModal(libId, event) {
  if (event) event.stopPropagation();
  const library = getStoredLibraries().find(item => item.id === libId);
  if (!library) return;
  editingLibraryId = libId;
  selectedLibraryIcon = "folder";
  selectedLibraryColor = Object.prototype.hasOwnProperty.call(LIBRARY_COLOR_PALETTE, library.color) ? library.color : "green";
  selectedLibraryImage = library.image || "";
  const input = document.getElementById("new-library-name-input");
  const fileInput = document.getElementById("library-image-file");
  const title = document.getElementById("library-modal-title");
  const saveLabel = document.getElementById("library-save-label");
  if (input) input.value = library.name;
  if (fileInput) fileInput.value = "";
  if (title) title.textContent = "Upravit knihovnu";
  if (saveLabel) saveLabel.textContent = "Uložit změny";
  updateLibraryIconGallery();
  const modal = document.getElementById("modal-create-library");
  if (modal) modal.classList.remove("hidden");
}

function closeCreateLibraryModal() {
  const modal = document.getElementById("modal-create-library");
  if (modal) modal.classList.add("hidden");
  resetLibraryEditor();
}

function handleCreateLibrarySubmit(event) {
  event.preventDefault();
  const input = document.getElementById("new-library-name-input");
  const name = input ? input.value.trim() : "";
  if (!name) return;
  const libraries = getStoredLibraries();
  if (editingLibraryId) {
    const library = libraries.find(item => item.id === editingLibraryId);
    if (!library) return;
    library.name = name;
    library.icon = "folder";
    library.color = selectedLibraryColor;
    library.image = selectedLibraryImage;
    library.modifiedAt = new Date().toISOString();
  } else {
    libraries.push({
      id: "lib_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
      name,
      icon: "folder",
      color: selectedLibraryColor,
      image: selectedLibraryImage,
      createdAt: new Date().toISOString()
    });
  }
  saveStoredLibraries(libraries);
  closeCreateLibraryModal();
  renderLibrarySelector();
}

function openSpecificLibrary(libId) {
  setActiveLibraryId(libId);
  selectedGenreFilter = 'all';
  navigateTo('screen-library');
}

function renderLibrarySelector() {
  const gridElem = document.getElementById('libraries-grid');
  if (!gridElem) return;

  const libs = getStoredLibraries();
  const books = getStoredBooks();

  let html = '';
  libs.forEach(lib => {
    const libBooks = books.filter(b => {
      const libIds = Array.isArray(b.libraryIds) ? b.libraryIds : [b.libraryId || DEFAULT_LIBRARY_ID];
      if (lib.id === DEFAULT_LIBRARY_ID && b.isFavorite) return true;
      return libIds.includes(lib.id);
    });

    const iconKey = "folder";
    const colorKey = Object.prototype.hasOwnProperty.call(LIBRARY_COLOR_PALETTE, lib.color) ? lib.color : "green";
    const libraryVisual = lib.image
      ? '<div class="library-card-icon library-photo-icon"><img src="' + escapeHtml(lib.image) + '" alt="" loading="lazy"></div>'
      : '<div class="library-card-icon library-folder-art icon-' + iconKey + ' color-' + colorKey + '" aria-hidden="true"><span class="folder-book folder-book-one"></span><span class="folder-book folder-book-two"></span><span class="folder-book folder-book-three"></span><span class="library-icon-stamp">' + renderLibraryPresetIcon(iconKey) + '</span><svg class="folder-front" viewBox="0 0 120 88"><path d="M7 26h42l9 10h47a7 7 0 0 1 7 7v35a7 7 0 0 1-7 7H15a8 8 0 0 1-8-8V26Z" fill="currentColor"/><path d="m9 45 7-6h91l-8 36H13L9 45Z" fill="rgba(255,255,255,.28)"/></svg></div>';

    html += `
      <div class="library-card-item" onclick="openSpecificLibrary('${lib.id}')">
        ${libraryVisual}
        <div class="library-card-info">
          <h3 class="library-card-title">${escapeHtml(lib.name)}</h3>
          <span class="library-card-count">${formatBookCount(libBooks.length, getCurrentLang())}</span>
          <button class="library-edit-btn" type="button" onclick="openEditLibraryModal('${lib.id}', event)" title="Upravit vzhled knihovny" aria-label="Upravit vzhled knihovny"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 4 1.5 1.2-1.5 2.6-1.8-.5a7 7 0 0 1-1.5.9l-.3 1.9h-3l-.3-1.9a7 7 0 0 1-1.5-.9l-1.8.5-1.5-2.6L8 12l-1.5-1.2L8 8.2l1.8.5a7 7 0 0 1 1.5-.9l.3-1.9h3l.3 1.9a7 7 0 0 1 1.5.9l1.8-.5 1.5 2.6L20 12Z"/></svg></button>
        </div>
        <div class="library-card-arrow" aria-hidden="true"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14m-6-6 6 6-6 6"/></svg></div>
      </div>
    `;
  });

  gridElem.innerHTML = html;
  renderGenreLegendMap();
}

function toggleGenreLegend() {
  const contentWrapper = document.getElementById('legend-content-wrapper');
  const arrowIcon = document.getElementById('legend-arrow-icon');
  if (!contentWrapper) return;

  if (contentWrapper.classList.contains('hidden')) {
    contentWrapper.classList.remove('hidden');
    if (arrowIcon) arrowIcon.innerText = '▲';
  } else {
    contentWrapper.classList.add('hidden');
    if (arrowIcon) arrowIcon.innerText = '▼';
  }
}

function renderGenreLegendMap() {
  const legendGrid = document.getElementById('genre-legend-grid');
  if (!legendGrid) return;

  let html = '';
  BOOK_GENRES.forEach(genre => {
    const textColor = genre.textColor || '#FFFFFF';
    html += `
      <div class="legend-item" style="border-left: 6px solid ${genre.color};">
        <span class="genre-pill" style="background-color: ${genre.color}; color: ${textColor}; font-weight: 800;">${escapeHtml(genre.name)}</span>
        <p class="legend-desc">${escapeHtml(genre.description)}</p>
      </div>
    `;
  });

  legendGrid.innerHTML = html;
}


// --- LOCAL STORAGE & BOOK MANAGEMENT ---

function getStoredBooks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BOOKS);
    const books = raw ? JSON.parse(raw) : [];
    // Ensure all legacy books have genre, libraryIds array, and isFavorite flag
    books.forEach(b => {
      if (!b.libraryIds) {
        b.libraryIds = b.libraryId ? [b.libraryId] : [DEFAULT_LIBRARY_ID];
      }
      if (typeof b.isFavorite === 'undefined') {
        b.isFavorite = b.libraryIds.includes(DEFAULT_LIBRARY_ID);
      }
      if (!b.genre) {
        const detected = detectBookGenre(b.title, b.author, b.description || '');
        b.genre = detected.id;
      }
    });
    return books;
  } catch (e) {
    return [];
  }
}

function saveStoredBooks(books) {
  try {
    localStorage.setItem(STORAGE_KEY_BOOKS, JSON.stringify(books));
    updateMenuBookCount();
  } catch (e) {
    console.error("Error saving books:", e);
  }
}

function getActionFeedbackMessage(key) {
  const messages = {
    cs: {
      saved: "Uloženo",
      favoriteAdded: "Přidáno do oblíbených",
      favoriteRemoved: "Odebráno z oblíbených",
      librariesUpdated: "Knihovny aktualizovány",
      reviewSaved: "Hodnocení uloženo"
    },
    en: {
      saved: "Saved",
      favoriteAdded: "Added to favorites",
      favoriteRemoved: "Removed from favorites",
      librariesUpdated: "Libraries updated",
      reviewSaved: "Review saved"
    },
    pl: {
      saved: "Zapisano",
      favoriteAdded: "Dodano do ulubionych",
      favoriteRemoved: "Usunięto z ulubionych",
      librariesUpdated: "Zaktualizowano biblioteki",
      reviewSaved: "Zapisano ocenę"
    }
  };
  const lang = getCurrentLang();
  return (messages[lang] || messages.cs)[key] || messages.cs.saved;
}

function showActionFeedback(key) {
  if (!document.body) return;

  let region = document.getElementById("app-feedback-region");
  if (!region) {
    region = document.createElement("div");
    region.id = "app-feedback-region";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    region.setAttribute("aria-atomic", "true");
    document.body.appendChild(region);
  }

  const toast = document.createElement("div");
  toast.className = "app-feedback-toast";
  const mark = document.createElement("span");
  mark.className = "app-feedback-mark";
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="m5 12 4 4L19 6"/></svg>';
  const label = document.createElement("span");
  label.textContent = getActionFeedbackMessage(key);
  toast.append(mark, label);
  region.replaceChildren(toast);

  window.setTimeout(() => {
    if (!toast.isConnected) return;
    toast.classList.add("is-leaving");
    window.setTimeout(() => toast.remove(), 220);
  }, 1900);
}

function animateBookSaved(element) {
  showActionFeedback("saved");
  if (!element) return;

  element.classList.remove("book-save-impact");
  element.querySelector(".book-save-confirmation")?.remove();
  void element.offsetWidth;
  element.classList.add("book-save-impact");

  const confirmation = document.createElement("span");
  confirmation.className = "book-save-confirmation";
  confirmation.setAttribute("aria-hidden", "true");
  confirmation.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="m5 12 4 4L19 6"/></svg><span>' + getActionFeedbackMessage("saved") + '</span>';
  element.appendChild(confirmation);

  window.setTimeout(() => element.classList.remove("book-save-impact"), 820);
  window.setTimeout(() => confirmation.remove(), 1750);
}

function saveCurrentBook(isDuplicateAllowed = false) {
  if (!currentScannedBook) return;

  const targetLibSelect = document.getElementById('save-target-library-select');
  const targetLibId = targetLibSelect ? targetLibSelect.value : getActiveLibraryId();

  const detectedGenre = detectBookGenre(currentScannedBook.title, currentScannedBook.author, currentScannedBook.description || '');

  const isFav = targetLibId === DEFAULT_LIBRARY_ID;
  const initialLibIds = [targetLibId];
  if (isFav && !initialLibIds.includes(DEFAULT_LIBRARY_ID)) {
    initialLibIds.push(DEFAULT_LIBRARY_ID);
  }

  const books = getStoredBooks();
  const newEntry = {
    ...currentScannedBook,
    id: 'book_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
    libraryId: targetLibId,
    libraryIds: initialLibIds,
    isFavorite: isFav,
    genre: detectedGenre.id,
    addedAt: new Date().toISOString()
  };

  books.push(newEntry);
  saveStoredBooks(books);

  discardCurrentBook();
  openSpecificLibrary(targetLibId);
  const savedCard = document.querySelector('#books-list [data-book-id="' + newEntry.id + '"]');
  animateBookSaved(savedCard);
}

function toggleBookFavorite(bookId, event) {
  if (event) event.stopPropagation();

  const books = getStoredBooks();
  const book = books.find(b => b.id === bookId);
  if (!book) return;

  book.isFavorite = !book.isFavorite;
  const isFavorite = book.isFavorite;

  if (!Array.isArray(book.libraryIds)) {
    book.libraryIds = [book.libraryId || DEFAULT_LIBRARY_ID];
  }

  if (book.isFavorite) {
    if (!book.libraryIds.includes(DEFAULT_LIBRARY_ID)) {
      book.libraryIds.push(DEFAULT_LIBRARY_ID);
    }
  }

  saveStoredBooks(books);
  renderLibrary();

  const favoriteCard = document.querySelector('#books-list [data-book-id="' + bookId + '"]');
  const favoriteButton = favoriteCard && favoriteCard.querySelector(".fav-heart-btn");
  if (favoriteButton) {
    favoriteButton.classList.remove("favorite-pop");
    void favoriteButton.offsetWidth;
    favoriteButton.classList.add("favorite-pop");
    window.setTimeout(() => favoriteButton.classList.remove("favorite-pop"), 520);
  }
  showActionFeedback(isFavorite ? "favoriteAdded" : "favoriteRemoved");
}

let activeManagingBookId = null;

function openManageLibrariesModal(bookId, event) {
  if (event) event.stopPropagation();

  activeManagingBookId = bookId;
  const books = getStoredBooks();
  const book = books.find(b => b.id === bookId);
  if (!book) return;

  const libs = getStoredLibraries();
  const modal = document.getElementById('modal-manage-book-libraries');
  const contentElem = document.getElementById('modal-manage-libraries-content');

  const currentLibIds = Array.isArray(book.libraryIds) ? book.libraryIds : [book.libraryId || DEFAULT_LIBRARY_ID];

  let checkboxesHtml = libs.map(lib => {
    const isChecked = currentLibIds.includes(lib.id) ? 'checked' : '';
    return `
      <label class="library-checkbox-item">
        <input type="checkbox" value="${lib.id}" ${isChecked} class="lib-checkbox" />
        <span>${escapeHtml(lib.name)}</span>
      </label>
    `;
  }).join('');

  contentElem.innerHTML = `
    <div style="margin-bottom: 12px;">
      <strong style="font-size: 15px; color: var(--accent-color);">${escapeHtml(book.title)}</strong>
      <p style="font-size: 13px; color: var(--text-muted);">Zaškrtněte knihovny, ve kterých má být tato kniha uložena:</p>
    </div>

    <div class="library-checkbox-list">
      ${checkboxesHtml}
    </div>
  `;

  if (modal) modal.classList.remove('hidden');
}

function closeManageLibrariesModal() {
  const modal = document.getElementById('modal-manage-book-libraries');
  if (modal) modal.classList.add('hidden');
  activeManagingBookId = null;
}

function saveBookLibrariesSelection() {
  if (!activeManagingBookId) return;

  const books = getStoredBooks();
  const book = books.find(b => b.id === activeManagingBookId);
  if (!book) return;

  const checkboxes = document.querySelectorAll('.lib-checkbox');
  const selectedLibIds = [];
  checkboxes.forEach(cb => {
    if (cb.checked) {
      selectedLibIds.push(cb.value);
    }
  });

  if (selectedLibIds.length === 0) {
    alert("Vyberte prosím alespoň jednu knihovnu.");
    return;
  }

  book.libraryIds = selectedLibIds;
  book.libraryId = selectedLibIds[0];

  if (selectedLibIds.includes(DEFAULT_LIBRARY_ID)) {
    book.isFavorite = true;
  }

  saveStoredBooks(books);
  closeManageLibrariesModal();
  renderLibrary();
  showActionFeedback("librariesUpdated");
}

function deleteBookById(bookId) {
  if (confirm("Opravdu chcete tuto knihu odebrat z knihovny?")) {
    const books = getStoredBooks().filter(book => book.id !== bookId);
    saveStoredBooks(books);
    kbCloseBook();
    renderLibrary();
  }
}

function confirmClearLibrary() {
  const books = getStoredBooks();
  if (books.length === 0) return;

  if (confirm("Opravdu chcete vymazat celou svou knihovnu? Tato akce je nevratná.")) {
    saveStoredBooks([]);
    renderLibrary();
  }
}

function formatBookCount(count, lang) {
  if (lang === 'cs') {
    if (count === 1) return `1 kniha`;
    if (count >= 2 && count <= 4) return `${count} knihy`;
    return `${count} knih`;
  } else if (lang === 'pl') {
    if (count === 1) return `1 książka`;
    if (count >= 2 && count <= 4) return `${count} książki`;
    return `${count} książek`;
  } else {
    if (count === 1) return `1 book`;
    return `${count} books`;
  }
}

function updateMenuBookCount() {
  const books = getStoredBooks();
  const lang = getCurrentLang();
  const countElem = document.getElementById('menu-book-count');
  const libCountElem = document.getElementById('library-count');

  const formattedLabel = formatBookCount(books.length, lang);

  if (countElem) countElem.innerText = books.length;
  if (libCountElem) libCountElem.innerText = formattedLabel;
}


// --- LIBRARY RENDER, ALPHABET SIDEBAR & SEARCH ---

function getFirstLetter(str) {
  if (!str) return '#';
  const cleanStr = str.trim().toUpperCase();
  if (cleanStr.startsWith('CH')) return 'CH';
  const first = cleanStr.charAt(0);
  return first.match(/[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]/i) ? normalizeCzechLetter(first) : '#';
}

function normalizeCzechLetter(char) {
  const map = {
    'Á':'A', 'Ä':'A',
    'Č':'Č',
    'Ď':'D',
    'É':'E', 'Ě':'E',
    'Í':'I',
    'Ň':'N',
    'Ó':'O', 'Ö':'O',
    'Ř':'Ř',
    'Š':'Š',
    'Ť':'T',
    'Ú':'U', 'Ů':'U', 'Ü':'U',
    'Ý':'Y',
    'Ž':'Ž'
  };
  return map[char] || char;
}

function selectGenreFilter(genreId) {
  selectedGenreFilter = genreId;
  renderLibrary();
}

function renderGenreTabs() {
  const tabsContainer = document.getElementById('genre-tabs-container');
  if (!tabsContainer) return;

  let html = `
    <button class="genre-tab-btn ${selectedGenreFilter === 'all' ? 'active' : ''}" onclick="selectGenreFilter('all')">
      Všechny žánry
    </button>
  `;

  BOOK_GENRES.forEach(g => {
    const isActive = selectedGenreFilter === g.id;
    const textColor = g.textColor || '#FFFFFF';

    html += `
      <button
        class="genre-tab-btn ${isActive ? 'active' : ''}"
        style="${isActive ? `background-color: ${g.color}; color: ${textColor}; border-color: ${g.color};` : `border-color: ${g.color}; color: var(--text-color);`}"
        onclick="selectGenreFilter('${g.id}')"
      >
        <span class="genre-dot" style="background-color: ${g.color};"></span> ${escapeHtml(g.name)}
      </button>
    `;
  });

  tabsContainer.innerHTML = html;
}

function renderLibrary() {
  const booksListElem = document.getElementById('books-list');
  const searchInput = document.getElementById('library-search-input');
  const libTitleElem = document.getElementById('current-library-title');

  const currentLibId = getActiveLibraryId();
  const libs = getStoredLibraries();
  const currentLib = libs.find(l => l.id === currentLibId) || { name: DEFAULT_LIBRARY_NAME };

  if (libTitleElem) libTitleElem.innerText = currentLib.name;

  renderGenreTabs();

  const query = searchInput ? searchInput.value.trim().toLowerCase() : '';
  let allBooks = getStoredBooks();

  // Filter books by active library
  let baseLibraryBooks = allBooks.filter(b => {
    const libIds = Array.isArray(b.libraryIds) ? b.libraryIds : [b.libraryId || DEFAULT_LIBRARY_ID];
    if (currentLibId === DEFAULT_LIBRARY_ID && b.isFavorite) return true;
    return libIds.includes(currentLibId);
  });

  let books = [...baseLibraryBooks];

  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;

  // Filter by genre tab
  if (selectedGenreFilter !== 'all') {
    books = books.filter(b => (b.genre || 'roman') === selectedGenreFilter);
  }

  // Filter by selected alphabet letter
  if (selectedLetterFilter) {
    books = books.filter(b => getFirstLetter(b.title) === selectedLetterFilter);
  }

  // Sort books according to currentLibrarySortMode
  if (currentLibrarySortMode === 'alpha_asc') {
    books.sort((a, b) => (a.title || '').localeCompare(b.title || '', lang, { sensitivity: 'base' }));
  } else if (currentLibrarySortMode === 'added_desc') {
    books.sort((a, b) => new Date(b.addedAt || 0) - new Date(a.addedAt || 0));
  } else if (currentLibrarySortMode === 'modified_desc') {
    books.sort((a, b) => new Date(b.modifiedAt || b.addedAt || 0) - new Date(a.modifiedAt || a.addedAt || 0));
  }
  // If 'manual', keep current array index sequence

  if (query) {
    books = books.filter(b =>
      (b.title && b.title.toLowerCase().includes(query)) ||
      (b.author && b.author.toLowerCase().includes(query)) ||
      (b.isbn && b.isbn.toLowerCase().includes(query))
    );
  }

  updateMenuBookCount();
  renderAlphabetSidebar(baseLibraryBooks);

  if (books.length === 0) {
    if (query) {
      booksListElem.innerHTML = `
        <div class="empty-library">
          <h3>${t.no_search_results}</h3>
          <p>Nenalezena žádná kniha odpovídající "<strong>${escapeHtml(query)}</strong>".</p>
        </div>
      `;
    } else if (selectedLetterFilter) {
      booksListElem.innerHTML = `
        <div class="empty-library">
          <h3>Žádné knihy na písmeno ${escapeHtml(selectedLetterFilter)}</h3>
          <p>V této knihovně zatím nemáte žádnou knihu začínající písmenem <strong>${escapeHtml(selectedLetterFilter)}</strong>.</p>
          <button class="chunky-btn secondary-btn" onclick="selectLetterFilter(null)" style="margin-top: 14px;">
            Zobrazit všechny knihy
          </button>
        </div>
      `;
    } else {
      booksListElem.innerHTML = `
        <div class="empty-library">
          <h3>${t.empty_library_title}</h3>
          <p>${t.empty_library_desc}</p>
          <button class="chunky-btn primary-btn" onclick="navigateTo('screen-scanner')" style="margin-top: 16px;">
            ${t.scan_first_book_btn}
          </button>
        </div>
      `;
    }
    return;
  }

  let html = '';
  let currentLetterGroup = '';

  books.forEach(book => {
    const letter = getFirstLetter(book.title);
    const idAnchor = `letter-group-${letter}`;

    let anchorAttr = '';
    if (letter !== currentLetterGroup) {
      currentLetterGroup = letter;
      anchorAttr = `id="${idAnchor}"`;
    }

    const coverSrc = getBookCoverSrc(book);
    const bookSvgPlaceholder = `<div class="book-cover-placeholder"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg></div>`;
    const coverHtml = coverSrc
      ? `<img src="${escapeHtml(coverSrc)}" alt="Obálka" class="book-cover" data-book-kind="saved" data-book-id="${escapeHtml(book.id)}" data-cover-title="${escapeHtml(book.title || "")}" data-cover-author="${escapeHtml(book.author || "")}" onerror="handleCoverError(this)" loading="lazy" />`
      : bookSvgPlaceholder;

    const yearStr = book.year ? escapeHtml(book.year) : '';
    const publisherStr = book.publisher ? escapeHtml(book.publisher) : '';
    const pagesStr = book.pages ? escapeHtml(book.pages) : '';
    let metaText = '';
    if (yearStr && publisherStr) {
      metaText = `Rok: ${yearStr} | Nakladatelství: ${publisherStr}`;
    } else if (yearStr) {
      metaText = `Rok: ${yearStr}`;
    } else if (publisherStr) {
      metaText = `Nakladatelství: ${publisherStr}`;
    }
    if (pagesStr) {
      metaText += metaText ? ` (${pagesStr})` : pagesStr;
    }

    const bookGenre = BOOK_GENRES.find(g => g.id === (book.genre || 'roman')) || BOOK_GENRES[0];
    const textColor = bookGenre.textColor || '#FFFFFF';

    const isFav = !!book.isFavorite;

    const isManualSort = currentLibrarySortMode === 'manual';

    html += `
      <div class="book-card" data-book-id="${escapeHtml(book.id)}" ${anchorAttr}>
        ${coverHtml}
        <div class="book-info">
          <div class="book-title">${escapeHtml(book.title || 'Neznámý název')}</div>
          <div class="book-author">${escapeHtml(book.author || 'Neznámý autor')}</div>
          <div style="margin: 4px 0 2px 0; display: flex; align-items: center; gap: 6px;">
            <span class="genre-badge" style="background-color: ${bookGenre.color}; color: ${textColor}; font-size: 11px; padding: 2px 7px; border-radius: 6px; font-weight: 700; display: inline-block;">
              ${escapeHtml(bookGenre.name)}
            </span>
            ${isManualSort ? `
              <div style="display: inline-flex; gap: 2px; margin-left: 4px;">
                <button class="manual-reorder-btn" onclick="moveBookInLibrary('${book.id}', -1, event)" title="Posunout nahoru"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" d="M12 19V5m-6 6 6-6 6 6"/></svg></button>
                <button class="manual-reorder-btn" onclick="moveBookInLibrary('${book.id}', 1, event)" title="Posunout dolů"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" d="M12 5v14m6-6-6 6-6-6"/></svg></button>
              </div>
            ` : ''}
          </div>
          ${metaText ? `<div class="book-meta"><span>${metaText}</span></div>` : ''}
        </div>
        <div class="book-actions-col">
          <button class="fav-heart-btn ${isFav ? 'is-favorite' : ''}" onclick="toggleBookFavorite('${book.id}', event)" title="${isFav ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}">
            ${isFav ? '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M12 21s-7.2-4.5-9.4-9C.2 7.1 2.5 3.8 6.2 3.8c2.2 0 3.8 1.3 4.8 2.7 1-1.4 2.6-2.7 4.8-2.7 3.7 0 6 3.3 3.6 8.2C19.2 16.5 12 21 12 21Z"/></svg>' : '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 21s-7.2-4.5-9.4-9C.2 7.1 2.5 3.8 6.2 3.8c2.2 0 3.8 1.3 4.8 2.7-1-1.4-2.6-2.7-4.8-2.7-3.7 0-6 3.3-3.6 8.2C4.8 16.5 12 21 12 21Z"/></svg>'}
          </button>
          <button class="manage-libs-btn" onclick="openManageLibrariesModal('${book.id}', event)" title="Zařadit do knihoven">
            <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 5.5h8l2 2h8v11H3zM7 11h10M7 14h7"/></svg>
          </button>
          <button class="share-book-btn" onclick="shareBookWithFriend('${book.id}')" title="Poslat knihu příteli">
            <svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92 1.61 0 2.92-1.31 2.92-2.92s-1.31-2.92-2.92-2.92z"/></svg>
          </button>
          <button class="delete-book-btn" onclick="deleteBookById('${book.id}')" title="Odebrat knihu">
            <svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
          </button>
        </div>
      </div>
    `;
  });

  booksListElem.innerHTML = html;
}

function renderAlphabetSidebar(allLibraryBooks) {
  const sidebarElem = document.getElementById('alphabet-sidebar');
  if (!sidebarElem) return;

  const presentLetters = new Set();
  allLibraryBooks.forEach(b => {
    presentLetters.add(getFirstLetter(b.title));
  });

  let html = '';
  const isAllActive = !selectedLetterFilter ? 'selected' : '';
  html += `
    <button class="alpha-letter ${isAllActive}" onclick="selectLetterFilter(null)" title="Všechny knihy">
      *
    </button>
  `;

  CZECH_ALPHABET.forEach(lettr => {
    const isPresent = presentLetters.has(lettr);
    const isSelected = selectedLetterFilter === lettr;
    let classes = 'alpha-letter';
    if (isSelected) classes += ' selected';
    else if (isPresent) classes += ' active';

    html += `
      <button
        class="${classes}"
        onclick="selectLetterFilter('${lettr}')"
        ${!isPresent ? 'disabled style="opacity: 0.25; cursor: default;"' : ''}
        title="Knihy začínající na ${lettr}"
      >
        ${lettr}
      </button>
    `;
  });

  sidebarElem.innerHTML = html;
}

function selectLetterFilter(letter) {
  if (selectedLetterFilter === letter) {
    selectedLetterFilter = null;
  } else {
    selectedLetterFilter = letter;
  }
  renderLibrary();
}

function scrollToLetter(letter) {
  selectLetterFilter(letter);
}

function filterLibraryBooks() {
  const searchInput = document.getElementById('library-search-input');
  const clearBtn = document.getElementById('clear-search-btn');
  if (clearBtn) {
    if (searchInput.value.length > 0) {
      clearBtn.classList.remove('hidden');
    } else {
      clearBtn.classList.add('hidden');
    }
  }
  renderLibrary();
}

function clearLibrarySearch() {
  const searchInput = document.getElementById('library-search-input');
  if (searchInput) searchInput.value = '';
  filterLibraryBooks();
}

function shareBookWithFriend(bookId) {
  const book = getStoredBooks().find(item => item.id === bookId);
  if (!book) return;
  const shareData = {
    title: `Kniha: ${book.title}`,
    text: `Ahoj! Posílám ti tip na knihu z Knihovníčka: ${book.title} (${book.author || 'Autor neuveden'}). Checkni ji!`,
    url: `${window.location.href.split('#')[0]}?isbn=${encodeURIComponent(book.isbn || '')}`
  };
  if (navigator.share) navigator.share(shareData).catch(() => {});
  else alert("Sdílení není v tomto prohlížeči dostupné.");
}

function shareAppWithFriends() {
  const shareData = { title: "Knihovníček", text: "Připoj se ke mně v aplikaci Knihovníček!", url: window.location.href.split('#')[0] };
  if (navigator.share) navigator.share(shareData).catch(() => {});
  else alert("Sdílení není v tomto prohlížeči dostupné.");
}

// --- RECOMMENDED BOOKS & REVIEWS ---

function getStoredReviews() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REVIEWS);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveReview(bookId, stars, comment) {
  const reviewsMap = getStoredReviews();
  if (!reviewsMap[bookId]) {
    reviewsMap[bookId] = [];
  }

  reviewsMap[bookId].unshift({
    stars: stars,
    comment: comment,
    date: new Date().toLocaleDateString('cs-CZ')
  });

  try {
    localStorage.setItem(STORAGE_KEY_REVIEWS, JSON.stringify(reviewsMap));
    showActionFeedback("reviewSaved");
  } catch (e) {
    console.error("Error saving review:", e);
  }
}

function renderMonthlyBooks() {
  const listContainer = document.getElementById('monthly-books-list');
  if (!listContainer) return;
  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;
  const reviewsMap = getStoredReviews();
  let html = '';
  RECOMMENDED_BOOKS.forEach(book => {
    const bookReviews = reviewsMap[book.id] || [];
    const average = bookReviews.length
      ? bookReviews.reduce((sum, review) => sum + (Number(review.stars) || 0), 0) / bookReviews.length
      : 0;
    const reviewCount = bookReviews.length;
    const reviewCountText = reviewCount === 1
      ? t.rating_reviews_one
      : reviewCount + " " + t.rating_reviews_many;
    const summaryStars = [1,2,3,4,5].map(star =>
      '<svg class="rating-summary-star ' + (star <= Math.round(average) ? 'is-filled' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>'
    ).join('');
    let reviewsHtml = '';
    if (reviewCount) {
      reviewsHtml = bookReviews.map(review => {
        const stars = [1,2,3,4,5].map(star =>
          '<svg class="review-star-small ' + (star <= Number(review.stars) ? 'is-filled' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>'
        ).join('');
        return '<article class="review-item"><div class="review-item-header"><span class="review-stars">' + stars + '</span><time>' + escapeHtml(review.date || '') + '</time></div><p class="review-text">' + escapeHtml(review.comment || '') + '</p></article>';
      }).join('');
    } else {
      reviewsHtml = '<p class="input-hint no-reviews-message">' + escapeHtml(t.no_reviews_yet) + '</p>';
    }

    const coverSrc = getBookCoverSrc(book);
    const bookSvgPlaceholder = '<div class="book-cover-placeholder book-cover"><svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4zM6 4h5v8l-2.5-1.5L6 12z"/></svg></div>';
    const coverHtml = coverSrc
      ? '<img src="' + escapeHtml(coverSrc) + '" alt="Obálka" class="book-cover" data-book-kind="recommended" data-book-id="' + escapeHtml(book.id) + '" data-cover-title="' + escapeHtml(book.title) + '" data-cover-author="' + escapeHtml(book.author || "") + '" onerror="handleCoverError(this)" loading="lazy">'
      : bookSvgPlaceholder;
    const detailText = book.description ? '<p class="recommendation-description">' + escapeHtml(book.description) + '</p>' : '';

    html += '<article class="monthly-book-card">' +
      '<div class="recommendation-book-main">' + coverHtml +
        '<div class="recommendation-book-info"><div class="book-title">' + escapeHtml(book.title) + '</div>' +
        '<div class="book-author">' + escapeHtml(book.author) + '</div>' +
        '<div class="book-meta"><span>' + escapeHtml(book.publisher || '') + (book.year ? ' (' + escapeHtml(book.year) + ')' : '') + '</span>' +
        (book.genre ? '<span class="genre-badge">' + escapeHtml(book.genre) + '</span>' : '') + '</div>' +
        detailText +
        '<div class="book-rating-summary" aria-label="' + escapeHtml(t.rating_input_title) + '">' +
          '<span class="rating-summary-stars">' + summaryStars + '</span>' +
          (reviewCount ? '<strong>' + average.toFixed(1) + '</strong><span>' + escapeHtml(reviewCountText) + '</span>' : '<span class="rating-not-yet">' + escapeHtml(t.rating_none) + '</span>') +
        '</div></div></div>' +
      '<section class="comment-input-area review-composer-card">' +
        '<h4>' + escapeHtml(t.rating_input_title) + '</h4>' +
        '<div class="star-rating-picker" id="stars-picker-' + escapeHtml(book.id) + '" role="group" aria-label="' + escapeHtml(t.rating_input_title) + '">' +
          [1,2,3,4,5].map(star => '<button type="button" class="star-btn" aria-label="' + star + ' / 5" data-star="' + star + '" onclick="selectStarRating(\'' + escapeHtml(book.id) + '\', ' + star + ')"><svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg></button>').join('') +
        '</div>' +
        '<textarea id="comment-text-' + escapeHtml(book.id) + '" class="comment-textarea" placeholder="' + escapeHtml(t.write_comment_placeholder) + '"></textarea>' +
        '<button type="button" class="chunky-btn primary-btn small-btn review-submit-btn" onclick="submitBookReview(\'' + escapeHtml(book.id) + '\')">' + escapeHtml(t.submit_review_btn) + '</button>' +
      '</section>' +
      (reviewCount
        ? '<details class="reviews-disclosure"><summary>' + escapeHtml(t.reviews_title) + ' <span>' + reviewCount + '</span></summary><div class="reviews-list">' + reviewsHtml + '</div></details>'
        : '<div class="reviews-list empty-reviews-list">' + reviewsHtml + '</div>') +
      '</article>';
  });
  listContainer.innerHTML = html;
}

const activeRatings = {};

function selectStarRating(bookId, stars) {
  activeRatings[bookId] = stars;
  const pickerElem = document.getElementById(`stars-picker-${bookId}`);
  if (!pickerElem) return;

  const btns = pickerElem.querySelectorAll('.star-btn');
  btns.forEach((btn, idx) => {
    if (idx < stars) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function submitBookReview(bookId) {
  const stars = activeRatings[bookId] || 5;
  const textElem = document.getElementById(`comment-text-${bookId}`);
  const commentText = textElem ? textElem.value.trim() : '';

  if (!commentText) {
    alert("Napište prosím k hodnocení i slovní komentář.");
    return;
  }

  saveReview(bookId, stars, commentText);
  if (textElem) textElem.value = '';
  renderMonthlyBooks();
}


// --- SOCIAL: FOLLOW ACCOUNTS & INVITE FRIENDS ---

function getStoredFollows() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FOLLOWS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function toggleFollowAccount(accId) {
  let follows = getStoredFollows();
  if (follows.includes(accId)) {
    follows = follows.filter(id => id !== accId);
  } else {
    follows.push(accId);
  }

  try {
    localStorage.setItem(STORAGE_KEY_FOLLOWS, JSON.stringify(follows));
  } catch (e) {
    console.error("Error saving follow state:", e);
  }

  // Refresh user profile modal button if open
  const profileModal = document.getElementById('modal-user-profile');
  if (profileModal && !profileModal.classList.contains('hidden')) {
    openUserProfileModal(accId);
  }

  renderSocialAccounts();
}

function refreshRecommendedAccounts() {
  recommendedAccountOffset = (recommendedAccountOffset + 3) % USER_PROFILES_DATABASE.length;
  renderSocialAccounts();
}

function renderProfileAvatar(name) {
  const initial = String(name || "K").trim().charAt(0).toLocaleUpperCase() || "K";
  return `<span class="avatar-initial" aria-hidden="true">${escapeHtml(initial)}</span>`;
}

function renderSocialAccounts() {
  const listContainer = document.getElementById('accounts-list');
  if (!listContainer) return;

  const follows = getStoredFollows();

  // Slice 3 current accounts based on offset
  const currentBatch = USER_PROFILES_DATABASE.slice(recommendedAccountOffset, recommendedAccountOffset + 3);

  // Check if all displayed batch accounts are followed
  const allBatchFollowed = currentBatch.length > 0 && currentBatch.every(acc => follows.includes(acc.id));

  let html = '';
  currentBatch.forEach(acc => {
    const isFollowing = follows.includes(acc.id);
    html += `
      <div class="account-item">
        <div class="account-info" onclick="openUserProfileModal('${acc.id}')" style="cursor: pointer; flex: 1;">
          <div style="display: flex; align-items: center; gap: 8px;">
            ${renderProfileAvatar(acc.name)}
            <span class="account-name">${escapeHtml(acc.name)}</span>
          </div>
          <span class="account-handle" style="margin-top: 2px;">${escapeHtml(acc.handle)} • ${escapeHtml(acc.desc)} (${acc.library ? acc.library.length : 0} knih)</span>
        </div>
        <button class="chunky-btn ${isFollowing ? 'outline-btn' : 'primary-btn'} small-btn" onclick="toggleFollowAccount('${acc.id}')">
          ${isFollowing ? 'Sledováno ✓' : '+ Sledovat'}
        </button>
      </div>
    `;
  });

  if (allBatchFollowed || currentBatch.length < 3) {
    html += `
      <div style="text-align: center; margin-top: 12px;">
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 8px;">Sledujete všechny zobrazené čtenáře!</p>
        <button class="chunky-btn primary-btn large-btn" onclick="refreshRecommendedAccounts()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M20 7v5h-5M4 17v-5h5"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/></svg> Načíst další čtenáře
        </button>
      </div>
    `;
  } else {
    html += `
      <div style="text-align: center; margin-top: 10px;">
        <button class="chunky-btn secondary-btn small-btn" onclick="refreshRecommendedAccounts()">
          <svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M20 7v5h-5M4 17v-5h5"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/></svg> Načíst další uživatele
        </button>
      </div>
    `;
  }

  listContainer.innerHTML = html;
}

function openUserProfileModal(userId) {
  const user = USER_PROFILES_DATABASE.find(u => u.id === userId);
  if (!user) return;

  const modal = document.getElementById('modal-user-profile');
  const contentElem = document.getElementById('modal-user-profile-content');
  if (!modal || !contentElem) return;

  const follows = getStoredFollows();
  const isFollowing = follows.includes(user.id);

  let booksHtml = '';
  if (user.library && user.library.length > 0) {
    user.library.forEach(b => {
      let starsSvg = '';
      for (let i = 1; i <= 5; i++) {
        starsSvg += i <= (b.rating || 5) ? '★' : '☆';
      }

      const coverSrc = b.cover ? b.cover : '';
      const bookSvgPlaceholder = `<div class="book-cover-placeholder"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg></div>`;
      const coverHtml = coverSrc
        ? `<img src="${escapeHtml(coverSrc)}" alt="Obálka" class="book-cover" onerror="handleCoverError(this)" />`
        : bookSvgPlaceholder;

      booksHtml += `
        <div class="book-card" style="margin-bottom: 10px;">
          ${coverHtml}
          <div class="book-info">
            <div class="book-title">${escapeHtml(b.title)}</div>
            <div class="book-author">${escapeHtml(b.author)}</div>
            <div class="book-meta"><span>${escapeHtml(b.publisher)} (${escapeHtml(b.year)})</span></div>
            <div style="margin-top: 4px; font-size: 13px; color: var(--star-color);">${starsSvg}</div>
            ${b.review ? `<p style="font-size: 12px; color: var(--text-muted); font-style: italic; margin-top: 2px;">„${escapeHtml(b.review)}“</p>` : ''}
          </div>
        </div>
      `;
    });
  } else {
    booksHtml = `<p style="color: var(--text-muted); text-align: center;">Tento uživatel nemá žádné knihy.</p>`;
  }

  contentElem.innerHTML = `
    <div style="text-align: center; margin-bottom: 16px;">
      <div class="profile-avatar-large">${renderProfileAvatar(user.name)}</div>
      <h3 style="font-size: 18px; font-weight: 800; color: var(--accent-color);">${escapeHtml(user.name)}</h3>
      <div style="font-size: 13px; color: var(--text-muted);">${escapeHtml(user.handle)}</div>
      <p style="font-size: 13px; margin-top: 6px;">${escapeHtml(user.desc)}</p>

      <button class="chunky-btn ${isFollowing ? 'outline-btn' : 'primary-btn'} small-btn" style="margin-top: 12px;" onclick="toggleFollowAccount('${user.id}')">
        ${isFollowing ? 'Sledováno ✓' : '+ Sledovat uživatele'}
      </button>
    </div>

    <div style="border-top: 2px solid var(--border-color); padding-top: 14px;">
      <h4 style="font-size: 15px; font-weight: 800; margin-bottom: 10px;">Knihovna uživatele (${user.library ? user.library.length : 0} knih):</h4>
      ${booksHtml}
    </div>
  `;

  modal.classList.remove('hidden');
}

function closeUserProfileModal() {
  const modal = document.getElementById('modal-user-profile');
  if (modal) modal.classList.add('hidden');
}

function inviteFriends() {
  shareAppWithFriends();
}


const GENERATED_BOOK_COVER_PALETTES = [
  { paper: "#F6E4C8", soft: "#F3D7BA", accent: "#CC9260", ink: "#4B3D34" },
  { paper: "#DCE9D6", soft: "#EDF2E6", accent: "#78986F", ink: "#364A39" },
  { paper: "#E6DFF2", soft: "#F4EFF8", accent: "#9785BB", ink: "#403951" },
  { paper: "#F3DCE3", soft: "#F7E9EC", accent: "#CE8EA1", ink: "#4F3A42" },
  { paper: "#D9EAF0", soft: "#EDF5F6", accent: "#76A6B6", ink: "#344A54" },
  { paper: "#F7E3D5", soft: "#F7EEE4", accent: "#D08965", ink: "#4E4037" }
];
const generatedBookCoverCache = new Map();

function wrapBookCoverText(value, maxChars, maxLines) {
  const words = String(value || "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return ["Neznámý název"];
  const lines = [];
  let line = "";
  let overflow = false;

  for (const word of words) {
    if (word.length > maxChars) {
      if (line) { lines.push(line); line = ""; }
      for (let offset = 0; offset < word.length; offset += maxChars - 1) {
        if (lines.length >= maxLines) { overflow = true; break; }
        const part = word.slice(offset, offset + maxChars - 1);
        const hasMore = offset + maxChars - 1 < word.length;
        lines.push(part + (hasMore ? "-" : ""));
        if (hasMore && lines.length >= maxLines) { overflow = true; break; }
      }
      if (overflow) break;
      continue;
    }
    if (!line) line = word;
    else if (line.length + word.length + 1 <= maxChars) line += " " + word;
    else { lines.push(line); line = word; }
    if (lines.length >= maxLines) { overflow = true; break; }
  }

  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; overflow = true; }
  if (!lines.length) lines.push(String(value || "Neznámý název").slice(0, maxChars));
  if (overflow) lines[maxLines - 1] = lines[maxLines - 1].replace(/[-.…]+$/, "") + "…";
  return lines.slice(0, maxLines);
}

function generatedBookCoverDataUrl(book) {
  const title = String(book && book.title || "Neznámý název").trim() || "Neznámý název";
  const author = String(book && book.author || "Autor neuveden").trim() || "Autor neuveden";
  const cacheKey = title + "|" + author;
  if (generatedBookCoverCache.has(cacheKey)) return generatedBookCoverCache.get(cacheKey);

  let hash = 2166136261;
  for (const character of cacheKey) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  const palette = GENERATED_BOOK_COVER_PALETTES[(hash >>> 0) % GENERATED_BOOK_COVER_PALETTES.length];
  const titleLines = wrapBookCoverText(title, 19, 4);
  const authorLines = wrapBookCoverText(author, 27, 2);
  const titleY = 244 - (titleLines.length - 1) * 16;
  const titleMarkup = titleLines.map((line, index) =>
    '<tspan x="180" dy="' + (index === 0 ? "0" : "34") + '">' + escapeHtml(line) + '</tspan>'
  ).join("");
  const authorMarkup = authorLines.map((line, index) =>
    '<tspan x="180" dy="' + (index === 0 ? "0" : "22") + '">' + escapeHtml(line) + '</tspan>'
  ).join("");

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 520">' +
    '<defs><linearGradient id="paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + palette.paper + '"/><stop offset="1" stop-color="' + palette.soft + '"/></linearGradient></defs>' +
    '<rect width="360" height="520" rx="22" fill="url(#paper)"/>' +
    '<rect x="14" y="14" width="332" height="492" rx="16" fill="none" stroke="' + palette.accent + '" stroke-width="2"/>' +
    '<rect x="28" y="28" width="7" height="464" rx="3.5" fill="' + palette.accent + '" opacity=".72"/>' +
    '<circle cx="284" cy="116" r="72" fill="' + palette.accent + '" opacity=".2"/>' +
    '<circle cx="284" cy="116" r="43" fill="' + palette.accent + '" opacity=".16"/>' +
    '<path d="M58 137c45-25 91-25 137 0" fill="none" stroke="' + palette.accent + '" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
    '<text x="180" y="73" text-anchor="middle" fill="' + palette.ink + '" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="700" letter-spacing="2">KNIHOVNÍČEK</text>' +
    '<line x1="64" y1="164" x2="296" y2="164" stroke="' + palette.accent + '" stroke-width="1.5" opacity=".42"/>' +
    '<text x="180" y="' + titleY + '" text-anchor="middle" fill="' + palette.ink + '" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="700">' + titleMarkup + '</text>' +
    '<line x1="108" y1="342" x2="252" y2="342" stroke="' + palette.accent + '" stroke-width="2" stroke-linecap="round" opacity=".75"/>' +
    '<text x="180" y="383" text-anchor="middle" fill="' + palette.ink + '" font-family="Arial, Helvetica, sans-serif" font-size="17" font-weight="600">' + authorMarkup + '</text>' +
    '<circle cx="180" cy="461" r="4" fill="' + palette.accent + '" opacity=".8"/>' +
    '<circle cx="197" cy="461" r="2.5" fill="' + palette.accent + '" opacity=".45"/>' +
    '<circle cx="163" cy="461" r="2.5" fill="' + palette.accent + '" opacity=".45"/>' +
    '</svg>';
  const dataUrl = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  generatedBookCoverCache.set(cacheKey, dataUrl);
  if (generatedBookCoverCache.size > 300) generatedBookCoverCache.delete(generatedBookCoverCache.keys().next().value);
  return dataUrl;
}

function sameCoverBook(left, right) {
  if (!left || !right) return false;
  const leftIsbn = normalizeIsbn(left.isbn || "");
  const rightIsbn = normalizeIsbn(right.isbn || "");
  if (leftIsbn && rightIsbn) return leftIsbn === rightIsbn;
  const sameTitle = String(left.title || "").trim().toLocaleLowerCase() === String(right.title || "").trim().toLocaleLowerCase();
  const leftAuthor = String(left.author || "").trim().toLocaleLowerCase();
  const rightAuthor = String(right.author || "").trim().toLocaleLowerCase();
  return sameTitle && (!leftAuthor || !rightAuthor || leftAuthor === rightAuthor);
}

function setBookCoverRecord(book, cover, source) {
  if (!book) return;
  book.cover = cover;
  book.coverSource = source;
  book.coverLookupCheckedAt = Date.now();
}

function persistResolvedBookCover(kind, bookId, cover, source, bookRef) {
  if (bookRef) setBookCoverRecord(bookRef, cover, source);
  const id = String(bookId || "");

  if (kind === "pending" && currentScannedBook && sameCoverBook(currentScannedBook, bookRef)) {
    setBookCoverRecord(currentScannedBook, cover, source);
  } else if (kind === "current") {
    const current = getCurrentReadingBook();
    if (current && sameCoverBook(current, bookRef)) {
      setBookCoverRecord(current, cover, source);
      storeCurrentReadingBook(current);
    }
  } else if (kind === "saved" && id) {
    const books = getStoredBooks();
    const saved = books.find(item => String(item.id) === id);
    if (saved) { setBookCoverRecord(saved, cover, source); saveStoredBooks(books); }
  } else if (kind === "recommended" && id) {
    const recommended = RECOMMENDED_BOOKS.find(item => String(item.id) === id);
    if (recommended) setBookCoverRecord(recommended, cover, source);
  } else if (kind === "edition") {
    const edition = currentFoundEditions[Number(bookId)];
    if (edition) setBookCoverRecord(edition, cover, source);
  }
}

function handleCoverError(imgElement) {
  if (!imgElement) return;
  const data = imgElement.dataset || {};
  const title = data.coverTitle || "Neznámý název";
  const author = data.coverAuthor || "Autor neuveden";
  const kind = data.coverKind || data.bookKind || "";
  const bookId = data.coverBookId || data.bookId || data.coverEditionIndex || "";
  const bookRef = { title, author, isbn: data.coverIsbn || "" };
  const fallback = generatedBookCoverDataUrl(bookRef);
  const alreadyLookedUp = data.coverTitleFallback === "tried" || data.coverTitleFallback === "done";

  imgElement.onerror = null;
  data.coverFallbackState = "generated";
  imgElement.src = fallback;
  persistResolvedBookCover(kind, bookId, fallback, "generated", bookRef);
  if (alreadyLookedUp || !title || title === "Neznámý název") return;

  data.coverTitleFallback = "tried";
  searchOpenLibraryCoverByTitle(title, author).then(url => {
    if (!url) return;
    persistResolvedBookCover(kind, bookId, url, "openlibrary", bookRef);
    if (!imgElement.isConnected) return;
    imgElement.onerror = () => {
      imgElement.onerror = null;
      data.coverFallbackState = "generated";
      imgElement.src = fallback;
      persistResolvedBookCover(kind, bookId, fallback, "generated", bookRef);
    };
    data.coverTitleFallback = "done";
    data.coverFallbackState = "remote";
    imgElement.src = url;
  }).catch(() => {});
}

function requestBookCoverUpgrade(book, imgElement, kind, bookId) {
  if (!book || !book.title) return;
  if (book.cover && book.coverSource !== "generated") return;
  if (Number(book.coverLookupCheckedAt || 0) > Date.now() - 30 * 24 * 60 * 60 * 1000) return;

  book.coverLookupCheckedAt = Date.now();
  if (!book.cover || book.coverSource === "generated") {
    book.cover = generatedBookCoverDataUrl(book);
    book.coverSource = "generated";
  }
  const fallback = book.cover;
  persistResolvedBookCover(kind, bookId, fallback, "generated", book);
  if (imgElement && imgElement.isConnected) {
    imgElement.onerror = handleCoverError;
    imgElement.dataset.coverTitleFallback = "tried";
    imgElement.dataset.coverFallbackState = "generated";
    imgElement.src = fallback;
  }

  searchOpenLibraryCoverByTitle(book.title, book.author || "").then(url => {
    if (!url) return;
    setBookCoverRecord(book, url, "openlibrary");
    persistResolvedBookCover(kind, bookId, url, "openlibrary", book);
    if (imgElement && imgElement.isConnected) {
      imgElement.onerror = () => {
        imgElement.onerror = null;
        imgElement.dataset.coverFallbackState = "generated";
        imgElement.src = fallback;
        persistResolvedBookCover(kind, bookId, fallback, "generated", book);
      };
      imgElement.dataset.coverTitleFallback = "done";
      imgElement.dataset.coverFallbackState = "remote";
      imgElement.src = url;
    }
  }).catch(() => {});
}

// Helper to escape HTML strings

// Helper to escape HTML strings
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Check URL parameters for shared ISBN link
function checkUrlSharedIsbn() {
  const urlParams = new URLSearchParams(window.location.search);
  const sharedIsbn = urlParams.get('isbn');
  if (sharedIsbn && isValidIsbn(normalizeIsbn(sharedIsbn))) {
    setTimeout(() => {
      processIsbnSearch(normalizeIsbn(sharedIsbn));
    }, 400);
  }
}

// ==========================================================================
// LOTTERY WHEEL / NÁHODNÝ VÝBĚRCE KNIH
// ==========================================================================

let lotteryCurrentPool = [];
let lotteryRecentWinners = []; // IDs of recently selected winners to avoid repeating
let lotteryWheelAngle = 0;
let isLotterySpinning = false;
let lotterySelectedLibId = '__all__';
let lotteryCustomSelectedBookIds = null; // null means auto by library, array means manual pick

// Harmonious pastel & warm tones for lottery wheel slices
const WHEEL_COLORS = [
  "#f2d6a4", "#b9dde2", "#c8dcc0", "#d9cce8", "#f2ccbe",
  "#c5e0ee", "#e6eac9", "#f0ced8", "#d9d0c6", "#bfdcd4"
];

function openLotteryWheelScreen() {
  navigateTo('screen-lottery-wheel');
  populateLotteryLibraryDropdown();
  refreshLotteryPool();
  drawLotteryWheel();
}

function populateLotteryLibraryDropdown() {
  const selectElem = document.getElementById('lottery-library-select');
  if (!selectElem) return;

  const libs = getStoredLibraries();
  let html = `<option value="__all__" ${lotterySelectedLibId === '__all__' ? 'selected' : ''}>Všechny knihovny</option>`;
  libs.forEach(l => {
    html += `<option value="${l.id}" ${lotterySelectedLibId === l.id ? 'selected' : ''}>${escapeHtml(l.name)}</option>`;
  });
  selectElem.innerHTML = html;
}

function handleLotteryLibraryChange(event) {
  lotterySelectedLibId = event.target.value;
  lotteryCustomSelectedBookIds = null; // reset custom pick when changing library
  lotteryRecentWinners = []; // reset recent winners on scope change
  refreshLotteryPool();
  drawLotteryWheel();
}

function refreshLotteryPool() {
  const books = getStoredBooks();
  let pool = [];

  if (lotteryCustomSelectedBookIds && Array.isArray(lotteryCustomSelectedBookIds)) {
    pool = books.filter(b => lotteryCustomSelectedBookIds.includes(b.id));
  } else if (lotterySelectedLibId === '__all__') {
    pool = [...books];
  } else {
    pool = books.filter(b => {
      const libIds = Array.isArray(b.libraryIds) ? b.libraryIds : [b.libraryId || DEFAULT_LIBRARY_ID];
      if (lotterySelectedLibId === DEFAULT_LIBRARY_ID && b.isFavorite) return true;
      return libIds.includes(lotterySelectedLibId);
    });
  }

  lotteryCurrentPool = pool;

  const countElem = document.getElementById('lottery-pool-count');
  if (countElem) {
    countElem.innerText = `${formatBookCount(pool.length, 'cs')} v osudí`;
  }

  const startBtn = document.getElementById('lottery-start-btn');
  if (startBtn) {
    startBtn.disabled = pool.length === 0 || isLotterySpinning;
  }
}

function openLotteryCustomPickModal() {
  const modal = document.getElementById('modal-lottery-picker');
  const listElem = document.getElementById('modal-lottery-books-list');
  if (!modal || !listElem) return;

  const books = getStoredBooks();
  if (books.length === 0) {
    alert("Nemáte v žádné knihovně uložené knihy. Nejdříve naskenujte nebo přidejte knihy!");
    return;
  }

  const currentlyCheckedIds = lotteryCustomSelectedBookIds ? new Set(lotteryCustomSelectedBookIds) : new Set(lotteryCurrentPool.map(b => b.id));

  let html = '';
  books.forEach(b => {
    const isChecked = currentlyCheckedIds.has(b.id) ? 'checked' : '';
    const genre = BOOK_GENRES.find(g => g.id === (b.genre || 'roman')) || BOOK_GENRES[0];
    html += `
      <label class="library-checkbox-item" style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0;">
          <input type="checkbox" value="${b.id}" class="lottery-book-check" ${isChecked} />
          <div style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
            <div style="font-size: 14px; font-weight: 700;">${escapeHtml(b.title)}</div>
            <div style="font-size: 12px; color: var(--text-muted);">${escapeHtml(b.author || 'Autor neuveden')}</div>
          </div>
        </div>
        <span class="genre-badge" style="background-color: ${genre.color}; color: #FFF; font-size: 10px; margin-left: 8px;">
          ${escapeHtml(genre.name)}
        </span>
      </label>
    `;
  });

  listElem.innerHTML = html;
  modal.classList.remove('hidden');
}

function closeLotteryCustomPickModal() {
  const modal = document.getElementById('modal-lottery-picker');
  if (modal) modal.classList.add('hidden');
}

function selectLotteryAllBooks(shouldCheck) {
  const cbs = document.querySelectorAll('.lottery-book-check');
  cbs.forEach(cb => { cb.checked = !!shouldCheck; });
}

function applyLotteryCustomPick() {
  const cbs = document.querySelectorAll('.lottery-book-check');
  const selectedIds = [];
  cbs.forEach(cb => {
    if (cb.checked) selectedIds.push(cb.value);
  });

  if (selectedIds.length === 0) {
    alert("Vyberte prosím alespoň 1 knihu do herního kola.");
    return;
  }

  lotteryCustomSelectedBookIds = selectedIds;
  lotteryRecentWinners = []; // Reset on pool reconfiguration
  refreshLotteryPool();
  drawLotteryWheel();
  closeLotteryCustomPickModal();
}

// Draw Canvas Wheel of Fortune
function drawLotteryWheel(currentAngle = lotteryWheelAngle) {
  const canvas = document.getElementById('lottery-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const radius = width / 2;
  const cx = width / 2;
  const cy = height / 2;

  ctx.clearRect(0, 0, width, height);

  const numSlices = lotteryCurrentPool.length;

  if (numSlices === 0) {
    // Draw empty wheel message
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 4, 0, 2 * Math.PI);
    ctx.fillStyle = '#f5ede0';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ded7c8';
    ctx.stroke();

    ctx.fillStyle = '#756e64';
    ctx.font = 'bold 16px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Žádné knihy v osudí', cx, cy);
    ctx.restore();
    return;
  }

  const arc = (2 * Math.PI) / numSlices;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(currentAngle);

  for (let i = 0; i < numSlices; i++) {
    const angle = i * arc;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius - 4, angle, angle + arc);
    ctx.closePath();

    // Fill harmonious pastel color
    ctx.fillStyle = WHEEL_COLORS[i % WHEEL_COLORS.length];
    ctx.fill();

    // Subtle slice divider
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Draw book title text along radius
    ctx.save();
    ctx.rotate(angle + arc / 2);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#222222';
    ctx.font = numSlices > 12 ? 'bold 11px -apple-system, sans-serif' : 'bold 13px -apple-system, sans-serif';

    const book = lotteryCurrentPool[i];
    let title = book.title || 'Kniha';
    if (title.length > 18) {
      title = title.substring(0, 16) + '…';
    }

    ctx.fillText(title, radius - 20, 0);
    ctx.restore();
  }

  ctx.restore();

  // Draw outer rim gold border
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 3, 0, 2 * Math.PI);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#e5b84c';
  ctx.stroke();
  ctx.restore();
}

// Non-repeating selection algorithm & smooth spin animation
function spinLotteryWheel() {
  if (isLotterySpinning || lotteryCurrentPool.length === 0) return;

  isLotterySpinning = true;
  const startBtn = document.getElementById('lottery-start-btn');
  if (startBtn) startBtn.disabled = true;

  // Filter pool to exclude recent winners so it never repeats the same winner 5x in a row
  let candidateIndices = [];
  lotteryCurrentPool.forEach((book, index) => {
    if (!lotteryRecentWinners.includes(book.id)) {
      candidateIndices.push(index);
    }
  });

  // If all books in pool have been recently won, reset the recent list except the very last one
  if (candidateIndices.length === 0) {
    const lastWinnerId = lotteryRecentWinners[lotteryRecentWinners.length - 1];
    lotteryRecentWinners = lastWinnerId ? [lastWinnerId] : [];
    candidateIndices = lotteryCurrentPool.map((_, idx) => idx).filter(idx => lotteryCurrentPool[idx].id !== lastWinnerId);
    if (candidateIndices.length === 0) {
      candidateIndices = lotteryCurrentPool.map((_, idx) => idx);
    }
  }

  // Randomly pick a candidate
  const winningSliceIndex = candidateIndices[Math.floor(Math.random() * candidateIndices.length)];
  const winnerBook = lotteryCurrentPool[winningSliceIndex];

  // Remember winner
  lotteryRecentWinners.push(winnerBook.id);
  // Keep history manageable
  if (lotteryRecentWinners.length >= lotteryCurrentPool.length) {
    lotteryRecentWinners.shift();
  }

  // Calculate target rotation angle
  // Pointer is at TOP of wheel: -PI/2 in standard coords.
  // When slice i lands under top pointer, (angle + i * arc + arc / 2) mod 2PI == 3PI / 2 (or -PI / 2).
  const numSlices = lotteryCurrentPool.length;
  const arc = (2 * Math.PI) / numSlices;
  const sliceCenterAngle = winningSliceIndex * arc + arc / 2;

  // Desired final canvas angle: (3 * Math.PI / 2 - sliceCenterAngle) mod 2*PI
  const targetModAngle = (1.5 * Math.PI - sliceCenterAngle) % (2 * Math.PI);
  const currentModAngle = lotteryWheelAngle % (2 * Math.PI);

  let delta = targetModAngle - currentModAngle;
  if (delta < 0) {
    delta += 2 * Math.PI;
  }

  // Spin 5 to 7 full rotations plus delta for excitement
  const totalSpins = 6;
  const spinDelta = totalSpins * (2 * Math.PI) + delta;
  const finalAngle = lotteryWheelAngle + spinDelta;

  const duration = 4000; // 4 seconds of suspense
  const startTime = performance.now();
  const startAngle = lotteryWheelAngle;

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function animate(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const easedProgress = easeOutCubic(progress);

    lotteryWheelAngle = startAngle + spinDelta * easedProgress;
    drawLotteryWheel(lotteryWheelAngle);

    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      lotteryWheelAngle = finalAngle;
      drawLotteryWheel(lotteryWheelAngle);
      isLotterySpinning = false;
      if (startBtn) startBtn.disabled = false;
      showLotteryWinnerModal(winnerBook);
    }
  }

  requestAnimationFrame(animate);
}

function showLotteryWinnerModal(book) {
  const modal = document.getElementById('modal-lottery-winner');
  const bodyElem = document.getElementById('lottery-winner-body');
  if (!modal || !bodyElem) return;

  const coverSrc = getBookCoverSrc(book);
  const bookSvgPlaceholder = `<div class="book-cover-placeholder winner-big-cover" style="display:flex;align-items:center;justify-content:center;"><svg class="svg-hero" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z"/></svg></div>`;
  const coverHtml = coverSrc
    ? `<img src="${escapeHtml(coverSrc)}" alt="Obálka: ${escapeHtml(book.title || "Neznámý název")} — ${escapeHtml(book.author || "Autor neuveden")}" class="winner-big-cover" data-cover-kind="saved" data-book-id="${escapeHtml(book.id || "")}" data-cover-title="${escapeHtml(book.title || "")}" data-cover-author="${escapeHtml(book.author || "")}" data-cover-isbn="${escapeHtml(book.isbn || "")}" onerror="handleCoverError(this)" />`
    : bookSvgPlaceholder;

  const genre = BOOK_GENRES.find(g => g.id === (book.genre || 'roman')) || BOOK_GENRES[0];

  bodyElem.innerHTML = `
    ${coverHtml}
    <div class="winner-title">${escapeHtml(book.title)}</div>
    <div class="winner-author">${escapeHtml(book.author || 'Autor neuveden')}</div>
    <div class="winner-meta">
      ${book.year ? `<span>Rok: ${escapeHtml(book.year)}</span>` : ''}
      ${book.publisher ? `<span> • Nakladatelství: ${escapeHtml(book.publisher)}</span>` : ''}
    </div>
    <div style="margin-top: 6px;">
      <span class="genre-pill" style="background-color: ${genre.color}; color: #FFF; font-size: 13px; padding: 4px 14px;">
        Žánr: ${escapeHtml(genre.name)}
      </span>
    </div>
    <p style="font-size: 13px; color: var(--text-muted); margin-top: 8px;">
      Dnes ti osud vybral tuto knihu ke čtení! Užij si skvělý literární zážitek.
    </p>
  `;

  modal.classList.remove('hidden');
  startConfettiAnimation();
}

function closeLotteryWinnerModal() {
  const modal = document.getElementById('modal-lottery-winner');
  if (modal) modal.classList.add('hidden');
  stopConfettiAnimation();
}

function spinLotteryAgain() {
  closeLotteryWinnerModal();
  setTimeout(() => {
    spinLotteryWheel();
  }, 250);
}

// Confetti Particle System
let confettiAnimationId = null;
let confettiParticles = [];

function startConfettiAnimation() {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');

  confettiParticles = [];
  const colors = ['#efd79f', '#dfc5e8', '#c7dfc4', '#efc7d0', '#bfdde8', '#d9d1c5', '#c5e2d8', '#f1d0b8'];

  for (let i = 0; i < 140; i++) {
    confettiParticles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height - canvas.height,
      r: Math.random() * 7 + 4,
      d: Math.random() * 40 + 10,
      color: colors[Math.floor(Math.random() * colors.length)],
      tilt: Math.floor(Math.random() * 10) - 10,
      tiltAngleIncremental: (Math.random() * 0.07) + 0.05,
      tiltAngle: 0
    });
  }

  function renderConfetti() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    confettiParticles.forEach(p => {
      p.tiltAngle += p.tiltAngleIncremental;
      p.y += (Math.cos(p.d) + 3 + p.r / 2) * 1.5;
      p.tilt = Math.sin(p.tiltAngle - (p.r / 3)) * 15;

      ctx.beginPath();
      ctx.lineWidth = p.r;
      ctx.strokeStyle = p.color;
      ctx.moveTo(p.x + p.tilt + p.r / 4, p.y);
      ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 4);
      ctx.stroke();

      if (p.y > canvas.height) {
        p.x = Math.random() * canvas.width;
        p.y = -20;
      }
    });

    confettiAnimationId = requestAnimationFrame(renderConfetti);
  }

  if (confettiAnimationId) cancelAnimationFrame(confettiAnimationId);
  renderConfetti();
}

function stopConfettiAnimation() {
  if (confettiAnimationId) {
    cancelAnimationFrame(confettiAnimationId);
    confettiAnimationId = null;
  }
  const canvas = document.getElementById('confetti-canvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

// Global initialization
document.addEventListener('DOMContentLoaded', () => {
  const currentLang = getCurrentLang();
  initTheme();
  setLanguage(currentLang);

  const quickBtn = document.getElementById('theme-toggle-quick');
  if (quickBtn) {
    quickBtn.addEventListener('click', toggleTheme);
  }

  checkUrlSharedIsbn();
});

// --- VIEW, GENRE, AND BOOK DETAIL ENHANCEMENTS ---
const KB_LIBRARY_VIEW_KEY = "knihovnicek_library_view";
const KB_RECOMMENDED_VIEW_KEY = "knihovnicek_recommended_view";
const KB_RECOMMENDED_GENRES = {rec_1:"roman",rec_2:"roman",rec_3:"roman",rec_4:"scifi",rec_5:"roman",rec_6:"detektivka",rec_7:"fantasy",rec_8:"thriller",rec_9:"romantika"};
RECOMMENDED_BOOKS.forEach(book => { book.genre = KB_RECOMMENDED_GENRES[book.id] || book.genre || "roman"; });
function kbGenre(book) { return BOOK_GENRES.find(genre => genre.id === book.genre || genre.name === book.genre) || detectBookGenre(book.title || "", book.author || "", book.description || ""); }
function kbView(key) { return localStorage.getItem(key) === "grid" ? "grid" : "list"; }
function kbSetView(key, mode) { localStorage.setItem(key, mode === "grid" ? "grid" : "list"); if (key === KB_LIBRARY_VIEW_KEY) renderLibrary(); else renderMonthlyBooks(); }
let kbActiveBookId = null;

function kbCloseBook() {
  const modal = document.getElementById("kb-detail-modal");
  if (modal) modal.classList.add("hidden");
  kbActiveBookId = null;
}

function kbEnsureModal() {
  if (document.getElementById("kb-detail-modal")) return;
  const modal = document.createElement("div");
  modal.id = "kb-detail-modal";
  modal.className = "modal-overlay hidden";
  modal.innerHTML = '<div class="modal-card chunky-modal kb-detail-card" role="dialog" aria-modal="true" aria-labelledby="kb-detail-title"><div class="modal-header"><h3 id="kb-detail-title">Detail knihy</h3></div><div class="modal-body" id="kb-detail-body"></div><div class="modal-actions kb-detail-actions" id="kb-detail-actions"></div></div>';
  modal.addEventListener("click", event => {
    if (event.target === modal) kbCloseBook();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) kbCloseBook();
  });
  document.querySelector(".app-container").appendChild(modal);
}

function kbActionButton(label, iconMarkup, handler, className = "secondary-btn") {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chunky-btn small-btn kb-detail-action " + className;
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true">' + iconMarkup + '</svg><span>' + label + '</span>';
  button.addEventListener("click", event => {
    event.stopPropagation();
    handler(event);
  });
  return button;
}

function kbShowGenre(genre, event) {
  if (event) event.stopPropagation();
  kbEnsureModal();
  document.getElementById("kb-detail-title").textContent = genre.name;
  const body = document.getElementById("kb-detail-body");
  body.replaceChildren();
  const chip = document.createElement("span");
  chip.className = "genre-badge";
  chip.textContent = genre.name;
  chip.style.backgroundColor = genre.color;
  chip.style.color = genre.textColor || "#425149";
  body.append(chip);
  const description = document.createElement("p");
  description.className = "kb-detail-description";
  description.textContent = genre.description;
  body.append(description);
  const actions = document.getElementById("kb-detail-actions");
  actions.replaceChildren(kbActionButton("Zavřít", '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="m6 6 12 12M18 6 6 18"/>', kbCloseBook, "outline-btn"));
  document.getElementById("kb-detail-modal").classList.remove("hidden");
}

function kbShowBook(book, savedBook = false) {
  kbEnsureModal();
  kbActiveBookId = savedBook ? book.id : null;
  document.getElementById("kb-detail-title").textContent = book.title || "Detail knihy";
  const body = document.getElementById("kb-detail-body");
  body.replaceChildren();
  const genre = kbGenre(book);
  const wrapper = document.createElement("div");
  wrapper.className = "preview-book-card";
  if (book.cover) {
    const image = document.createElement("img");
    image.src = book.cover;
    image.alt = "Obálka knihy";
    image.className = "preview-book-cover";
    image.onerror = () => image.remove();
    wrapper.appendChild(image);
  }
  const info = document.createElement("div");
  info.className = "preview-book-details";
  const title = document.createElement("h4");
  title.className = "preview-title";
  title.textContent = book.title || "Neznámý název";
  info.appendChild(title);
  const author = document.createElement("div");
  author.className = "preview-author";
  author.textContent = book.author || "Autor neuveden";
  info.appendChild(author);
  const meta = document.createElement("div");
  meta.className = "preview-meta";
  meta.textContent = [book.year, book.publisher].filter(Boolean).join(" • ");
  info.appendChild(meta);
  const chip = document.createElement("button");
  chip.type = "button";
  chip.className = "genre-badge";
  chip.textContent = genre.name;
  chip.style.backgroundColor = genre.color;
  chip.style.color = genre.textColor || "#425149";
  chip.title = "Informace o žánru";
  chip.onclick = event => kbShowGenre(genre, event);
  info.appendChild(chip);
  wrapper.appendChild(info);
  body.appendChild(wrapper);
  if (book.description) {
    const description = document.createElement("p");
    description.className = "kb-detail-description";
    description.textContent = book.description;
    body.appendChild(description);
  }

  const actions = document.getElementById("kb-detail-actions");
  actions.replaceChildren();
  if (savedBook) {
    const favorite = kbActionButton("Přidat do oblíbených", '<path fill="none" stroke="currentColor" stroke-width="1.8" d="M12 21s-7.2-4.5-9.4-9C.2 7.1 2.5 3.8 6.2 3.8c2.2 0 3.8 1.3 4.8 2.7 1-1.4 2.6-2.7 4.8-2.7 3.7 0 6 3.3 3.6 8.2C19.2 16.5 12 21 12 21Z"/>', () => {
      toggleBookFavorite(book.id);
      const updated = getStoredBooks().find(item => item.id === book.id);
      if (updated) kbShowBook(updated, true);
    });
    if (book.isFavorite) {
      favorite.classList.add("is-favorite");
      favorite.title = "Odebrat z oblíbených";
      favorite.setAttribute("aria-label", "Odebrat z oblíbených");
    }
    const organize = kbActionButton("Zařadit do knihoven", '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3 5.5h8l2 2h8v11H3zM7 11h10M7 14h7"/>', event => {
      kbCloseBook();
      openManageLibrariesModal(book.id, event);
    });
    const share = kbActionButton("Sdílet knihu", '<circle cx="18" cy="5" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="19" r="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path fill="none" stroke="currentColor" stroke-width="1.8" d="m8.2 10.8 7.6-4.5m-7.6 7 7.6 4.5"/>', () => shareBookWithFriend(book.id));
    const remove = kbActionButton("Odebrat knihu", '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m3 3v7m6-7v7"/>', () => deleteBookById(book.id), "danger-text");
    actions.append(favorite, organize, share, remove);
  }
  actions.append(kbActionButton("Zavřít", '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="m6 6 12 12M18 6 6 18"/>', kbCloseBook, "outline-btn"));
  document.getElementById("kb-detail-modal").classList.remove("hidden");
}

function kbAddSwitch(container, key) {
  if (!container || container.querySelector(".kb-view-toggle")) return;
  const toggle = document.createElement("div");
  toggle.className = "view-toggle kb-view-toggle";
  const list = document.createElement("button");
  list.type = "button";
  list.className = "view-toggle-btn";
  list.title = "Seznam";
  list.setAttribute("aria-label", "Seznam");
  list.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M9 6h11M9 12h11M9 18h11"/><path fill="currentColor" d="M4 5h2v2H4zm0 6h2v2H4zm0 6h2v2H4z"/></svg>';
  const grid = document.createElement("button");
  grid.type = "button";
  grid.className = "view-toggle-btn";
  grid.title = "Mřížka obálek";
  grid.setAttribute("aria-label", "Mřížka obálek");
  grid.innerHTML = '<svg class="svg-icon" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z"/></svg>';
  const update = () => {
    const mode = kbView(key);
    list.classList.toggle("active", mode === "list");
    grid.classList.toggle("active", mode === "grid");
  };
  list.onclick = () => { kbSetView(key, "list"); update(); };
  grid.onclick = () => { kbSetView(key, "grid"); update(); };
  update();
  toggle.append(list, grid);
  container.prepend(toggle);
}

function kbEnhanceSaved() {
  const root = document.getElementById("books-list");
  if (!root) return;
  root.classList.toggle("kb-grid", kbView(KB_LIBRARY_VIEW_KEY) === "grid");
  kbAddSwitch(document.querySelector(".library-toolbar .tool-buttons"), KB_LIBRARY_VIEW_KEY);
  const stored = getStoredBooks();
  root.querySelectorAll(".book-card").forEach(card => {
    if (card.dataset.kbReady) return;
    card.dataset.kbReady = "1";
    const title = card.querySelector(".book-title");
    const book = stored.find(item => title && item.title === title.textContent);
    if (!book) return;
    const genre = kbGenre(book);
    const chip = card.querySelector(".genre-badge");
    if (chip) {
      chip.title = "Zjistit více o žánru";
      chip.onclick = event => kbShowGenre(genre, event);
    }
    card.setAttribute("tabindex", "0");
    card.setAttribute("role", "button");
    card.onclick = event => {
      if (event.target.closest("button,textarea,input,select,summary,details")) return;
      kbShowBook(book, true);
    };
    card.onkeydown = event => {
      if ((event.key === "Enter" || event.key === " ") && !event.target.closest("button,textarea,input,select")) {
        event.preventDefault();
        kbShowBook(book, true);
      }
    };
  });
}

function kbEnhanceRecommended() {
  const root = document.getElementById("monthly-books-list");
  if (!root) return;
  root.classList.toggle("kb-grid", kbView(KB_RECOMMENDED_VIEW_KEY) === "grid");
  kbAddSwitch(document.querySelector(".monthly-header-card"), KB_RECOMMENDED_VIEW_KEY);
  root.querySelectorAll(".monthly-book-card").forEach((card, index) => {
    if (card.dataset.kbReady) return;
    card.dataset.kbReady = "1";
    const book = RECOMMENDED_BOOKS[index];
    if (!book) return;
    const genre = kbGenre(book);
    let chip = card.querySelector(".genre-badge");
    if (!chip) {
      chip = document.createElement("button");
      chip.className = "genre-badge";
      const meta = card.querySelector(".book-meta");
      if (meta) meta.appendChild(chip);
    }
    chip.type = "button";
    chip.textContent = genre.name;
    chip.title = "Zjistit více o žánru";
    chip.onclick = event => kbShowGenre(genre, event);
    card.setAttribute("tabindex", "0");
    card.setAttribute("role", "button");
    card.onclick = event => {
      if (event.target.closest("button,textarea,input,select")) return;
      kbShowBook(book, false);
    };
    card.onkeydown = event => {
      if ((event.key === "Enter" || event.key === " ") && !event.target.closest("button,textarea,input,select")) {
        event.preventDefault();
        kbShowBook(book, false);
      }
    };
  });
}

let openLibraryCoverQueue = Promise.resolve();

function queueMissingBookCovers(books, afterPrepared, afterFound) {
  const freshEnough = book => Number(book.coverLookupCheckedAt || 0) > Date.now() - 30 * 24 * 60 * 60 * 1000;
  const needsCoverLookup = book => !book.cover || book.coverSource === "generated";
  const canSearchByTitle = book => !normalizeIsbn(book.isbn || "") || book.coverSource === "generated";
  const pending = books.filter(book => book && book.title && needsCoverLookup(book) && canSearchByTitle(book) && !freshEnough(book));
  if (!pending.length) return;
  pending.forEach(book => { book.coverLookupCheckedAt = Date.now(); });
  if (afterPrepared) afterPrepared(books);
  pending.forEach(book => {
    openLibraryCoverQueue = openLibraryCoverQueue.then(async () => {
      const cover = await searchOpenLibraryCoverByTitle(book.title, book.author || "");
      if (!cover) return;
      book.cover = cover;
      book.coverSource = "openlibrary";
      if (afterFound) afterFound(books, book);
    }).catch(error => console.info("Nepodařilo se doplnit obálku knihy.", error));
  });
}

function hydrateSavedBookCovers() {
  const books = getStoredBooks();
  queueMissingBookCovers(books, saveStoredBooks, saved => {
    saveStoredBooks(saved);
    renderLibrary();
  });
}

function hydrateRecommendedBookCovers() {
  queueMissingBookCovers(RECOMMENDED_BOOKS, null, () => renderMonthlyBooks());
}

const kbRenderLibrary = renderLibrary;
renderLibrary = function() {
  kbRenderLibrary();
  kbEnhanceSaved();
  hydrateSavedBookCovers();
};
const kbRenderRecommended = renderMonthlyBooks;
renderMonthlyBooks = function() {
  kbRenderRecommended();
  kbEnhanceRecommended();
  hydrateRecommendedBookCovers();
};

// --- CURRENT READING & DAILY STREAK ---

// --- CURRENT READING & DAILY STREAK ---
const STORAGE_KEY_CURRENT_READING = "knihovnicek_currently_reading";

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function shiftLocalDate(dateKey, offset) {
  if (!dateKey) return "";
  const parts = dateKey.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setDate(date.getDate() + offset);
  return localDateKey(date);
}

function getCurrentReadingBook() {
  try {
    const book = JSON.parse(localStorage.getItem(STORAGE_KEY_CURRENT_READING) || "null");
    return book && book.title ? book : null;
  } catch (_) {
    return null;
  }
}

function storeCurrentReadingBook(book) {
  try {
    if (book) localStorage.setItem(STORAGE_KEY_CURRENT_READING, JSON.stringify(book));
    else localStorage.removeItem(STORAGE_KEY_CURRENT_READING);
  } catch (error) {
    console.error("Nepodařilo se uložit právě čtenou knihu.", error);
  }
}

function getBookCoverSrc(book, size = "M") {
  if (!book) return "";
  if (book.cover) return book.cover;
  const isbn = normalizeIsbn(book.isbn || "");
  return isbn
    ? "https://covers.openlibrary.org/b/isbn/" + encodeURIComponent(isbn) + "-" + size + ".jpg?default=false"
    : generatedBookCoverDataUrl(book);
}

const STORAGE_KEY_OPENLIBRARY_COVERS = "knihovnicek_openlibrary_cover_cache";

function readOpenLibraryCoverCache() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY_OPENLIBRARY_COVERS) || "{}"); }
  catch (_) { return {}; }
}

function writeOpenLibraryCoverCache(cache) {
  try { localStorage.setItem(STORAGE_KEY_OPENLIBRARY_COVERS, JSON.stringify(cache)); }
  catch (error) { console.info("Obálku se nepodařilo uložit do mezipaměti.", error); }
}

async function searchOpenLibraryCoverByTitle(title, author = "") {
  const cleanTitle = String(title || "").trim();
  if (!cleanTitle) return "";
  const key = (cleanTitle + "|" + String(author || "").trim()).toLocaleLowerCase();
  const cache = readOpenLibraryCoverCache();
  const saved = cache[key];
  if (saved && Date.now() - saved.checkedAt < 30 * 24 * 60 * 60 * 1000) return saved.url || "";
  try {
    const params = new URLSearchParams({ title: cleanTitle, fields: "cover_i,title,author_name", limit: "5" });
    if (author) params.set("author", author);
    const response = await fetch("https://openlibrary.org/search.json?" + params.toString());
    if (!response.ok) throw new Error("Open Library search returned " + response.status);
    const result = await response.json();
    const docs = Array.isArray(result.docs) ? result.docs : [];
    const doc = docs.find(item => item.cover_i);
    const url = doc ? "https://covers.openlibrary.org/b/id/" + encodeURIComponent(doc.cover_i) + "-M.jpg?default=false" : "";
    cache[key] = { url, checkedAt: Date.now() };
    writeOpenLibraryCoverCache(cache);
    return url;
  } catch (error) {
    console.info("Obálku se nepodařilo dohledat podle názvu.", error);
    return "";
  }
}

async function findOpenLibraryCover(book) {
  if (book.cover) return book.cover;
  const isbn = normalizeIsbn(book.isbn || "");
  if (isbn) return "https://covers.openlibrary.org/b/isbn/" + encodeURIComponent(isbn) + "-M.jpg?default=false";
  return searchOpenLibraryCoverByTitle(book.title, book.author);
}

function readingBookCoverMarkup(book) {
  const src = getBookCoverSrc(book);
  if (!src) return '<div class="current-reading-cover book-cover-placeholder" aria-label="Obálka knihy"><svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4zM6 4h5v8l-2.5-1.5L6 12z"/></svg></div>';
  return '<img class="current-reading-cover" data-cover-kind="current" data-cover-title="' + escapeHtml(book.title || "") + '" data-cover-author="' + escapeHtml(book.author || "") + '" src="' + escapeHtml(src) + '" alt="Obálka knihy" onerror="handleCoverError(this)">';
}

function renderCurrentReadingBook() {
  const card = document.getElementById("currently-reading-card");
  if (!card) return;
  const book = getCurrentReadingBook();
  if (!book) {
    card.classList.add("hidden");
    card.innerHTML = "";
    return;
  }
  card.classList.remove("hidden");
  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;
  const today = localDateKey();
  const yesterday = shiftLocalDate(today, -1);
  const lastReadDate = book.lastReadDate || "";
  const streak = (lastReadDate === today || lastReadDate === yesterday) ? Math.max(0, Number(book.streakCount) || 0) : 0;
  const credit = (book.coverSource === "openlibrary" || (!book.cover && book.isbn))
    ? '<a class="reading-cover-credit" href="https://openlibrary.org" target="_blank" rel="noopener noreferrer">' + escapeHtml(t.reading_cover_credit) + '</a>'
    : "";
  card.innerHTML = '<div class="current-reading-cover-wrap">' + readingBookCoverMarkup(book) + credit + '</div>' +
    '<div class="current-reading-content"><div class="current-reading-heading"><span class="reading-eyebrow">' + escapeHtml(t.reading_label) + '</span>' +
    '<button type="button" class="reading-edit-btn" onclick="openReadingModal()" aria-label="' + escapeHtml(t.reading_edit) + '" title="' + escapeHtml(t.reading_edit) + '">' +
    '<svg class="svg-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="m14 5 5 5M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0-3-3L5.2 16.1 4 20Z"/></svg></button></div>' +
    '<h3 class="current-reading-title">' + escapeHtml(book.title) + '</h3><p class="current-reading-author">' + escapeHtml(book.author || "") + '</p>' +
    '<div class="reading-streak-badge"><svg class="svg-icon reading-flame-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 2.2c.7 3.7-1.2 5.1-2.3 7.1-.8-1.3-.7-2.6-.3-3.8C8 8 5.5 10.7 5.5 14.6a6.5 6.5 0 0 0 13 0c0-5-3.3-8.2-5-12.4Z"/><path fill="#f6d69a" d="M12.8 12.1c.1 1.8-1.8 2.4-2.1 4-.3 1.2.4 2.3 1.6 2.3 1.3 0 2.1-1 2-2.3-.1-1.5-.9-2.7-1.5-4Z"/></svg><strong>' + streak + '</strong><span>' + escapeHtml(t.reading_streak_suffix) + '</span></div></div>';
  const readingCover = card.querySelector("img.current-reading-cover");
  if (readingCover && ((!book.cover && !normalizeIsbn(book.isbn || "")) || book.coverSource === "generated")) {
    requestBookCoverUpgrade(book, readingCover, "current");
  }
}

function openReadingModal() {
  const modal = document.getElementById("reading-book-modal");
  if (!modal) return;
  const book = getCurrentReadingBook();
  const form = document.getElementById("reading-book-form");
  if (form) form.reset();
  readingSelectedEdition = null;
  readingTitleSuggestions = [];
  hideCurrentReadingSuggestions();
  document.getElementById("reading-book-name").value = book ? book.title : "";
  document.getElementById("reading-book-author").value = book ? (book.author || "") : "";
  document.getElementById("reading-book-isbn").value = book ? (book.isbn || "") : "";
  modal.classList.remove("hidden");
  setTimeout(() => document.getElementById("reading-book-name").focus(), 40);
}

function closeReadingModal() {
  const modal = document.getElementById("reading-book-modal");
  if (modal) modal.classList.add("hidden");
  if (readingTitleSearchTimeout) clearTimeout(readingTitleSearchTimeout);
  readingTitleSearchSequence += 1;
  readingTitleSuggestions = [];
  hideCurrentReadingSuggestions();
}

function saveCurrentReadingBook(event) {
  event.preventDefault();
  const title = document.getElementById("reading-book-name").value.trim();
  const typedAuthor = document.getElementById("reading-book-author").value.trim();
  const chosenEdition = readingSelectedEdition && readingSelectedEdition.title.toLocaleLowerCase() === title.toLocaleLowerCase()
    ? readingSelectedEdition
    : null;
  const author = typedAuthor || (chosenEdition && chosenEdition.author) || "";
  const inputIsbn = document.getElementById("reading-book-isbn").value.trim();
  const rawIsbn = inputIsbn || (chosenEdition && chosenEdition.isbn) || "";
  const isbn = rawIsbn ? normalizeIsbn(rawIsbn) : "";
  if (!title) return;
  if (inputIsbn && (!isbn || !isValidIsbn(isbn))) {
    alert(getCurrentLang() === "en" ? "Enter a valid ISBN-10 or ISBN-13." : getCurrentLang() === "pl" ? "Wpisz prawidłowy ISBN-10 lub ISBN-13." : "Zadejte platné ISBN-10 nebo ISBN-13.");
    return;
  }
  const previous = getCurrentReadingBook();
  const sameBook = previous && previous.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase() &&
    (previous.author || "").trim().toLocaleLowerCase() === author.toLocaleLowerCase();
  const sameEdition = sameBook && normalizeIsbn(previous.isbn || "") === isbn;
  const next = {
    id: sameBook ? previous.id : "reading-" + Date.now(),
    title,
    author,
    isbn,
    cover: chosenEdition && chosenEdition.cover ? chosenEdition.cover : (sameEdition ? (previous.cover || "") : ""),
    coverSource: chosenEdition && chosenEdition.cover ? "knihovny" : (sameEdition ? (previous.coverSource || "") : ""),
    coverLookupDone: sameEdition ? Boolean(previous.coverLookupDone) : false,
    streakCount: sameBook ? (Number(previous.streakCount) || 0) : 0,
    lastReadDate: sameBook ? (previous.lastReadDate || "") : "",
    lastPromptDate: sameBook ? (previous.lastPromptDate || "") : "",
    createdAt: sameBook ? previous.createdAt : new Date().toISOString()
  };
  if (isbn && !next.cover) {
    next.cover = "https://covers.openlibrary.org/b/isbn/" + encodeURIComponent(isbn) + "-M.jpg?default=false";
    next.coverSource = "openlibrary";
  }
  storeCurrentReadingBook(next);
  readingSelectedEdition = null;
  closeReadingModal();
  renderCurrentReadingBook();
  animateBookSaved(document.getElementById("currently-reading-card"));
  if (!sameBook && next.lastPromptDate !== localDateKey()) setTimeout(showReadingPrompt, 250);
}

function showReadingPrompt() {
  const book = getCurrentReadingBook();
  const modal = document.getElementById("reading-checkin-modal");
  if (!book || !modal) return;
  const today = localDateKey();
  if (book.lastPromptDate === today) return;
  book.lastPromptDate = today;
  storeCurrentReadingBook(book);
  const title = document.getElementById("reading-checkin-book-title");
  if (title) title.textContent = book.title;
  modal.classList.remove("hidden");
}

function confirmReadToday() {
  const book = getCurrentReadingBook();
  if (!book) return skipReadToday();
  const today = localDateKey();
  if (book.lastReadDate !== today) {
    book.streakCount = book.lastReadDate === shiftLocalDate(today, -1) ? (Number(book.streakCount) || 0) + 1 : 1;
    book.lastReadDate = today;
  }
  book.lastPromptDate = today;
  storeCurrentReadingBook(book);
  const modal = document.getElementById("reading-checkin-modal");
  if (modal) modal.classList.add("hidden");
  renderCurrentReadingBook();
}

function skipReadToday() {
  const book = getCurrentReadingBook();
  if (book) {
    book.lastPromptDate = localDateKey();
    storeCurrentReadingBook(book);
  }
  const modal = document.getElementById("reading-checkin-modal");
  if (modal) modal.classList.add("hidden");
}

function initCurrentReadingExperience() {
  const readingFab = document.getElementById("reading-fab");
  if (readingFab) readingFab.classList.toggle("hidden", !document.getElementById("screen-main-menu").classList.contains("active"));
  renderCurrentReadingBook();
  const book = getCurrentReadingBook();
  if (book && book.lastPromptDate !== localDateKey()) {
    window.setTimeout(showReadingPrompt, 360);
  }
  window.setInterval(cycleQuote, 5000);
}

document.addEventListener("DOMContentLoaded", initCurrentReadingExperience);

let readingTitleSearchTimeout = null;
let readingTitleSearchSequence = 0;
let readingTitleSuggestions = [];
let readingSelectedEdition = null;

function hideCurrentReadingSuggestions() {
  const container = document.getElementById("reading-book-suggestions");
  if (container) {
    container.classList.add("hidden");
    container.innerHTML = "";
  }
}

function renderCurrentReadingSuggestions(editions, query) {
  const container = document.getElementById("reading-book-suggestions");
  if (!container) return;
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  readingTitleSuggestions = (editions || []).slice(0, 7);
  if (!readingTitleSuggestions.length) {
    container.innerHTML = '<p class="reading-suggestion-message">' + escapeHtml(t.reading_book_no_results) + '</p>';
    container.classList.remove("hidden");
    return;
  }
  container.innerHTML = '<p class="reading-suggestion-heading">' + escapeHtml(t.reading_book_results) + '</p>' +
    readingTitleSuggestions.map((book, index) => {
      const src = getBookCoverSrc(book);
      const cover = src
        ? '<img class="reading-suggestion-cover" src="' + escapeHtml(src) + '" alt="Obálka: ' + escapeHtml(book.title || query) + ' — ' + escapeHtml(book.author || "Autor neuveden") + '" data-cover-kind="suggestion" data-cover-title="' + escapeHtml(book.title || query) + '" data-cover-author="' + escapeHtml(book.author || "") + '" data-cover-isbn="' + escapeHtml(book.isbn || "") + '" onerror="handleCoverError(this)" loading="lazy">'
        : '<span class="reading-suggestion-cover suggestion-cover-placeholder"><svg class="svg-icon" viewBox="0 0 24 24"><path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16h14V4zM7 5h4v7l-2-1-2 1z"/></svg></span>';
      return '<button type="button" class="reading-suggestion-option" role="option" aria-selected="false" onmousedown="event.preventDefault()" onclick="selectReadingBookSuggestion(' + index + ')">' +
        cover + '<span class="reading-suggestion-info"><strong>' + escapeHtml(book.title || query) + '</strong><small>' + escapeHtml(book.author || "") + '</small><small>' +
        escapeHtml([book.year, book.publisher].filter(Boolean).join(" · ")) + (book.isbn ? ' · ISBN ' + escapeHtml(book.isbn) : '') + '</small></span>' +
        '<svg class="svg-icon reading-suggestion-arrow" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m9 18 6-6-6-6"/></svg></button>';
    }).join("");
  container.classList.remove("hidden");
}

function handleCurrentReadingTitleInput(event) {
  const query = event.target.value.trim();
  if (readingSelectedEdition && readingSelectedEdition.title.toLocaleLowerCase() !== query.toLocaleLowerCase()) {
    readingSelectedEdition = null;
    document.getElementById("reading-book-author").value = "";
    document.getElementById("reading-book-isbn").value = "";
  }
  if (readingTitleSearchTimeout) clearTimeout(readingTitleSearchTimeout);
  const sequence = ++readingTitleSearchSequence;
  if (query.length < 2) {
    readingTitleSuggestions = [];
    hideCurrentReadingSuggestions();
    return;
  }
  const container = document.getElementById("reading-book-suggestions");
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  if (container) {
    container.innerHTML = '<p class="reading-suggestion-message">' + escapeHtml(t.reading_book_searching) + '</p>';
    container.classList.remove("hidden");
  }
  readingTitleSearchTimeout = setTimeout(async () => {
    const results = await searchBooksByTitleKnihovnyCz(query);
    if (sequence !== readingTitleSearchSequence) return;
    const input = document.getElementById("reading-book-name");
    if (!input || input.value.trim() !== query) return;
    renderCurrentReadingSuggestions(results, query);
  }, 420);
}

function selectReadingBookSuggestion(index) {
  const book = readingTitleSuggestions[index];
  if (!book) return;
  readingSelectedEdition = book;
  document.getElementById("reading-book-name").value = book.title || "";
  document.getElementById("reading-book-author").value = book.author || "";
  document.getElementById("reading-book-isbn").value = book.isbn || "";
  readingTitleSuggestions = [];
  hideCurrentReadingSuggestions();
}


// --- LOCAL READER PROFILE & ORIGINAL MASCOTS ---
const STORAGE_KEY_READER_PROFILE = "knihovnicek_reader_profile";
const READER_MASCOTS = [
  {id:"fox",bg:"#f9e2d1",art:'<path fill="#d9875c" d="m15 23-4-14 15 8h9l15-8-4 14c4 4 6 9 5 15-2 12-11 19-20 19S12 50 10 39c-1-6 1-12 5-16Z"/><path fill="#fff0d9" d="M18 34c3-3 7-3 14 2 7-5 11-5 14-2-2 10-7 15-14 15s-12-5-14-15Z"/><ellipse cx="24" cy="31" rx="2" ry="2.7" fill="#3a3938"/><ellipse cx="40" cy="31" rx="2" ry="2.7" fill="#3a3938"/><path fill="#764c48" d="m32 36 3 3-3 2-3-2z"/><path fill="none" stroke="#9a594b" stroke-width="1.5" stroke-linecap="round" d="M32 41v2m-5 1c2 2 8 2 10 0"/><path fill="#7fa77b" d="M47 13c3-5 7-5 9-4-1 5-4 8-9 8 0 3-2 5-4 6 0-4 1-7 4-10Z"/>'},
  {id:"cat",bg:"#f5dce5",art:'<path fill="#ad8cc4" d="m13 24-1-15 14 9h12l14-9-1 15c4 5 6 10 5 16-2 12-11 18-22 18S12 52 10 40c-1-6 1-12 3-16Z"/><path fill="#fbe9ee" d="M20 35c4-2 8-1 12 3 4-4 8-5 12-3-2 8-6 12-12 12s-10-4-12-12Z"/><path fill="#fff" d="M21 30a4 4 0 1 0 8 0 4 4 0 0 0-8 0Zm14 0a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z"/><circle cx="25" cy="30" r="1.8" fill="#50425b"/><circle cx="39" cy="30" r="1.8" fill="#50425b"/><path fill="#db8ca6" d="m32 35 3 3-3 2-3-2z"/><path fill="none" stroke="#59475d" stroke-width="1.4" stroke-linecap="round" d="M32 40v3m-5-1c2 2 8 2 10 0"/><path fill="#e58ca8" d="m47 10 2.3 4.2 4.7.6-3.4 3.2.8 4.6-4.4-2.2-4.2 2.2.8-4.6-3.5-3.2 4.8-.6Z"/>'},
  {id:"owl",bg:"#dceaf4",art:'<path fill="#719cbd" d="M14 24 12 14l11 5c5-3 13-3 18 0l11-5-2 10c4 5 5 11 3 17-2 10-10 15-21 15s-19-5-21-15c-2-6-1-12 3-17Z"/><path fill="#b7d7e7" d="M20 40c-5 3-5 9-2 12 4-1 8-4 10-8m16-4c5 3 5 9 2 12-4-1-8-4-10-8"/><circle cx="25" cy="32" r="8" fill="#fff7e4"/><circle cx="39" cy="32" r="8" fill="#fff7e4"/><circle cx="26" cy="32" r="3" fill="#39485a"/><circle cx="38" cy="32" r="3" fill="#39485a"/><path fill="#e8b85e" d="m32 36 4 5h-8z"/><path fill="#d6a65b" d="m23 13 3-6 3 6zm13 0 3-6 3 6z"/><path fill="#e9c66b" d="M45 11h10v2h-10zm3-4h4v4h-4z"/>'},
  {id:"frog",bg:"#deeed9",art:'<path fill="#88b77c" d="M13 25c0-8 6-14 13-14 3 0 5 1 6 3 2-2 4-3 7-3 7 0 13 6 13 14l2 12c0 12-9 19-22 19S10 49 10 37z"/><circle cx="25" cy="22" r="8" fill="#a7d292"/><circle cx="39" cy="22" r="8" fill="#a7d292"/><circle cx="25" cy="22" r="3" fill="#384b3a"/><circle cx="39" cy="22" r="3" fill="#384b3a"/><path fill="#dff0cb" d="M20 37c5-5 19-5 24 0 0 8-5 12-12 12s-12-4-12-12Z"/><path fill="none" stroke="#54744e" stroke-width="2" stroke-linecap="round" d="M26 41c3 3 9 3 12 0"/><path fill="#e5a4b4" d="M48 7c0 4-3 6-6 6s-6-2-6-6 6-6 6-6 6 2 6 6Z"/><circle cx="42" cy="7" r="2" fill="#fff5d8"/>'},
  {id:"bear",bg:"#f5e9c9",art:'<circle cx="19" cy="21" r="10" fill="#c78e62"/><circle cx="45" cy="21" r="10" fill="#c78e62"/><circle cx="19" cy="21" r="5" fill="#e9bd91"/><circle cx="45" cy="21" r="5" fill="#e9bd91"/><path fill="#c78e62" d="M12 35c0-12 8-21 20-21s20 9 20 21v5c0 12-8 18-20 18S12 52 12 40z"/><ellipse cx="32" cy="39" rx="11" ry="9" fill="#f3d8b3"/><circle cx="25" cy="32" r="2.2" fill="#493b35"/><circle cx="39" cy="32" r="2.2" fill="#493b35"/><ellipse cx="32" cy="37" rx="3" ry="2.2" fill="#69483f"/><path fill="none" stroke="#69483f" stroke-width="1.5" stroke-linecap="round" d="M32 40v3m-5 0c3 3 7 3 10 0"/><path fill="#7f9f84" d="M13 47h38v6H13z"/><path fill="#e1a96c" d="m32 45 5 5-5 5-5-5z"/>'},
  {id:"dragon",bg:"#e4def5",art:'<path fill="#8f82ba" d="m13 27 5-13 9 5h10l9-5 5 13c4 4 6 10 4 17-2 10-11 16-23 16S11 54 9 44c-2-7 0-13 4-17Z"/><path fill="#b2a5d8" d="m14 34-9-8 3 17 13 4m29-13 9-8-3 17-13 4"/><path fill="#d4c7ec" d="M20 35c4-3 8-2 12 2 4-4 8-5 12-2-2 8-7 12-12 12s-10-4-12-12Z"/><circle cx="25" cy="30" r="2.3" fill="#39374b"/><circle cx="39" cy="30" r="2.3" fill="#39374b"/><path fill="#e9b76b" d="m32 36 3 4-3 2-3-2z"/><path fill="#e3a966" d="m22 16 2-9 7 9zm20 0 2-9 7 9z"/><path fill="#f2b27b" d="M45 8c5 1 7 5 5 8-2 2-5 1-6-1 3 0 3-3 1-4Z"/><circle cx="19" cy="48" r="2" fill="#f4d99a"/>'},
  {id:"axolotl",bg:"#f8dfe8",art:'<path fill="#e894aa" d="M12 28c-5-4-7-10-6-15 6 1 10 5 12 11m-8 2c-4-5-5-11-3-16 7 2 11 7 12 13m33 5c5-4 7-10 6-15-6 1-10 5-12 11m8 2c4-5 5-11 3-16-7 2-11 7-12 13"/><path fill="#ea9bb0" d="M14 31c0-10 8-18 18-18s18 8 18 18v8c0 11-7 16-18 16s-18-5-18-16Z"/><ellipse cx="25" cy="33" rx="2.2" ry="3" fill="#514550"/><ellipse cx="39" cy="33" rx="2.2" ry="3" fill="#514550"/><path fill="#ffd1d1" d="M24 41c5-3 11-3 16 0-1 5-4 8-8 8s-7-3-8-8Z"/><path fill="none" stroke="#a65f78" stroke-width="1.5" stroke-linecap="round" d="M29 43c2 1 4 1 6 0"/><path fill="#eac878" d="m32 4 2.5 5 5.5.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.5-.8Z"/>'},
  {id:"ghost",bg:"#dce8f1",art:'<path fill="#8fb5c8" d="M14 29c0-11 7-19 18-19s18 8 18 19v24l-7-4-7 4-6-4-7 4-9-4z"/><path fill="#cbe0e5" d="M20 37c0-7 5-12 12-12s12 5 12 12v9c-3-2-5-2-7 0-3-2-6-2-9 0-3-2-5-2-8 0z"/><ellipse cx="26" cy="36" rx="2.4" ry="3.3" fill="#3e5661"/><ellipse cx="38" cy="36" rx="2.4" ry="3.3" fill="#3e5661"/><path fill="none" stroke="#547681" stroke-width="1.8" stroke-linecap="round" d="M28 44c2 2 6 2 8 0"/><path fill="#9a87c1" d="m42 8 2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7Z"/><path fill="#e6a97b" d="m17 15 4-8 4 9z"/>'},
  {id:"hedgehog",bg:"#f8e7ce",art:'<path fill="#bc8c5d" d="m11 34 2-17 8 8-1-14 10 10 5-14 5 15 10-8-1 15 8-5-4 18H14z"/><path fill="#e1ad78" d="M13 37c0-11 8-18 19-18s19 7 19 18v4c0 11-7 16-19 16s-19-5-19-16Z"/><path fill="#f3d2ad" d="M22 39c4-5 16-5 20 0-1 8-5 11-10 11s-9-3-10-11Z"/><circle cx="25" cy="33" r="2.1" fill="#483c35"/><circle cx="39" cy="33" r="2.1" fill="#483c35"/><circle cx="32" cy="40" r="2.5" fill="#634a3e"/><path fill="none" stroke="#634a3e" stroke-width="1.4" d="M20 31h10m4 0h10m-14 0h4m-14 0-4-2m28 2 4-2"/><path fill="#79a383" d="M47 12c3-5 7-5 9-4-1 5-4 8-9 8 0 3-2 5-4 6 0-4 1-7 4-10Z"/>'},
  {id:"raccoon",bg:"#e4def0",art:'<path fill="#9b91ad" d="M14 25 12 10l13 7h14l13-7-2 15c4 5 5 10 4 16-2 11-10 17-22 17S12 52 10 41c-1-6 0-11 4-16Z"/><path fill="#5e586d" d="M15 30c6-5 12-5 17 1 5-6 11-6 17-1-1 8-6 12-17 12S16 38 15 30Z"/><ellipse cx="25" cy="32" rx="2.2" ry="2.8" fill="#fff1d5"/><ellipse cx="39" cy="32" rx="2.2" ry="2.8" fill="#fff1d5"/><path fill="#e4d7c2" d="M23 41c5-4 13-4 18 0-2 5-5 7-9 7s-7-2-9-7Z"/><path fill="#66566f" d="m32 39 3 3-3 2-3-2z"/><path fill="#d68eaa" d="M18 49h28l-4 8H22z"/><path fill="#f2cb7c" d="m44 10 2-5 2 5h5l-4 3 2 5-5-3-4 3 1-5-4-3z"/>'}
];

function getStoredReaderProfile() {
  const lang = getCurrentLang();
  const t = TRANSLATIONS[lang] || TRANSLATIONS.cs;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_READER_PROFILE) || "{}");
    return {
      nickname: String(stored.nickname || t.profile_default_nickname),
      avatar: READER_MASCOTS.some(mascot => mascot.id === stored.avatar) ? stored.avatar : "fox"
    };
  } catch (_) {
    return { nickname: t.profile_default_nickname, avatar: "fox" };
  }
}

function storeReaderProfile(profile) {
  try { localStorage.setItem(STORAGE_KEY_READER_PROFILE, JSON.stringify(profile)); }
  catch (error) { console.error("Profil se nepodařilo uložit.", error); }
}

function readerMascotLabel(id) {
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  return t["avatar_" + id] || id;
}

function renderReaderMascot(id, className = "") {
  const mascot = READER_MASCOTS.find(item => item.id === id) || READER_MASCOTS[0];
  return '<svg class="reader-mascot ' + escapeHtml(className) + '" viewBox="0 0 64 64" role="img" aria-label="' + escapeHtml(readerMascotLabel(mascot.id)) + '">' +
    '<circle cx="32" cy="32" r="31" fill="' + mascot.bg + '"/>' + mascot.art + '</svg>';
}

function renderHeaderProfileButton() {
  const button = document.getElementById("user-profile-quick-btn");
  const icon = document.getElementById("header-profile-mascot");
  if (!button || !icon) return;
  const profile = getStoredReaderProfile();
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  icon.innerHTML = renderReaderMascot(profile.avatar, "header-mascot");
  button.setAttribute("aria-label", (t.profile_open_account || "Otevřít účet") + ": " + profile.nickname);
  button.title = profile.nickname;
}

function renderUserProfileSettings() {
  const gallery = document.getElementById("profile-avatar-gallery");
  const preview = document.getElementById("settings-profile-avatar");
  const input = document.getElementById("profile-nickname-input");
  if (!gallery && !preview && !input) return;
  const profile = getStoredReaderProfile();
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  if (input && document.activeElement !== input) input.value = profile.nickname;
  if (preview) preview.innerHTML = renderReaderMascot(profile.avatar, "settings-mascot");
  if (gallery) {
    gallery.setAttribute("aria-label", t.profile_avatar_label || "Choose a character");
    gallery.innerHTML = READER_MASCOTS.map(mascot =>
      '<button type="button" class="profile-avatar-option ' + (profile.avatar === mascot.id ? 'is-selected' : '') +
      '" data-avatar-id="' + mascot.id + '" aria-pressed="' + (profile.avatar === mascot.id) +
      '" aria-label="' + escapeHtml(readerMascotLabel(mascot.id)) + '" title="' + escapeHtml(readerMascotLabel(mascot.id)) +
      '" onclick="selectReaderMascot(\'' + mascot.id + '\')">' + renderReaderMascot(mascot.id, "gallery-mascot") +
      '<span>' + escapeHtml(readerMascotLabel(mascot.id)) + '</span></button>'
    ).join("");
  }
}

function selectReaderMascot(id) {
  if (!READER_MASCOTS.some(mascot => mascot.id === id)) return;
  const profile = getStoredReaderProfile();
  const input = document.getElementById("profile-nickname-input");
  if (input && input.value.trim()) profile.nickname = input.value.trim();
  profile.avatar = id;
  storeReaderProfile(profile);
  renderUserProfileSettings();
  renderHeaderProfileButton();
}

function saveUserProfileSettings() {
  const profile = getStoredReaderProfile();
  const input = document.getElementById("profile-nickname-input");
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  const nickname = input ? input.value.trim().slice(0, 32) : profile.nickname;
  profile.nickname = nickname || t.profile_default_nickname;
  storeReaderProfile(profile);
  renderUserProfileSettings();
  renderHeaderProfileButton();
}

function openSelfProfileModal() {
  const modal = document.getElementById("self-profile-modal");
  const content = document.getElementById("self-profile-content");
  if (!modal || !content) return;
  const profile = getStoredReaderProfile();
  const reading = getCurrentReadingBook();
  const t = TRANSLATIONS[getCurrentLang()] || TRANSLATIONS.cs;
  let readingSummary = '<p class="profile-no-reading">' + escapeHtml(t.profile_no_reading) + '</p>';
  if (reading) {
    const today = localDateKey();
    const yesterday = shiftLocalDate(today, -1);
    const streak = (reading.lastReadDate === today || reading.lastReadDate === yesterday) ? Number(reading.streakCount) || 0 : 0;
    readingSummary = '<div class="profile-reading-summary">' + readingBookCoverMarkup(reading) +
      '<div><span>' + escapeHtml(t.profile_current_book) + '</span><strong>' + escapeHtml(reading.title) + '</strong>' +
      '<small>' + escapeHtml(reading.author || "") + '</small>' +
      '<em>' + renderFlameIcon("profile-flame-icon") + '<b>' + streak + '</b> ' + escapeHtml(t.reading_streak_suffix) + '</em></div></div>';
  }
  content.innerHTML = '<div class="self-profile-heading">' + renderReaderMascot(profile.avatar, "profile-mascot-large") +
    '<div><h3 id="self-profile-title">' + escapeHtml(profile.nickname) + '</h3><p>' + escapeHtml(t.profile_account_subtitle) + '</p></div></div>' +
    readingSummary;
  modal.classList.remove("hidden");
}

function closeSelfProfileModal() {
  const modal = document.getElementById("self-profile-modal");
  if (modal) modal.classList.add("hidden");
}

function editSelfProfile() {
  closeSelfProfileModal();
  navigateTo("screen-settings");
}
