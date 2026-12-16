import type { Producer } from './source-usage.ts'

// Source : data/LICENSES.md, synthèse par producteur, vérification du 2026-11-24 reprise le 2026-12-16 ; les producteurs absents de la synthèse sont marqués « Non vérifiée » ou « Texte officiel »
const PRODUCERS = {
  geoApi: {
    label: 'geo.api.gouv.fr (découpage administratif)',
    status: 'Ouverte',
    note: 'Licence Ouverte 2.0 du jeu « Découpage administratif » de data.gouv.fr, qui alimente l’API',
  },
  citepaIgt: {
    label: 'CITEPA, inventaire territorialisé (IGT)',
    status: 'Ouverte',
    note: 'Licence Ouverte, jeu publié par Ecolab sur data.gouv.fr',
  },
  citepaOminea: {
    label: 'CITEPA, OMINEA',
    status: 'Conditions',
    note: 'citer le CITEPA à chaque utilisation',
  },
  citepaSecten: {
    label: 'CITEPA, rapport Secten',
    status: 'Conditions',
    note: 'citer le CITEPA à chaque utilisation',
  },
  rareOrec: {
    label: 'RARE, bouquet d’indicateurs des OREC',
    status: 'À clarifier',
    note: 'aucune licence sur data.gouv.fr ; le site du RARE interdit la reproduction sans accord préalable',
    request: { action: 'faire renseigner la licence sur data.gouv.fr', to: 'RARE' },
  },
  snbc3: {
    label: 'Ministère de la Transition écologique, hypothèses de la SNBC3',
    status: 'Ouverte',
    note: 'Licence Ouverte Etalab 2.0 des contenus de ecologie.gouv.fr, sauf droits de tiers',
    request: {
      action: 'faire confirmer que le run 3 est la version du scénario de référence adoptée (décret n° 2026-636 du 16 juillet 2026, lu sur un site secondaire, pas encore sur Légifrance)',
      to: 'DGEC',
    },
  },
  ademeTrajectory: {
    label: 'ADEME, outil de trajectoire GES de référence',
    status: 'À clarifier',
    note: 'aucune licence sur le dépôt incubateur-ademe/snbc3',
    request: { action: 'faire ajouter une licence au dépôt incubateur-ademe/snbc3', to: 'ADEME' },
  },
  ademeBaseEmpreinte: {
    label: 'ADEME, Base Empreinte',
    status: 'À clarifier',
    note: 'conditions générales propres, téléchargeables avec un compte, non lues',
    request: {
      action: 'obtenir le texte des conditions générales et savoir si des extraits peuvent être redistribués dans un paquet public',
      to: 'ADEME',
    },
  },
  ademeBaseCarbone: {
    label: 'ADEME, Base Carbone',
    status: 'Ouverte',
    note: 'Licence Ouverte 2.0 du jeu base-carbone-r-2 de data.gouv.fr',
  },
  ademeAldo: {
    label: 'ADEME, ALDO',
    status: 'Ouverte',
    note: 'Licence Ouverte 2.0',
  },
  ademeLibrairie: {
    label: 'ADEME, librairie (rapports)',
    status: 'À clarifier',
    note: 'usage privé seulement selon les conditions de la librairie ; leur application à une valeur citée n’est pas établie',
    request: { action: 'savoir si citer une valeur chiffrée avec sa source est autorisé', to: 'ADEME' },
  },
  planetSpreadsheet: {
    label: 'ADEME, tableur PlanET V1',
    status: 'À clarifier',
    note: 'tableur introuvable en ligne',
    request: { action: 'savoir s’il sera publié, et sous quelle licence', to: 'ADEME' },
  },
  planetDocumentation: {
    label: 'ADEME, CGDD, DGEC, SGPE, documentation fonctionnelle PlanET (juin 2026)',
    status: 'À clarifier',
    note: 'non publiée à notre connaissance',
    request: { action: 'savoir si elle est publiée, et sous quelle licence', to: 'ADEME, CGDD' },
  },
  sdes: {
    label: 'SDES',
    status: 'Ouverte',
    note: 'Licence Ouverte (v1 pour DiDo) ; citer « SDES, <enquête> » et la date de mise à jour',
  },
  insee: {
    label: 'Insee',
    status: 'Ouverte',
    note: 'Licence Ouverte 2.0 ; « Source : Insee »',
  },
  ceren: {
    label: 'CEREN',
    status: 'À clarifier',
    note: '« © Ceren », aucune clause de réutilisation',
    request: { action: 'demander les conditions de réutilisation des deux valeurs nationales', to: 'CEREN' },
  },
  franceChaleurUrbaine: {
    label: 'France Chaleur Urbaine',
    status: 'Bloquant',
    note: 'l’API est couverte par les mentions du site (réutilisation non commerciale) ; le même contenu CO2 est publié sous Licence Ouverte 2.0 sur data.gouv.fr',
    request: {
      action: 'reconstruire data/reseaux-chaleur depuis le fichier data.gouv.fr « Tracés des réseaux de chaleur et de froid », sous Licence Ouverte 2.0, au lieu de l’API (PR de données à part)',
      to: 'équipe',
    },
  },
  georisques: {
    label: 'Géorisques (IREP)',
    status: 'Ouverte',
    note: 'Licence Ouverte Etalab 2.0',
  },
  unifa: {
    label: 'UNIFA',
    status: 'Bloquant',
    note: '« tous les droits de reproduction […] sont réservés » ; autorisation écrite à demander',
    request: { action: 'demander une autorisation écrite de redistribution, ou trouver une autre source publique', to: 'UNIFA' },
  },
  agenceBio: {
    label: 'Agence Bio',
    status: 'Ouverte',
    note: 'Licence Ouverte 2.0 pour les niveaux département et EPCI',
  },
  agreste: {
    label: 'Agreste (SSP)',
    status: 'Conditions',
    note: '« Source : Agreste », sans modification',
  },
  cartostat: {
    label: 'Cartostat',
    status: 'Ouverte',
    note: 'Licence Ouverte v1, fiche data.gouv.fr',
  },
  labelBasCarbone: {
    label: 'Ministère de la Transition écologique, Label bas carbone, méthode Haies',
    status: 'Non vérifiée',
    note: 'licence non vérifiée',
  },
  abatementCostStudy: {
    label: 'étude « A marginal abatement cost curve for climate change mitigation by additional carbon storage in French agricultural land »',
    status: 'Non vérifiée',
    note: 'valeurs citées depuis la documentation ; licence de l’étude non vérifiée',
  },
  sgpeGuide: {
    label: 'SGPE, guide « Panorama des leviers » (16/02/2024)',
    status: 'Non vérifiée',
    note: 'licence non vérifiée',
  },
  dpeDecree: {
    label: 'arrêté du 13 août 2025 relatif au DPE',
    status: 'Texte officiel',
    note: 'texte réglementaire',
  },
} as const satisfies Readonly<Record<string, Producer>>

type ProducerId = keyof typeof PRODUCERS

export { PRODUCERS }
export type { ProducerId }
