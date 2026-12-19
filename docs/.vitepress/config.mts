import type { DefaultTheme } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'
import llmstxt from 'vitepress-plugin-llms'

// Keep one topic list. The original, unprefixed URLs remain the PHP edition.
const topics = [
  {
    text: 'Getting Started',
    items: [
      { text: 'Introduction', link: '/introduction' },
      { text: 'How It Works', link: '/how-it-works' },
      { text: 'Installation', link: '/installation' },
      { text: 'Upgrading', link: '/upgrading' },
    ],
  },
  {
    text: 'Core Concepts',
    items: [
      { text: 'Tokens & Rotation', link: '/tokens-and-rotation' },
      { text: 'Transport Modes', link: '/transport-modes' },
      { text: 'Configuration', link: '/configuration' },
    ],
  },
  {
    text: 'Features',
    items: [
      { text: 'Authentication', link: '/authentication' },
      { text: 'Registration', link: '/registration' },
      { text: 'The User', link: '/user' },
      { text: 'Two-Factor (TOTP)', link: '/two-factor-authentication' },
      { text: 'Passkeys (WebAuthn)', link: '/passkeys' },
      { text: 'Email Verification', link: '/email-verification' },
      { text: 'Password Reset', link: '/password-reset' },
      { text: 'Change Password', link: '/change-password' },
      { text: 'Step-Up Confirmation', link: '/confirmation' },
      { text: 'Account Lockout', link: '/account-lockout' },
      { text: 'Abilities (Scopes)', link: '/abilities' },
      { text: 'Account Deletion & Export', link: '/account-deletion' },
      { text: 'Multiple Guards', link: '/multiple-guards' },
    ],
  },
  {
    text: 'Client Toolkit',
    items: [
      { text: 'useLukkFetch', link: '/use-lukk-fetch' },
      { text: 'useLukkForm', link: '/use-lukk-form' },
      { text: 'Using lukk-core', link: '/lukk-core' },
    ],
  },
  {
    text: 'Production',
    items: [
      { text: 'Deployment', link: '/deployment' },
      { text: 'Local Development', link: '/local-development' },
      { text: 'Security Model', link: '/security' },
      { text: 'Privacy and Retention', link: '/privacy' },
    ],
  },
  {
    text: 'Reference',
    items: [
      { text: 'Architecture', link: '/architecture' },
      { text: 'Events', link: '/events' },
      { text: 'Customization', link: '/customization' },
      { text: 'Roadmap', link: '/roadmap' },
      { text: 'Acknowledgements', link: '/acknowledgements' },
    ],
  },
]

function edition(prefix: '' | '/go') {
  const repository = prefix ? 'lukk-go' : 'lukk'
  return {
    sidebar: topics.map(group => ({
      text: group.text,
      items: group.items.map(item => ({ ...item, link: prefix + item.link })),
    })),
    nav: [
      { text: 'Guide', link: prefix + '/introduction' },
      { text: 'Features', link: prefix + '/authentication' },
      { text: 'Client', link: prefix + '/use-lukk-fetch' },
      { text: 'Reference', link: prefix + '/architecture' },
      {
        text: 'Packages',
        items: [
          { text: 'lukk · Packagist', link: 'https://packagist.org/packages/lukk/lukk' },
          { text: 'lukk-go · Go Packages', link: 'https://pkg.go.dev/github.com/stsepelin/lukk-go' },
          { text: 'lukk-core · npm', link: 'https://www.npmjs.com/package/lukk-core' },
          { text: 'lukk-nuxt · npm', link: 'https://www.npmjs.com/package/lukk-nuxt' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/stsepelin/' + repository }],
  } satisfies DefaultTheme.Config
}

const php = edition('')
const go = edition('/go')

export default withMermaid({
  title: 'lukk',
  description: 'First-party JWT authentication for Laravel PHP and Laravel Go with Nuxt and TypeScript.',
  base: '/lukk-docs/',
  lastUpdated: true,
  ignoreDeadLinks: false,
  head: [['meta', { name: 'theme-color', content: '#18745d' }]],
  // Both editions are English. VitePress scopes navigation and local search by
  // route prefix, and the theme supplies the backend selector in place of a language menu.
  locales: {
    root: { label: 'English', lang: 'en', titleTemplate: ':title | lukk · PHP', themeConfig: php },
    go: { label: 'English', lang: 'en', titleTemplate: ':title | lukk · Go', themeConfig: go },
  },
  vite: {
    plugins: [llmstxt({
      ignoreFiles: ['go/index.md'], // The home page contains only hero frontmatter.
      description: 'JWT authentication for Laravel PHP and Laravel Go',
      details: 'Use the PHP or Go sections for backend setup. Both include the shared Nuxt and TypeScript client.',
      sidebar: [php, go].flatMap((config, index) =>
        config.sidebar.map(group => ({
          ...group, text: (index ? 'Go' : 'PHP') + ' · ' + group.text,
        })),
      ),
    })],
  },
  themeConfig: {
    search: { provider: 'local' },
    editLink: {
      pattern: 'https://github.com/stsepelin/lukk-docs/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
  },
})
