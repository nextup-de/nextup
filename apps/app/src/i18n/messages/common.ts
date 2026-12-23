// Words used in many places. Other namespaces copy a word they need; only this one is imported across.
import { defineMessages } from "../define";

export const common = defineMessages({
  en: {
    cancel: "Cancel",
    close: "Close",
    back: "Back",
    next: "Next",
    done: "Done",
    loading: "Loading…",
    retry: "Try again",
    yes: "Yes",
    no: "No",
    today: "Today",
    yesterday: "Yesterday",
    days_one: "{count} day",
    days_other: "{count} days",
    showAll: "Show all {count}",
    showLess: "Show less",
  },
  de: {
    cancel: "Abbrechen",
    close: "Schließen",
    back: "Zurück",
    next: "Weiter",
    done: "Fertig",
    loading: "Lädt…",
    retry: "Erneut versuchen",
    yes: "Ja",
    no: "Nein",
    today: "Heute",
    yesterday: "Gestern",
    days_one: "{count} Tag",
    days_other: "{count} Tage",
    showAll: "Alle {count} anzeigen",
    showLess: "Weniger anzeigen",
  },
});
