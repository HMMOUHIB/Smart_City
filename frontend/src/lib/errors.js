// Turns an ApiError into words a citizen understands. The server sends English technical
// messages; the UI shows French or English, keyed on the error code and details.
import { STATUS } from './constants.js';
import { tr } from '../i18n/index.js';

const FIELD_LABEL_FR = {
  categoryCode: 'la catégorie', severity: 'la gravité', description: 'la description', lat: 'la position', lng: 'la position',
  email: "l'adresse e-mail", password: 'le mot de passe', name: 'le nom', photoKey: 'la photo', label: 'le libellé',
  weight: 'le poids', code: 'le code', operatorId: "l'opérateur", note: 'la note', text: 'le commentaire', joinIncidentId: "l'incident",
};

const FIELD_LABEL = new Proxy(FIELD_LABEL_FR, { get: (o, k) => (o[k] ? tr(o[k]) : undefined) });
const statusLabel = (s) => STATUS[s]?.label?.toLowerCase() || s;

export function describeError(error) {
  if (!error) return null;
  const { status = 0, code, details = {}, requestId } = error;
  const base = { requestId, field: details.field, retryable: false };

  if (status === 0) return { ...base, retryable: true, title: tr('Connexion impossible'), message: tr('Le serveur ne répond pas. Vérifiez votre connexion puis réessayez.') };
  if (status === 400) {
    const what = FIELD_LABEL[details.field];
    return { ...base, title: tr('Vérifiez le formulaire'), message: what ? tr('Il y a un problème avec {what} : {msg}', { what, msg: frenchValidation(error.message) }) : frenchValidation(error.message) };
  }
  if (status === 401) {
    if (code === 'UNAUTHORIZED' && /password/i.test(error.message)) return { ...base, title: tr('Identifiants incorrects'), message: tr('E-mail ou mot de passe incorrect.') };
    return { ...base, title: tr('Session expirée'), message: tr('Reconnectez-vous pour continuer.') };
  }
  if (status === 403) return { ...base, title: tr("Vous n'avez pas accès"), message: /deactivated/i.test(error.message) ? tr('Ce compte est désactivé. Contactez la municipalité.') : tr("Cette action ou cette page n'est pas autorisée pour votre compte.") };
  if (status === 404) return { ...base, title: tr('Introuvable'), message: tr("Cet élément n'existe pas ou a été supprimé.") };
  if (status === 409) {
    if (details.field === 'email') return { ...base, title: tr('E-mail déjà utilisé'), message: tr('Un compte existe déjà avec cette adresse.') };
    if (details.field === 'code') return { ...base, title: tr('Code déjà utilisé'), message: tr('Une catégorie porte déjà ce code.') };
    return { ...base, retryable: true, title: tr('Modifié entre-temps'), message: tr("Quelqu'un a modifié cet élément en même temps que vous. Les données ont été rechargées.") };
  }
  if (status === 422) return { ...base, title: tr('Action impossible'), message: ruleMessage(code, details, error.message) };
  if (status === 503) return { ...base, retryable: true, title: tr('Service occupé'), message: tr('Trop de demandes en même temps. Réessayez dans un instant.') };
  return { ...base, retryable: true, title: tr('Erreur du service'), message: tr('Une erreur inattendue est survenue. Réessayez ; si elle persiste, communiquez la référence ci-dessous.') };
}

function ruleMessage(code, d, fallback) {
  switch (code) {
    case 'INVALID_TRANSITION':
      if (d.expected && d.from) return tr("Cet incident est « {from} » : l'étape suivante est « {next} ». Les étapes ne peuvent pas être sautées.", { from: statusLabel(d.from), next: statusLabel(d.expected) });
      return tr("Cet incident ne peut plus changer d'étape.");
    case 'USE_ASSIGN': return tr("Pour passer à « assigné », choisissez l'opérateur responsable.");
    case 'NOT_A_DUPLICATE': return tr("Cet incident n'est plus ouvert ou trop éloigné. Envoyez votre signalement comme un nouveau problème.");
    case 'NOT_MERGEABLE': return tr('Seuls les incidents signalés ou examinés peuvent être fusionnés.');
    case 'TARGET_CLOSED': return tr("L'incident cible n'est plus ouvert.");
    case 'INCIDENT_MERGED': return tr('Cet incident a été fusionné dans un autre.');
    case 'ALREADY_ASSIGNED': return tr("L'incident est déjà confié à cet opérateur.");
    case 'NOT_AN_OPERATOR': return tr("La personne choisie n'est pas un opérateur.");
    case 'OPERATOR_INACTIVE': return tr('Ce compte opérateur est désactivé.');
    case 'EVIDENCE_NOT_ALLOWED': return tr("Les preuves s'ajoutent pendant le traitement ou après la résolution.");
    case 'SELF_DEACTIVATION': return tr('Vous ne pouvez pas désactiver votre propre compte.');
    case 'SAME_INCIDENT': return tr('Un incident ne peut pas être fusionné avec lui-même.');
    default: return fallback;
  }
}

function frenchValidation(msg = '') {
  if (msg && tr('champ obligatoire') !== 'champ obligatoire') return msg.replace(/^Request body must be a JSON object$/, 'invalid request'); // English UI: server text is already English
  return msg
    .replace(/^(.+) is required$/, 'champ obligatoire')
    .replace(/^.+ must be at least (\d+) characters$/, 'au moins $1 caractères')
    .replace(/^.+ must be at most (\d+) characters$/, 'au plus $1 caractères')
    .replace(/^.+ must be between (.+) and (.+)$/, 'valeur entre $1 et $2')
    .replace(/^.+ must be one of: (.+)$/, 'valeur non autorisée')
    .replace(/^.+ has an invalid format$/, 'format invalide')
    .replace(/^The photo was rejected: (.+)$/, 'photo refusée ($1)')
    .replace(/^Request body must be a JSON object$/, 'requête invalide');
}
