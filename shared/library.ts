import type { Claim, Guide } from './schema';
const doc = (text: string, ...sourceIds: string[]): Claim => ({
  text,
  evidence: 'documented',
  sourceIds,
});
const estimate = (text: string): Claim => ({ text, evidence: 'estimate', sourceIds: [] });
const unknown = (text: string): Claim => ({ text, evidence: 'unverified', sourceIds: [] });
const source = (id: string, title: string, url: string, note: string) => ({ id, title, url, note });
const managedSource = source(
  'managed',
  'Composio · managed vs custom auth',
  'https://docs.composio.dev/docs/authentication/custom-app-vs-managed-app',
  'App ownership, scope coverage, and shared provider quotas.',
);
const catalogSource = source(
  'catalog',
  'Composio · managed OAuth directory',
  'https://docs.composio.dev/toolkits/managed-auth',
  'Confirm the toolkit and OAuth method before selecting managed auth.',
);
const base = {
  origin: 'library' as const,
  researchedAt: '2026-12-23',
  oauthSupport: 'confirmed' as const,
  validation:
    'Official documentation reviewed. No authenticated registration, token exchange, or provider approval has been completed.',
  scenario: 'Public SaaS · your own provider OAuth app',
  agentCan: [
    'Research requirements and identify the relevant official setup pages.',
    'Prepare a least-privilege scope checklist and a draft review submission.',
    'Explain blockers and export this guide for your team.',
  ],
  humanMust: [
    'Sign in to the provider and confirm account ownership.',
    'Register the app and store credentials in your secret manager.',
    'Test a real user connection and submit any required review.',
  ],
};

export const library: Guide[] = [
  {
    ...base,
    id: 'github',
    name: 'GitHub',
    website: 'https://github.com',
    category: 'Developer tools',
    difficulty: 'Low',
    summary: 'A short registration path, with a separate approval gate for organization data.',
    effort: estimate(
      '30–60 minutes for registration and a first test, assuming your callback handler already works.',
    ),
    approval: unknown(
      'No general pre-launch review found in the registration guide. Organization-owner approval may add an unbounded wait.',
    ),
    managed: doc(
      'Managed OAuth is listed for GitHub. Consider your own app for provider consent branding, scopes, or dedicated quota.',
      'managed',
      'catalog',
    ),
    prerequisites: [
      doc(
        'A GitHub account, or administrative access to the organization that will own the app.',
        'register',
      ),
      doc('A public-facing app name, homepage, and authorization callback URL.', 'register'),
    ],
    steps: [
      {
        title: 'Choose OAuth App or GitHub App',
        detail:
          'For repository automation, evaluate a GitHub App first: it offers finer permissions and can act without a user. This checklist covers an OAuth App.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['register'],
        actionUrl:
          'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app',
      },
      {
        title: 'Register the provider app',
        detail:
          'In Settings → Developer settings → OAuth apps, create an app. Enter its name, homepage, and callback URL; register it under the intended owner.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['register'],
        actionUrl: 'https://github.com/settings/applications/new',
      },
      {
        title: 'Prepare and test a user connection',
        detail:
          'Use an established OAuth library or Composio custom auth. Keep credentials server-side. Test consent, denied consent, and a minimal API request with your own account.',
        owner: 'You',
        evidence: 'estimate',
        sourceIds: [],
        actionUrl: '',
      },
      {
        title: 'Resolve organization access separately',
        detail:
          'When an organization restricts OAuth apps, ask its owner to approve access. A successful personal connection does not establish organization access.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['org'],
        actionUrl:
          'https://docs.github.com/en/enterprise-cloud%40latest/organizations/managing-oauth-access-to-your-organizations-data/approving-oauth-apps-for-your-organization',
      },
    ],
    blockers: [
      {
        title: 'Personal account works; organization does not',
        resolution:
          'Ask an organization owner to review the OAuth app under the organization’s OAuth application policy.',
        sourceIds: ['org'],
      },
      {
        title: 'Permissions are broader than your use case',
        resolution: 'Revisit the GitHub App alternative before committing to an OAuth App.',
        sourceIds: ['register'],
      },
    ],
    unknowns: [
      'Organization-specific policies and approval time.',
      'No real callback or token lifecycle was tested. Recheck provider token requirements before launch.',
    ],
    researchLog: [
      'Reviewed the provider registration guide and organization approval documentation.',
      'Separated provider registration from customer organization approval.',
      'Authenticated creation requires the developer’s GitHub session; no app was created.',
    ],
    sources: [
      source(
        'register',
        'GitHub · creating an OAuth app',
        'https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app',
        'Registration fields and the GitHub App alternative.',
      ),
      source(
        'org',
        'GitHub · organization approval',
        'https://docs.github.com/en/enterprise-cloud%40latest/organizations/managing-oauth-access-to-your-organizations-data/approving-oauth-apps-for-your-organization',
        'Organization restrictions are a separate access decision.',
      ),
      managedSource,
      catalogSource,
    ],
  },
  {
    ...base,
    id: 'slack',
    name: 'Slack',
    website: 'https://slack.com',
    category: 'Communication',
    difficulty: 'Moderate',
    summary:
      'Get a workspace pilot running, then plan for commercial distribution and Marketplace review.',
    effort: estimate(
      '1–3 hours for registration and a pilot, with a working backend. Marketplace preparation is additional.',
    ),
    approval: unknown(
      'Marketplace review timing is not established here. Do not promise a launch date before provider feedback.',
    ),
    managed: doc(
      'Slack has managed options. Check the current toolkit’s app variant and scope coverage before choosing one.',
      'managed',
      'catalog',
    ),
    prerequisites: [
      doc(
        'A development workspace and permission to install apps; workspace admins can require approval.',
        'distribution',
      ),
      doc('A redirect URI and a backend that handles the OAuth code exchange.', 'oauth'),
    ],
    steps: [
      {
        title: 'Create the development app',
        detail:
          'Create an app associated with your test workspace. Define the smallest set of bot or user permissions your feature needs.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['distribution', 'oauth'],
        actionUrl: 'https://api.slack.com/apps',
      },
      {
        title: 'Configure OAuth and test installation',
        detail:
          'Set the redirect URI and distinguish bot scopes from user scopes. Complete the v2 authorization flow and store the returned credentials securely.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['oauth'],
        actionUrl: 'https://docs.slack.dev/authentication/installing-with-oauth/',
      },
      {
        title: 'Prepare an early-customer pilot',
        detail:
          'Enable distribution after implementing OAuth for other workspaces. Unlisted distribution supports pilots; it is not a blanket exemption from commercial review.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['distribution'],
        actionUrl: 'https://docs.slack.dev/app-management/distribution/',
      },
      {
        title: 'Prepare the commercial review handoff',
        detail:
          'Draft scope justifications, installation instructions, and a reviewer walkthrough. Read the current Marketplace requirements; the developer must validate and submit them.',
        owner: 'Agent',
        evidence: 'estimate',
        sourceIds: [],
        actionUrl: '',
      },
      {
        title: 'Obtain the applicable distribution approval',
        detail:
          'Apps intended for commercial distribution should be submitted and approved for Marketplace listing. Customer workspace approval remains a separate gate.',
        owner: 'Provider',
        evidence: 'documented',
        sourceIds: ['distribution', 'policy'],
        actionUrl: 'https://docs.slack.dev/developer-policy/',
      },
    ],
    blockers: [
      {
        title: 'Another workspace cannot install',
        resolution:
          'Check distribution settings and the OAuth flow, then ask whether that workspace requires admin approval.',
        sourceIds: ['distribution'],
      },
      {
        title: 'Pilot works, but commercial launch is unclear',
        resolution:
          'Use Slack’s current distribution policy and clarify your commercial use case with the provider before launch.',
        sourceIds: ['policy'],
      },
    ],
    unknowns: [
      'Current review queue, reviewer feedback, and any plan-specific restrictions.',
      'No authenticated app creation or workspace install was performed.',
    ],
    researchLog: [
      'Reviewed OAuth installation, distribution, and developer policy.',
      'Corrected the assumption that unlisted distribution automatically permits a commercial launch.',
      'No workspace account was used; install success is untested.',
    ],
    sources: [
      source(
        'distribution',
        'Slack · app lifecycle & distribution',
        'https://docs.slack.dev/app-management/distribution/',
        'Single-workspace apps, pilots, and commercial distribution.',
      ),
      source(
        'oauth',
        'Slack · installing with OAuth',
        'https://docs.slack.dev/authentication/installing-with-oauth/',
        'OAuth v2, scopes, and authorization-code exchange.',
      ),
      source(
        'policy',
        'Slack · developer policy',
        'https://docs.slack.dev/developer-policy/',
        'Commercial distribution requirements.',
      ),
      managedSource,
      catalogSource,
    ],
  },
  {
    ...base,
    id: 'gmail',
    name: 'Gmail',
    website: 'https://mail.google.com',
    category: 'Email',
    difficulty: 'High',
    summary:
      'Your requested scopes decide the path. Reading email can introduce a security-assessment gate.',
    scenario: 'Public SaaS · reads Gmail messages through your server',
    effort: estimate(
      '2–4 hours for a test configuration. Production review preparation and any assessment are additional projects.',
    ),
    approval: doc(
      'Restricted-scope verification can take several weeks. A server-side security assessment may also be required; this is not an SLA.',
      'restricted',
    ),
    managed: doc(
      'Gmail managed OAuth is listed. Confirm the requested scopes are covered; your own app requires its own applicable verification.',
      'managed',
      'catalog',
    ),
    prerequisites: [
      doc('A Google Cloud project and an OAuth client for your application type.', 'credentials'),
      doc(
        'Owned domains and accurate public app information for production verification.',
        'policy',
      ),
      doc(
        'An explicit scope list: gmail.send is sensitive; gmail.readonly is restricted.',
        'scopes',
      ),
    ],
    steps: [
      {
        title: 'Map the feature to the minimum scopes',
        detail:
          'Separate sending from reading. Reading messages requires a restricted scope; using an apparently read-only scope does not avoid review.',
        owner: 'Agent',
        evidence: 'documented',
        sourceIds: ['scopes'],
        actionUrl: 'https://developers.google.com/workspace/gmail/api/auth/scopes',
      },
      {
        title: 'Configure the project and web client',
        detail:
          'In Google Auth platform → Clients, create the appropriate client and register your callback. Configure the consent experience and test audience before testing.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['credentials', 'state'],
        actionUrl: 'https://console.cloud.google.com/',
      },
      {
        title: 'Test with the intended audience',
        detail:
          'Use your test users for an external app in Testing. Testing status and Workspace administrator controls can limit who connects and how long credentials remain valid.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['state'],
        actionUrl:
          'https://developers.google.com/identity/protocols/oauth2/production-readiness/overview',
      },
      {
        title: 'Prepare production verification',
        detail:
          'Document why each sensitive or restricted scope is necessary. Verify your domains and review the current submission requirements.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['policy'],
        actionUrl:
          'https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance',
      },
      {
        title: 'Resolve the restricted-data assessment gate',
        detail:
          'For restricted data handled through servers, review the assessment requirement and applicable exceptions. The provider and assessor decide the outcome.',
        owner: 'Provider',
        evidence: 'documented',
        sourceIds: ['restricted'],
        actionUrl:
          'https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification',
      },
    ],
    blockers: [
      {
        title: 'The connection works only for testers',
        resolution:
          'Check the app’s publishing state, audience, and test-user list. Production status alone does not complete scope verification.',
        sourceIds: ['state', 'policy'],
      },
      {
        title: 'Assessment cost or timing blocks launch',
        resolution:
          'Reassess whether restricted data is necessary. A narrower feature may change the scope category; do not assume an exemption applies.',
        sourceIds: ['scopes', 'restricted'],
      },
    ],
    unknowns: [
      'Assessment cost and eligibility for an exception depend on the actual architecture.',
      'No Cloud project, consent grant, or verification submission was created.',
    ],
    researchLog: [
      'Cross-checked Gmail scope classifications against Google’s scope table.',
      'Separated hands-on setup time from external review and assessment time.',
      'No authenticated Cloud Console configuration was attempted.',
    ],
    sources: [
      source(
        'scopes',
        'Google · Gmail scopes',
        'https://developers.google.com/workspace/gmail/api/auth/scopes',
        'Sensitive versus restricted classifications.',
      ),
      source(
        'restricted',
        'Google · restricted-scope verification',
        'https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification',
        'Review timing, assessment requirements, and exceptions.',
      ),
      source(
        'policy',
        'Google · production policy compliance',
        'https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance',
        'Production verification and domain ownership.',
      ),
      source(
        'credentials',
        'Google · create access credentials',
        'https://developers.google.com/workspace/guides/create-credentials',
        'Create the correct OAuth client.',
      ),
      source(
        'state',
        'Google · OAuth app states',
        'https://developers.google.com/identity/protocols/oauth2/production-readiness/overview',
        'Testing versus production and administrator controls.',
      ),
      managedSource,
      catalogSource,
    ],
  },
  {
    ...base,
    id: 'notion',
    name: 'Notion',
    website: 'https://www.notion.so',
    category: 'Productivity',
    difficulty: 'Low',
    summary:
      'Choose the right installation scope, then test the pages a user actually grants access to.',
    effort: estimate(
      '1–2 hours for registration and a first connection, assuming an existing callback implementation.',
    ),
    approval: doc(
      'Marketplace listing is optional and requires security review. You can use a public connection without listing it.',
      'public',
    ),
    managed: doc(
      'Notion is listed in the managed OAuth directory. Confirm method and scope coverage before using it.',
      'catalog',
    ),
    prerequisites: [
      doc(
        'Choose a development workspace and the installation audience before creating the connection.',
        'public',
      ),
      doc('For per-user OAuth, configure redirect URIs and required capabilities.', 'scoped'),
    ],
    steps: [
      {
        title: 'Choose who can install',
        detail:
          'Use Any workspace for a public integration. Selected-workspace OAuth is suited to internal tools; installation scope cannot be changed later.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['scoped'],
        actionUrl:
          'https://developers.notion.com/guides/connections-and-tokens/oauth-integrations/overview',
      },
      {
        title: 'Create and configure the connection',
        detail:
          'In the Developer portal, create an OAuth connection with redirect URIs and the intended audience. Choose capabilities and store client credentials securely.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['public'],
        actionUrl: 'https://app.notion.com/profile/integrations',
      },
      {
        title: 'Implement the authorization flow',
        detail:
          'Send the user to the authorization URL, handle the callback, and exchange the code on your server. Follow the current token and refresh guidance.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['auth'],
        actionUrl: 'https://developers.notion.com/guides/authorization/overview',
      },
      {
        title: 'Test page access and decide on listing',
        detail:
          'Ask a test user to select a page during authorization, then test it and an unselected page. Public integration availability and Marketplace listing are separate decisions.',
        owner: 'You',
        evidence: 'documented',
        sourceIds: ['public'],
        actionUrl:
          'https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview',
      },
    ],
    blockers: [
      {
        title: 'A connected user cannot access a page',
        resolution:
          'Check which pages the user selected during authorization, along with the integration’s capabilities.',
        sourceIds: ['public'],
      },
      {
        title: 'The wrong installation audience was chosen',
        resolution:
          'Create a new integration with the correct installation scope; the scope is fixed at creation.',
        sourceIds: ['scoped'],
      },
    ],
    unknowns: [
      'Marketplace review duration and any account-specific restrictions.',
      'No real workspace connection or page-access request was tested.',
    ],
    researchLog: [
      'Reviewed current public and selected-workspace OAuth documentation.',
      'Separated optional Marketplace listing from OAuth availability.',
      'Recorded the immutable installation-scope choice as an early decision.',
    ],
    sources: [
      source(
        'public',
        'Notion · public integrations',
        'https://developers.notion.com/guides/connections-and-tokens/public-integrations/overview',
        'Public creation, page picker, and optional listing.',
      ),
      source(
        'scoped',
        'Notion · selected-workspace OAuth',
        'https://developers.notion.com/guides/connections-and-tokens/oauth-integrations/overview',
        'Workspace selection and immutable installation scope.',
      ),
      source(
        'auth',
        'Notion · authorization',
        'https://developers.notion.com/guides/authorization/overview',
        'Authorization, token exchange, and refresh flow.',
      ),
      catalogSource,
    ],
  },
];
