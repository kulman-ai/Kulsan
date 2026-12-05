import type { Locale } from "@/app/[locale]/layout"

const en = {
  landing: {
    eyebrow: "THE COMPANY BRAIN",
    metaTitle: "The Company Brain",
    tagline: "From individual intelligence to collective intelligence.",
    description: "Empower your people. Connect your knowledge. Orchestrate your organization.",
    primaryCta: "Explore KULSAN",
    secondaryCta: "Discover our approach",
    pillarsTitle: "Enterprise intelligence infrastructure",
    pillarsIntro: "KULSAN is designed to connect people, organizational knowledge, AI agents and business systems around three objectives.",
    pillars: [
      {
        title: "Empower",
        description: "Help every collaborator make better use of artificial intelligence."
      },
      {
        title: "Connect",
        description: "Build a shared and structured organizational knowledge base."
      },
      {
        title: "Orchestrate",
        description: "Coordinate people, knowledge, AI agents and business systems."
      }
    ],
    approachTitle: "Our approach",
    approachDescription: "Bring the people who make decisions, the knowledge they rely on, and the systems that carry out their work into one shared structure.",
    diagramCaption: "Organizational architecture. KULSAN connects People, Knowledge, AI Agents and Business Systems.",
    people: "People",
    knowledge: "Knowledge",
    agents: "AI Agents",
    systems: "Business Systems"
  },
  navigation: {
    main: "Main navigation",
    home: "Home",
    pricing: "Pricing",
    documentation: "Documentation",
    privacy: "Privacy",
    terms: "Terms",
    openMenu: "Open menu",
    changeLanguage: "Change language",
    dashboard: "Dashboard",
    login: "Login",
    signUp: "Sign Up",
    product: "Product",
    legal: "Legal",
    privacyPolicy: "Privacy Policy",
    termsOfService: "Terms of Service",
    rights: "All rights reserved."
  }
}

const fr: typeof en = {
  landing: {
    eyebrow: "L’INTELLIGENCE DE L’ENTREPRISE",
    metaTitle: "L’intelligence de l’entreprise",
    tagline: "De l’intelligence individuelle à l’intelligence collective.",
    description: "Augmentez les capacités de vos équipes. Connectez vos connaissances. Orchestrez votre organisation.",
    primaryCta: "Découvrir KULSAN",
    secondaryCta: "Découvrir notre approche",
    pillarsTitle: "Infrastructure d’intelligence organisationnelle",
    pillarsIntro: "KULSAN vise à relier les collaborateurs, les connaissances de l’organisation, les agents IA et les systèmes métier autour de trois objectifs.",
    pillars: [
      {
        title: "Augmenter",
        description: "Aider chaque collaborateur à mieux utiliser l’intelligence artificielle."
      },
      {
        title: "Connecter",
        description: "Construire une base de connaissances partagée et structurée pour l’organisation."
      },
      {
        title: "Orchestrer",
        description: "Coordonner les collaborateurs, les connaissances, les agents IA et les systèmes métier."
      }
    ],
    approachTitle: "Notre approche",
    approachDescription: "Réunir dans une structure commune les personnes qui prennent les décisions, les connaissances sur lesquelles elles s’appuient et les systèmes qui exécutent leur travail.",
    diagramCaption: "Architecture de l’organisation. KULSAN relie les collaborateurs, les connaissances, les agents IA et les systèmes métier.",
    people: "Collaborateurs",
    knowledge: "Connaissances",
    agents: "Agents IA",
    systems: "Systèmes métier"
  },
  navigation: {
    main: "Navigation principale",
    home: "Accueil",
    pricing: "Tarifs",
    documentation: "Documentation",
    privacy: "Confidentialité",
    terms: "Conditions",
    openMenu: "Ouvrir le menu",
    changeLanguage: "Changer de langue",
    dashboard: "Tableau de bord",
    login: "Se connecter",
    signUp: "S’inscrire",
    product: "Produit",
    legal: "Mentions légales",
    privacyPolicy: "Politique de confidentialité",
    termsOfService: "Conditions d’utilisation",
    rights: "Tous droits réservés."
  }
}

const siteDictionary = { fr, en } satisfies Record<Locale, typeof en>

export function getSiteDictionary(locale: string) {
  return siteDictionary[locale === "en" ? "en" : "fr"]
}
