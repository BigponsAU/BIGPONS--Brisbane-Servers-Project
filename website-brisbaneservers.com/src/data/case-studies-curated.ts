/**
 * Curated case studies — worker-safe (no filesystem). Synced to API resource corpus via case-study-corpus.ts.
 */

export type CaseStudyMetaField = {
  label: string;
  value: string;
};

export type CaseStudyResult = {
  title: string;
  description: string;
  icon: string;
};

export type CaseStudy = {
  slug: string;
  pageTitle: string;
  metaDescription: string;
  pageId: string;
  cardTitle: string;
  /** Shorter label for navigation menus */
  navLabel?: string;
  cardDescription: string;
  icon: string;
  /** Industry filter slug for projects grid */
  industryFilter?: string;
  relatedResourcesHref?: string;
  heroTitle: string;
  heroSubtitle: string;
  metaFields: CaseStudyMetaField[];
  challenge: string;
  approach: string;
  results: CaseStudyResult[];
  technologies: string;
  lessons: string;
  inquiryTitle: string;
  inquirySubtitle: string;
  inquiryIndustry: string;
};

export const curatedCaseStudies: CaseStudy[] = [
  {
    slug: 'retail-inventory-ecommerce',
    pageTitle: 'Retail: inventory and e-commerce integration — illustrative scenario',
    metaDescription:
      'Illustrative scenario, not a client engagement: how a quoted inventory and e-commerce setup might be phased. No measured results or prices.',
    pageId: 'case-study-retail',
    cardTitle: 'Retail: inventory and e-commerce integration',
    navLabel: 'Retail inventory and e-commerce',
    cardDescription:
      'Illustrative scenario of a retail business moving from manual tracking to inventory software with an online store. Not a client engagement.',
    icon: 'retail',
    industryFilter: 'retail',
    relatedResourcesHref: '/resources/retail',
    heroTitle: 'Retail: inventory and e-commerce integration',
    heroSubtitle:
      'Manual tracking replaced with a cloud inventory core, barcode workflows, and real-time sync to the online store — phased so trade never stopped.',
    metaFields: [
      { label: 'Industry', value: 'Retail & E-commerce' },
      { label: 'Location', value: 'Brisbane, QLD' },
      { label: 'Business size', value: 'Small business' },
      { label: 'Funding', value: 'Grant-assisted' },
    ],
    challenge: `A small retail business in Brisbane was struggling with manual inventory tracking. The owner spent hours each week updating spreadsheets, reconciling discrepancies, and manually syncing data between their physical store and online presence.

As the business grew, this manual process became unsustainable. Stock levels were frequently incorrect, leading to overselling online or missed sales opportunities in-store. The business needed an automated solution that could:
- Track inventory in real-time across physical and online channels
- Automatically update stock levels when sales occurred
- Provide accurate reporting for purchasing decisions
- Integrate with their existing e-commerce platform
- Be cost-effective for a small business budget`,
    approach: `We assessed the business's current operations, budget constraints, and growth trajectory. After identifying available digital transformation grants, we designed a phased implementation plan:

Phase 1: Core inventory system
- Implemented a cloud-based inventory management system
- Set up barcode scanning for efficient stock tracking
- Configured automated stock level alerts

Phase 2: E-commerce integration
- Integrated inventory system with existing e-commerce platform
- Automated stock synchronization between channels
- Real-time inventory updates for online customers

Phase 3: Reporting and analytics
- Custom reporting dashboard for purchasing decisions
- Sales trend analysis
- Inventory turnover metrics

The solution was designed to scale with the business while remaining cost-effective through grant assistance.`,
    results: [
      {
        title: 'Time savings',
        description:
          'The scenario illustrates less time on manual stock updates. No measured hours are published.',
        icon: 'time',
      },
      {
        title: 'Accuracy improvement',
        description:
          'The scenario illustrates fewer mismatches between the shop and the online store. No accuracy percentage is published.',
        icon: 'verified',
      },
      {
        title: 'Cost efficiency',
        description:
          'A grant might apply in a real engagement. Confirm eligibility with your adviser. This page does not state a funding percentage or a price.',
        icon: 'grants',
      },
      {
        title: 'Scalability',
        description:
          'The scenario is sized so stock volume can grow. No capacity multiple or infrastructure price is published.',
        icon: 'results',
      },
    ],
    technologies:
      'Cloud-based inventory management platform, RESTful API integration, barcode scanning hardware, automated reporting system, grant application assistance.',
    lessons: `This is an illustration, not a client result. A real quote would still be phased so trade can continue, and any grant would be confirmed with an adviser before it is treated as funding.`,
    inquiryTitle: 'Interested in similar outcomes?',
    inquirySubtitle:
      'We assess your context, map grant pathways where relevant, and propose a sequenced plan you can afford to operate.',
    inquiryIndustry: 'Retail & E-commerce',
  },
  {
    slug: 'gallery-semantic-search',
    pageTitle: 'Gallery: semantic search and categorisation — illustrative scenario',
    metaDescription:
      'Illustrative scenario, not a client engagement: how a gallery catalogue might be tagged and searched. No measured visitor results.',
    pageId: 'case-study-gallery',
    cardTitle: 'Gallery: semantic search and NLP categorisation',
    navLabel: 'Gallery semantic search',
    cardDescription:
      'Illustrative scenario of a gallery replacing folder names with tags and search. Not a client engagement.',
    icon: 'craft',
    industryFilter: 'retail',
    relatedResourcesHref: '/resources/retail/customer-systems',
    heroTitle: 'Gallery: semantic search and categorisation',
    heroSubtitle:
      'A creative retail space replaced folder-based artwork lists with semantic categories and natural-language search — so visitors and staff find works by how people actually describe art.',
    metaFields: [
      { label: 'Industry', value: 'Creative retail / gallery' },
      { label: 'Location', value: 'Australia' },
      { label: 'Business size', value: 'Small team' },
      { label: 'Highlight', value: 'Semantic search' },
    ],
    challenge: `A commercial gallery sold original works and limited editions online and in-room. Inventory lived in spreadsheets and image folders named by artist or acquisition date — not by how buyers search.

Staff spent time answering repeat enquiries ("Do you have anything in this style?") because the public site only supported basic filters. The gallery needed:
- Consistent metadata across artists, mediums, and periods
- Search that understood style, theme, mood, and technique — not exact titles
- Fast publishing when new works arrived
- A browse experience that felt curated, not like a file dump`,
    approach: `We mapped how curators and visitors already talked about the collection, then designed a lightweight catalogue model and semantic layer:

Phase 1: Catalogue discipline
- Standardised fields for artist, medium, dimensions, price band, and availability
- Bulk import from existing folders with human review on edge cases
- Image pipeline with consistent crops and alt text for accessibility

Phase 2: Semantic categories
- Tagging schema aligned to style, theme, technique, and collection series
- Assisted labelling from titles and descriptions, with curator approval
- Related-work suggestions on each artwork page

Phase 3: NLP search and discovery
- Natural-language search over approved metadata and descriptions
- Featured collections driven by tags instead of manual HTML updates
- Enquiry forms pre-filled with the artwork context the visitor was viewing

Rollout stayed incremental — the in-room experience unchanged while the online catalogue improved week by week.`,
    results: [
      {
        title: 'Faster discovery',
        description:
          'The scenario illustrates search that follows how people describe art. No measured search times are published.',
        icon: 'semantic-search',
      },
      {
        title: 'Staff capacity',
        description:
          'Repeat style-and-theme enquiries reduced; curators spend more time on sales conversations and hang planning.',
        icon: 'clients',
      },
      {
        title: 'Publishing speed',
        description:
          'New works go live in one workflow — metadata, images, and related links — instead of ad hoc page edits.',
        icon: 'speed',
      },
      {
        title: 'Visitor engagement',
        description:
          'The scenario illustrates browsing by style and theme. No measured session times are published.',
        icon: 'results',
      },
    ],
    technologies:
      'Structured catalogue database, semantic tagging layer, NLP-backed search index, image CDN, CMS integration, analytics on search queries and zero-result terms.',
    lessons: `Creative retail benefits when search vocabulary matches how people talk, not how files were stored. Curator sign-off on tags kept quality high; automation accelerated labelling but did not replace judgment. Measuring zero-result searches surfaced gaps in metadata early.`,
    inquiryTitle: 'Exploring search or catalogue work?',
    inquirySubtitle:
      'We scope semantic discovery to your collection size and team capacity — phased so publishing stays practical.',
    inquiryIndustry: 'Retail & E-commerce',
  },
  {
    slug: 'healthcare-patient-management',
    pageTitle: 'Healthcare: patient management system — illustrative scenario',
    metaDescription:
      'Illustrative scenario, not a client engagement. Designed with the Australian Privacy Principles in mind. Not a compliance guarantee, and no measured results.',
    pageId: 'case-study-healthcare',
    cardTitle: 'Healthcare: patient management system',
    navLabel: 'Healthcare patient management',
    cardDescription:
      'Illustrative scenario of a practice moving records and bookings into one system. Not a client engagement and not a compliance guarantee.',
    icon: 'healthcare',
    industryFilter: 'healthcare',
    relatedResourcesHref: '/resources/healthcare',
    heroTitle: 'Healthcare: patient management system',
    heroSubtitle:
      'Records, appointment reminders, and reporting — an illustration of a phased rollout, designed with the Australian Privacy Principles in mind. Not a compliance guarantee.',
    metaFields: [
      { label: 'Industry', value: 'Healthcare & Medical Practices' },
      { label: 'Location', value: 'Brisbane, QLD' },
      { label: 'Privacy', value: 'Designed with the APPs in mind' },
      { label: 'Delivery', value: 'Phased rollout' },
    ],
    challenge: `A Brisbane-based medical practice was using a combination of paper records and basic software that no longer met their needs. The practice faced several critical challenges:

- Patient records were scattered across multiple systems and paper files
- Appointment scheduling was manual and prone to double-booking
- No automated reminders, leading to high no-show rates
- Concerns about Australian Privacy Principles (APP) compliance
- Difficulty generating reports for practice management
- Limited integration between clinical and administrative systems

The practice needed a comprehensive solution that prioritized patient privacy, streamlined operations, and maintained compliance with Australian healthcare regulations.`,
    approach: `We conducted a thorough assessment of the practice's workflows, compliance requirements, and technical infrastructure. The solution was implemented in carefully planned phases to minimize disruption:

Phase 1: Secure patient records
- Migrated all patient records to secure, encrypted cloud storage
- Implemented role-based access controls
- Designed with the Australian Privacy Principles in mind, with access controls, audit trails and consent records

Phase 2: Automated appointment system
- Integrated appointment scheduling with patient records
- Automated SMS and email reminders
- Online booking portal for patients

Phase 3: Practice management tools
- Custom reporting dashboard for practice analytics
- Billing integration
- Clinical note templates

The illustration does not guarantee Privacy Act or APP compliance. A real health engagement would need its own privacy review.`,
    results: [
      {
        title: 'Reduced no-shows',
        description:
          'The scenario illustrates appointment reminders. No before-and-after rate is published.',
        icon: 'appointments',
      },
      {
        title: 'Compliance assurance',
        description:
          'Designed with the Australian Privacy Principles in mind, including access controls, audit trails and consent records. This is not a guarantee of compliance.',
        icon: 'privacy',
      },
      {
        title: 'Time efficiency',
        description:
          'The scenario illustrates less administrative rework. No percentage saving is published.',
        icon: 'time',
      },
      {
        title: 'Improved access',
        description:
          'Patients can book appointments online 24/7, improving accessibility and satisfaction.',
        icon: 'approved',
      },
    ],
    technologies:
      'Encrypted storage, access controls, reminder messages, and audit records. Privacy is designed with the APPs in mind; compliance is not guaranteed by this page.',
    lessons: `Healthcare technology implementations require careful attention to compliance and patient privacy. Phased implementation was crucial to ensure staff training and system validation at each stage. The key success factor was maintaining patient trust while modernising operations.`,
    inquiryTitle: 'Need healthcare technology direction?',
    inquirySubtitle:
      'A real health quote would be scoped with privacy in mind. This page is an illustration, not a compliance guarantee.',
    inquiryIndustry: 'Healthcare & Medical Practices',
  },
  {
    slug: 'professional-services-database',
    pageTitle: 'Professional services: spreadsheet to database — illustrative scenario',
    metaDescription:
      'Illustrative scenario, not a client engagement: how a firm might move off spreadsheets. No measured time savings or prices.',
    pageId: 'case-study-professional-services',
    cardTitle: 'Professional services: spreadsheet to database',
    navLabel: 'Spreadsheet to database',
    cardDescription:
      'Illustrative scenario of a firm moving client records out of spreadsheets. Not a client engagement.',
    icon: 'data-systems',
    industryFilter: 'professional-services',
    relatedResourcesHref: '/resources/professional-services',
    heroTitle: 'Professional services: spreadsheet to database',
    heroSubtitle:
      'A growing firm replaced fragmented spreadsheets with a single source of truth, semantic search across client work, and reporting that runs itself.',
    metaFields: [
      { label: 'Industry', value: 'Professional services' },
      { label: 'Location', value: 'Australia' },
      { label: 'Business size', value: 'SME' },
      { label: 'Highlight', value: 'Semantic search' },
    ],
    challenge: `A professional services company had grown from a small team to 20+ employees, but was still managing all client data, projects, and communications in spreadsheets. The limitations became increasingly apparent:

- Multiple team members editing the same spreadsheets caused version conflicts
- No way to search across historical client communications effectively
- Reporting required manual data compilation, taking hours each week
- No automated workflows for common tasks
- Difficulty tracking project timelines and deliverables
- Risk of data loss with no proper backup strategy

The company needed a proper database system that could handle their growing data volume while improving team collaboration and operational efficiency.`,
    approach: `We assessed the firm's data model, security requirements, and reporting needs before selecting a platform sized to SME operations:

Phase 1: Data foundation
- Migrated critical spreadsheets into a governed database schema
- Established roles, permissions, and backup policies
- Defined client, matter, and document relationships

Phase 2: Semantic search
- Indexed communications and deliverables for natural-language search
- Standardised metadata on client work products
- Reduced time spent hunting for prior advice and templates

Phase 3: Automation and reporting
- Scheduled reports for utilisation, pipeline, and delivery status
- Workflow triggers for onboarding and matter closure checklists
- Integration hooks for email and document storage

Training and change management ran alongside each phase so adoption matched technical rollout.`,
    results: [
      {
        title: 'Search efficiency',
        description:
          'The scenario illustrates search across approved client work. No measured search times are published.',
        icon: 'semantic-search',
      },
      {
        title: 'Reporting automation',
        description:
          'Weekly management reports run on schedule; partners review exceptions instead of rebuilding spreadsheets.',
        icon: 'results',
      },
      {
        title: 'Data integrity',
        description:
          'Version conflicts eliminated; single source of truth for client and matter records.',
        icon: 'data-systems',
      },
      {
        title: 'Scalable operations',
        description:
          'System supports growing headcount without proportional admin overhead.',
        icon: 'growth',
      },
    ],
    technologies:
      'Relational database platform, semantic search index, role-based access control, automated reporting, document integration APIs, backup and audit logging.',
    lessons: `Spreadsheet culture dies slowly — wins came from picking one workflow to migrate first, then proving time saved. Semantic search only worked once metadata rules were agreed. Partners had to model the behaviour they wanted from staff.`,
    inquiryTitle: 'Outgrowing spreadsheets?',
    inquirySubtitle:
      'We map a sequenced path from spreadsheets to governed data — sized to how your firm actually delivers work.',
    inquiryIndustry: 'Professional Services',
  },
];
