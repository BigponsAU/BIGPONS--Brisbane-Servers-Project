/**
 * Baseline value proposition language for public marketing.
 * Import from pages so scope, presence, and delivery claims stay consistent site-wide.
 */
export const valueProposition = {
  brandEyebrow: 'BIGPONS · Access to truth in technology',

  /** Hero / inline CTA to the account workspace and portal voice framework */
  portalCtaLabel: 'Account workspace',

  /**
   * Default meta / OpenGraph description when a page omits `description`.
   */
  metaDefault:
    'BIGPONS quotes hardware and software (pre-ordered and drop-shipped, no stock held), fixed-price bundles, Wasabi storage and Microsoft licensing. Setup, support and backup are optional add-ons. Prices are by quote.',

  /**
   * One-sentence core promise (reference for intros, pitches, or future components).
   */
  corePromise:
    'Hardware, software and fixed-price bundles are quoted before you commit. Setup, support and backup are optional add-ons. No hourly rates, and no prices published on this site.',

  audience: 'Australian SMEs and growth-stage teams',

  /**
   * Site-wide voice: assertive, evidence-led, actionable. Prefer inference from
   * documented context over vague claims or “we stated” phrasing.
   */
  voice: {
    inferenceNotAssertion:
      'Conclusions follow from evidence, operating context, and agreed scope—not unsupported claims or hand-waving.',
    actionablePrimary:
      'Language stays primary-source in tone: specific, documented, and oriented to decisions you can act on.',
    resourcefulDelivery:
      'Resources and counsel are sized to implementation—trade-offs, sequencing, and costs visible before you commit.',
  },

  fragments: {
    agreedDelivery:
      'Scope, sequencing, and costs stay visible before you commit; delivery follows what we document together.',
    presenceAndOps:
      'Public-facing sites and internal systems alike are tied to operating value, not vanity deliverables.',
    evidenceLed:
      'Guidance stays evidence-led and sized to your industry and constraints—not generic vendor pitches.',
  },

  home: {
    title: 'Hardware, software and fixed-price bundles',
    description:
      'BIGPONS supplies hardware and software by quote — sourced through distributors, pre-ordered and drop-shipped, with no stock held — plus fixed-price bundles. Setup, support and backup are optional add-ons. Wasabi storage and Microsoft licensing are quoted the same way.',
    heroTitle: 'Access to truth in technology',
    heroSubtitle:
      'Hardware and software are quoted, pre-ordered and drop-shipped. Fixed-price bundles, Wasabi storage and Microsoft licensing use the same quote. Setup, support and backup are optional add-ons. No hourly rates, and no prices on this site.',
    coreServicesLead:
      'The current offer is product-led: quoted hardware and software, fixed-price bundles, data storage and Microsoft licensing. Support, setup and backup are add-ons.',
    /** Supporting bands — aligned to site voice: context, evidence, action; scope visible before commit. */
    challengePanel: {
      eyebrow: 'Where initiatives stall',
      lead: 'When modernisation stalls, the cause is usually incomplete context — not a shortage of tools. The same early gaps appear across Australian SMEs.',
      points: [
        {
          title: 'Scope before platforms',
          body: 'Committing to platforms before success criteria are documented locks budget into the wrong shape.',
        },
        {
          title: 'Grants before spend',
          body: 'Incentives discovered after capital is committed leave funding unused that could have reduced implementation cost.',
        },
        {
          title: 'Fit over demos',
          body: 'Vendor demonstrations are not evidence of fit for your operations, compliance posture, or team capacity.',
        },
      ],
    },
    solutionsPanel: {
      eyebrow: 'How patterns are used',
      lead: 'Each pattern is a starting frame sized to your industry and constraints — not a product catalogue. We adapt it before recommending spend.',
      points: [
        {
          title: 'Evidence first',
          body: 'Operating context and constraints lead; tooling follows only where it earns its place.',
        },
        {
          title: 'Sequencing before tooling',
          body: 'Phased delivery keeps risk visible and each step testable before further spend.',
        },
        {
          title: 'Measurable outcomes',
          body: 'Recommendations stay tied to results you can assess against the scope we agreed.',
        },
      ],
    },
    partnershipCards: [
      {
        title: 'Efficient delivery',
        description:
          'We run the analysis and preparation work; you focus on decisions. Outputs stay clear, actionable, and implementation-ready.',
        icon: 'speed',
      },
      {
        title: 'Australian market expertise',
        description:
          'Brisbane-based, serving Australian businesses. Grant or tax comments on this site are general — confirm eligibility and tax treatment with your adviser.',
        icon: 'location',
      },
      {
        title: 'Clear ownership',
        description:
          'You approve direction, budget, and risk. We prepare the analysis, comparisons, and documentation so those decisions stay grounded in evidence.',
        icon: 'partnership',
      },
      {
        title: 'Decision-ready documentation',
        description:
          'Trade-offs, costs, and sequencing are documented before major spend, so leadership can approve with confidence and revisit as priorities change.',
        icon: 'documents',
      },
    ],
    inquiryPanel: {
      eyebrow: 'What happens next',
      lead: 'We respond with practical next steps sized to your industry and constraints — evidence-led guidance, not a generic pitch. Scope and costs stay visible before you commit.',
      points: [
        'Clarify goals, constraints, and timing from what you shared',
        'Map feasible options, sequencing, and rough effort',
        'Note grants or compliance requirements that may apply',
        'Propose a consultation when a deeper review is warranted',
      ],
      contactEyebrow: 'Direct contact',
      phone: '+61 490 478 864',
      phoneNote: 'Consultations by appointment',
      email: 'support@brisbaneservers.com',
      emailNote: 'Enquiries and support',
      location: 'Brisbane, Queensland',
      locationNote: 'Serving businesses across Australia',
    },
    proofPanel: {
      eyebrow: 'How engagements stay grounded',
      lead: 'The same constraints that shape recommendations also shape delivery — so documentation remains useful when priorities change.',
      points: [
        {
          title: 'Direct attention',
          body: 'Each quote and supply job is handled by the person doing the work, not passed along a chain.',
        },
        {
          title: 'Tooling where it earns',
          body: 'Modern tooling is used where it reduces risk and cost; proven technology stays where reliability is the responsible choice.',
        },
        {
          title: 'Documentation you can reuse',
          body: 'Decisions, trade-offs, and sequencing are written so leadership can revisit them without starting from zero.',
        },
      ],
    },
    /** Homepage thesis — context, evidence, agreed scope, then delivery that matches. */
    valuePath: {
      eyebrow: 'Engagement model',
      steps: [
        {
          title: 'Clarify',
          body: 'Document constraints, priorities, and what success looks like in your operations — not a vendor catalogue.',
        },
        {
          title: 'Evidence',
          body: 'Weigh options against industry rules, grants, capacity, and risk so recommendations stay grounded.',
        },
        {
          title: 'Agree',
          body: 'Confirm scope, sequencing, and costs in writing before major spend — trade-offs visible up front.',
        },
        {
          title: 'Deliver',
          body: 'Supply what the accepted quote covers: hardware, software, a fixed-price bundle, or an add-on such as setup, support or backup.',
        },
      ],
      outcome:
        'Scope, sequencing, and costs stay visible before you commit; delivery follows what we document together — so decisions remain defensible as priorities change.',
    },
    clientsContact: {
      eyebrow: 'Next step',
      title: 'Discuss your industry or initiative',
      lead: 'Consultations are available by appointment. Tell us what you need to achieve and we will map options, effort, and risk so you can decide with confidence.',
      ctaLabel: 'Submit an enquiry',
      phone: '+61 490 478 864',
      phoneNote: 'Consultations by appointment',
      email: 'support@brisbaneservers.com',
      emailAlt: 'connect@brisbaneservers.com',
      location: 'Brisbane, Queensland',
      locationNote: 'Physical and online consultations across Australia',
    },
  },

  about: {
    description:
      'Matthew O\'Donnell trades as BIGPONS (ABN 93 297 393 962) and publishes brisbaneservers.com. Hardware and software are quoted and drop-shipped. Brisbane Servers is the site name, not a registered business name.',
    heroSubtitle:
      'Price and scope are agreed in a quote before you commit. Hardware and software are pre-ordered through distributors and drop-shipped — no stock is held. Setup, support and backup are fixed-price add-ons when you want them.',
    correctionsTitle: 'Corrections welcome',
    correctionsBody:
      'If you identify an error, a gap in reasoning, or a challenge to a conclusion we have documented, contact us. Openness to correction is part of how we maintain quality: challenge tests whether our inference chain and evidence base still hold—not whether we avoid scrutiny.',
    correctionsContact: 'connect@brisbaneservers.com',
    sections: {
      mission: {
        eyebrow: 'Why we exist',
        title: 'Our mission',
        byline:
          'Documented, evidence-based technology guidance for Australian businesses, replacing vendor noise with practical, context-aware direction.',
      },
      philosophy: {
        eyebrow: 'How we consult',
        title: 'How we work with you',
        byline:
          'Clarity over theatre: evidence, structure, and language that help you approve scope, budget, and risk with confidence.',
      },
      portalVoice: {
        eyebrow: 'Workspace standard',
        title: 'Portal voice framework',
        byline:
          'The same rules shape public resources, community notes, and the account workspace — context, evidence, and action in every section.',
      },
      bigpons: {
        eyebrow: 'Operator',
        title: 'A BIGPONS project',
        byline:
          'Matthew O\'Donnell trades as BIGPONS (ABN 93 297 393 962). This website is brisbaneservers.com. Brisbane Servers is not a registered business name.',
      },
      sme: {
        eyebrow: 'Australian SMEs',
        title: 'Why that matters for your business',
        byline:
          'The market is loud and your runway is finite. We narrow options to what fits your industry, compliance posture, and budget, then support delivery.',
      },
    },
  },

  cookies: {
    message:
      'Essential cookies are always used to run the site. Optional analytics cookies are used only if you choose Accept. Choose Accept or Decline.',
    acceptLabel: 'Accept all',
    declineLabel: 'Decline',
  },

  services: {
    description:
      'Quoted hardware and software, fixed-price bundles, Wasabi storage and Microsoft licensing. Setup, support and backup are optional add-ons. No hourly rates and no published prices.',
    heroTitle: 'Quoted supply and fixed-price bundles',
    heroSubtitle:
      'Hardware and software are sourced through distributors, pre-ordered and drop-shipped. Bundles are a fixed quote. Setup, support and backup are add-ons. No hourly rates, and no dollar amounts on this site.',
    sections: {
      delivery: {
        eyebrow: 'Engagement model',
        title: 'How delivery works in practice',
        byline:
          'Tell us what you need. We quote hardware, software, a fixed-price bundle, or an add-on. Nothing is ordered, and no price is charged, until you accept the quote.',
      },
      valueProfile: {
        eyebrow: 'Recommendation lens',
        title: 'Value profiling',
        byline:
          'We weight business size, cost reasonableness, grants, industry rules, and time saved — so recommendations are customised, not templated.',
      },
    },
  },

  contribute: {
    description:
      'Improve industry resources with verified contributions, token rewards, and transparent community notes aligned to our consulting voice.',
    sections: {
      programme: {
        eyebrow: 'Community programme',
        title: 'Why contribute',
        byline:
          'Field-tested context strengthens every hub and the inference corpus BIGPONS maintains — including Brisbane 2032 network implementation history captured for future contemplation on Resources.',
      },
      pipeline: {
        eyebrow: 'Review pipeline',
        title: 'How the pipeline works',
        byline:
          'Your submission and the curated community note appear side by side on topic pages — readers see your view and the reviewed summary.',
      },
      benefits: {
        eyebrow: 'What you gain',
        title: 'Benefits for contributors',
        byline:
          'Tokens, visibility, and a workspace to track submissions — browsing stays public; sign in when you want to contribute or save progress.',
      },
      getStarted: {
        eyebrow: 'Next step',
        title: 'Get started',
        byline:
          'Sign in once at your account page (Google or email), then contribute from any industry topic. Browsing stays open without an account.',
      },
    },
  },

  projects: {
    description:
      'Illustrative scenarios for how a quote might be shaped. They are not verified client engagements and they do not publish prices or measured results.',
    heroTitle: 'Scenarios, not client results',
    heroSubtitle:
      'The write-ups are illustrative. They are not verified client engagements, and they do not publish prices or measured outcomes.',
  },

  projectObjective: {
    description:
      'An owned Brisbane or Queensland data facility is a long-term direction, only if demand proves it. It is not operating today. The current offer is quoted hardware, software and fixed-price bundles.',
    implementationLead:
      'BIGPONS does not operate a data facility today. An owned Brisbane or Queensland facility is a long-term direction, built only once demand proves it. Today the offer is quoted hardware and software, fixed-price bundles, and optional setup, support and backup.',
  },

  resources: {
    description:
      'Industry notes for Australian businesses. They are background for a quote, not a price list and not measured client results. Brisbane 2032 material is civic context; BIGPONS does not operate a data facility today.',
    heroTitle: 'Resources and insights',
    heroSubtitle:
      'Practical articles and playbooks—grants, automation, compliance-aware technology—so you can decide with context, evidence, and next actions in one place.',
    searchPlaceholder:
      'Search by industry, topic, or keyword',
    searchLabel: 'Search resources',
    industryEyebrow: 'Industry hub',
    topicEyebrow: 'Topic guide',
    whyHubTitle: 'Why this hub exists',
    opportunityTitle: 'Where technology earns its place',
    decisionTitle: 'How to use these guides',
    decisionLead:
      'Each section carries context, evidence, and action together — so you are not waiting until the end of a long article to understand what matters or what to do next.',
  },

  inquiry: {
    title: 'Discuss your industry or initiative',
    subtitle:
      'Share your business context and what you are exploring. We respond with practical next steps sized to your constraints and agreed scope.',
    nameLabel: 'Name',
    namePlaceholder: 'Your name',
    emailLabel: 'Email',
    emailPlaceholder: 'name@yourbusiness.com.au',
    industryLabel: 'Industry',
    industryPlaceholder: 'Select your industry',
    messageLabel: 'Your enquiry',
    messagePlaceholder:
      'Outline your goals, constraints, or questions. We will map feasible options and sequencing.',
    submitLabel: 'Submit an enquiry',
    disclaimer:
      'We provide evidence-led guidance sized to your industry and budget. Scope and costs stay visible before you commit.',
  },
} as const;
