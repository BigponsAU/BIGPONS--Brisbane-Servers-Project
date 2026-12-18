/**
 * Modelable business objective for the Brisbane Servers (BIGPONS) project.
 * Ties civic 2032 network implementation to the Resources inference corpus and
 * documented history used for future contemplation — not a separate product line.
 */

export type ObjectiveIndicator = {
  id: string;
  label: string;
  description: string;
};

export type InferenceSource = {
  id: string;
  label: string;
  href: string;
  role: string;
};

/** Primary route for the program; `#project-purpose` is the modelable objective block. */
export const projectPurposePath = '/brisbane-2032#project-purpose' as const;
export const resourcesInferencePath = '/resources#resources-project-objective' as const;

/** Navigation labels — independent of portal voice framework (editorial standard, not project purpose). */
export const projectPurposeNav = {
  groupTitle: 'Project purpose',
  programPage: { label: 'Brisbane 2032 program', href: projectPurposePath },
  inferenceHub: { label: 'Inference on Resources', href: resourcesInferencePath },
  contribute: { label: 'Contribute evidence', href: '/contribute' },
  publicLead:
    'Project purpose is separate from the voice framework. Voice governs how we write. Project purpose records why Brisbane will need network capacity by 2032, and states that an owned data facility is a future direction only — not something BIGPONS operates today.',
} as const;

export const brisbaneServersProjectObjective = {
  id: 'brisbane-servers-inference-implementation',
  programName: 'Brisbane Servers project',
  operator: 'BIGPONS',

  /**
   * Single modelable outcome: implementation of network capacity work,
   * documented so inference (on Resources and in workspace data) stays grounded.
   */
  primaryOutcome:
    'Record why Brisbane will need network capacity for 2032, without claiming that BIGPONS is building it. An owned Brisbane or Queensland data facility is a long-term direction, and only if demand proves it. It does not exist today.',

  businessObjective: {
    title: 'Modelable business objective',
    summary:
      'The page records civic context for 2032: what the city is likely to need, and what BIGPONS is not doing today. The current business is quoted hardware and software, fixed-price bundles, and optional add-ons — not an operating data facility.',
    implementationGoal:
      'BIGPONS does not operate a data centre or deliver the Games network. If an owned Brisbane or Queensland facility is ever built, that happens only after demand proves it. Until then, supply is by quote: pre-order and drop-ship, no stock held.',
  },

  indicators: [
    {
      id: 'documented-baseline',
      label: 'Documented baseline',
      description:
        'Existing paths, hardware generations, contracts, and peak models recorded before capital spend — gaps named against 2032 scenarios.',
    },
    {
      id: 'implemented-capacity',
      label: 'Not in place today',
      description:
        'No BIGPONS data facility, backbone, or Games network is operating. Hardware on a customer quote is pre-ordered and drop-shipped; it is not stock in a Brisbane facility.',
    },
    {
      id: 'tested-under-load',
      label: 'Not a Games test log',
      description:
        'This site does not publish BIGPONS load tests, failover times, or venue builds for 2032. Those would be someone else’s project unless a future quote says otherwise.',
    },
    {
      id: 'inference-ready-corpus',
      label: 'Inference-ready corpus',
      description:
        'Industry notes and this 2032 page are background. They are not a record of a facility BIGPONS has built.',
    },
  ] satisfies ObjectiveIndicator[],

  inferenceProgram: {
    title: 'Inference from captured history',
    lead:
      'Industry notes are background for readers. The 2032 page explains civic demand. It is not a delivery log for a BIGPONS facility.',
    temporalFrame: {
      capture:
        'Record what this site actually claims: the current quote-based offer, and the future facility direction, kept separate.',
      contemplation:
        'Use that history to stress-test future plans: if peak load, venue count, or supplier mix changes, inference chains are re-run against documented evidence rather than restarted from opinion.',
    },
    sources: [
      {
        id: 'resources-hub',
        label: 'Resources hub',
        href: resourcesInferencePath,
        role: 'Industry and topic guides; published resources scored for evidence; primary public inference surface (separate from voice framework).',
      },
      {
        id: 'brisbane-2032',
        label: 'Brisbane 2032 program',
        href: projectPurposePath,
        role: 'Civic-scale network imperative, implementation phases, and modelable business objective for Games-adjacent work.',
      },
      {
        id: 'contribute',
        label: 'Contribute',
        href: '/contribute',
        role: 'Community extensions reviewed into the corpus — field context strengthens inference without diluting standards.',
      },
      {
        id: 'account-workspace',
        label: 'Account workspace',
        href: '/account',
        role: 'Signed-in capture, moderation, and analytics over resources BIGPONS and contributors add — aligned to the portal voice framework.',
      },
    ] satisfies InferenceSource[],
  },

  necessityForSite:
    'The 2032 notes stay on the site so the long-term facility direction is written down. They must not be read as a facility, partnership, or Games role that exists today.',
} as const;
