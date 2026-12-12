// SPDX-License-Identifier: AGPL-3.0-only
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const pagesBase = '/Ailoom';

export default defineConfig({
  site: 'https://li4nee.github.io',
  base: pagesBase,
  integrations: [
    starlight({
      title: 'AiLoom',
      description: 'Self-hosted AI customer support platform — documentation',
      customCss: ['./src/styles/custom.css'],
      components: { Hero: './src/components/DocsHero.astro' },
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/li4nee/ailoom' }],
      lastUpdated: true,
      sidebar: [
        {
          label: 'Guide',
          items: [
            { label: 'Introduction', link: '/' },
            { label: 'Getting Started', link: '/getting-started/' },
            {
              label: 'Self-Hosting',
              collapsed: true,
              items: [
                { label: 'Overview', link: '/self-hosting/' },
                { label: 'Domains and TLS', link: '/self-hosting/domains/' },
                { label: 'Ollama and local models', link: '/self-hosting/ollama/' },
                { label: 'Sizing and scaling', link: '/self-hosting/scaling/' },
              ],
            },
            { label: 'Widget', link: '/widget/' },
            {
              label: 'Integrations',
              collapsed: true,
              items: [
                { label: 'Overview', link: '/integrations/' },
                { label: 'HubSpot', link: '/integrations/hubspot/' },
                { label: 'Pipedrive', link: '/integrations/pipedrive/' },
                { label: 'Intercom', link: '/integrations/intercom/' },
                { label: 'Zoho CRM', link: '/integrations/zoho/' },
                { label: 'Zendesk', link: '/integrations/zendesk/' },
                { label: 'Microsoft Dynamics 365', link: '/integrations/dynamics-365/' },
                { label: 'Freshdesk', link: '/integrations/freshdesk/' },
              ],
            },
            { label: 'Agent productivity', link: '/agent-productivity/' },
            { label: 'Knowledge freshness', link: '/knowledge-freshness/' },
            { label: 'Analytics', link: '/analytics/' },
            { label: 'Reviewed improvement loop', link: '/improvement-loop/' },
            { label: 'Agent-assist evaluation', link: '/agent-assist-evaluation/' },
            { label: 'Evaluation suite', link: '/eval-suite/' },
            { label: 'Answer verification', link: '/answer-verification/' },
            { label: 'Controlled actions', link: '/controlled-actions/' },
            { label: 'Private egress agent', link: '/private-egress/' },
            { label: 'Customer uploads', link: '/customer-uploads/' },
            { label: 'Resumable procedures', link: '/procedures/' },
            { label: 'Data handling', link: '/data-handling/' },
            { label: 'Enterprise authentication', link: '/enterprise-auth/' },
            { label: 'FAQ', link: '/faq/' },
          ],
        },
        {
          label: 'Operations',
          items: [
            { label: 'Security', link: '/security/' },
            { label: 'Staff authentication', link: '/security/staff-authentication/' },
            { label: 'Backups', link: '/backups/' },
            { label: 'Upgrades', link: '/upgrades/' },
            { label: 'Troubleshooting', link: '/troubleshooting/' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Configuration', link: '/configuration/' },
            { label: 'Product status and roadmap', link: '/product-status/' },
            { label: 'Tools and MCP', link: '/tool-calling/' },
            {
              label: 'Providers',
              collapsed: true,
              items: [
                { label: 'Overview', link: '/providers/' },
                { label: 'OpenAI', link: '/providers/openai/' },
                { label: 'Anthropic', link: '/providers/anthropic/' },
                { label: 'Gemini', link: '/providers/gemini/' },
                { label: 'Groq', link: '/providers/groq/' },
                { label: 'Mistral', link: '/providers/mistral/' },
                { label: 'Ollama', link: '/providers/ollama/' },
                { label: 'OpenAI-compatible', link: '/providers/openai-compatible/' },
                { label: 'Built-in local', link: '/providers/local/' },
              ],
            },
            { label: 'Architecture', link: '/architecture/' },
            { label: 'Architecture decisions', link: '/architecture-decisions/' },
            { label: 'Licensing', link: '/licensing/' },
          ],
        },
        {
          label: 'Community',
          items: [{ label: 'Get involved', link: '/contributing/' }],
        },
      ],
    }),
  ],
});
