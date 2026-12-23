// The login page's single sign-on: the errors a refused sign-in shows (EID). One key per SsoError.
import { defineMessages } from "../define";

export const ssoLogin = defineMessages({
  en: {
    inactive: "This account is no longer active at {company}.",
    not_on: "Single sign-on is not switched on for {company}.",
    demo_company: "Single sign-on is not available for a demo company.",
    invalid_response: "The sign-in answer could not be checked. Try again.",
    email_unverified: "Your email is not verified at your sign-in provider.",
    state: "The sign-in does not belong to an open request. Start again.",
    expired: "The sign-in took too long. Start again.",
    no_email: "Your sign-in provider did not send an email address.",
    unknown_user: "Nobody at {company} has this email.",
    ambiguous: "More than one account at {company} has this email. Ask your admin.",
    private_address: "Your sign-in provider's address is not public, so NextUp does not call it. Ask your admin.",
    failed: "The sign-in did not work. Try again or ask your admin.",
  },
  de: {
    inactive: "Dieses Konto ist bei {company} nicht mehr aktiv.",
    not_on: "Die Einmalanmeldung ist für {company} nicht eingeschaltet.",
    demo_company: "Die Einmalanmeldung gibt es für eine Demo-Firma nicht.",
    invalid_response: "Die Antwort der Anmeldung konnte nicht geprüft werden. Versuchen Sie es noch einmal.",
    email_unverified: "Ihre E-Mail ist bei Ihrem Anmeldedienst nicht bestätigt.",
    state: "Die Anmeldung gehört zu keiner offenen Anfrage. Beginnen Sie neu.",
    expired: "Die Anmeldung hat zu lange gedauert. Beginnen Sie neu.",
    no_email: "Ihr Anmeldedienst hat keine E-Mail-Adresse geschickt.",
    unknown_user: "Bei {company} hat niemand diese E-Mail.",
    ambiguous: "Bei {company} haben mehrere Konten diese E-Mail. Fragen Sie Ihre Admin-Person.",
    private_address: "Die Adresse Ihres Anmeldedienstes ist nicht öffentlich, deshalb ruft NextUp sie nicht auf. Fragen Sie Ihre Admin-Person.",
    failed: "Die Anmeldung hat nicht funktioniert. Versuchen Sie es noch einmal oder fragen Sie Ihre Admin-Person.",
  },
});
