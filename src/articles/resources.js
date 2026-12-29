// カテゴリ・学習ガイド・公式リンクの定義(日本語 / 英語)。記事の本文は src/content/articles/ にある。

export const categories = [
  { id: 'frontend', icon: '</>', short: 'Frontend', name: { ja: 'フロントエンド', en: 'Frontend' } },
  { id: 'backend', icon: '{ }', short: 'Backend', name: { ja: 'バックエンド', en: 'Backend' } },
  { id: 'infra', icon: '▤', short: 'Infrastructure', name: { ja: 'インフラ', en: 'Infrastructure' } },
  { id: 'practice', icon: '⌘', short: 'Dev Practices', name: { ja: '開発手法・ツール', en: 'Dev Practices & Tools' } },
  { id: 'cs', icon: '∑', short: 'CS & Math', name: { ja: 'CS・数学', en: 'CS & Math' } },
  { id: 'ai', icon: '✳', short: 'AI & Data Science', name: { ja: 'AI・データサイエンス', en: 'AI & Data Science' } }
];

export const guides = [
  {
    icon: '◎',
    title: { ja: 'Claudeをこれから使う', en: 'New to Claude' },
    description: {
      ja: 'どのアプリを開くか、モデルの違い、Claude Codeの始め方を順に。',
      en: 'Which app to open, how the models differ, and starting with Claude Code, in order.'
    },
    ids: ['claude-chat-duet-code', 'llm-models', 'claude-code-start']
  },
  {
    icon: '✳',
    title: { ja: 'Claude Codeを使いこなす', en: 'Get the most out of Claude Code' },
    description: {
      ja: '始め方、CLAUDE.md、権限、日常のワークフローを順に。',
      en: 'Getting started, CLAUDE.md, permissions and everyday workflows, in order.'
    },
    ids: ['claude-code-start', 'claude-code-claude-md', 'claude-code-permissions', 'claude-code-workflows']
  }
];

export const resources = [
  {
    name: 'Claude Code Docs', mark: 'CC', url: 'https://code.claude.com/docs/en/overview',
    label: { ja: 'Claude Codeを調べる', en: 'Look up Claude Code' },
    description: { ja: 'インストール、設定、権限、ワークフローの公式ドキュメント。', en: 'Official documentation on installation, settings, permissions and workflows.' }
  },
  {
    name: 'MDN Web Docs', mark: 'M', url: 'https://developer.mozilla.org/ja/docs/Learn_web_development/Extensions/Server-side/First_steps/Client-Server_overview',
    label: { ja: 'Webの基本を調べる', en: 'Look up web basics' },
    description: { ja: 'HTMLやHTTPを学ぶ入口に。クライアントとサーバーの関係から。', en: 'A starting point for HTML and HTTP, beginning with how clients and servers relate.' }
  },
  {
    name: 'Git Documentation', mark: 'git', url: 'https://git-scm.com/docs/git-diff',
    label: { ja: 'コマンドを確かめる', en: 'Check a command' },
    description: { ja: 'git diffの使い方とオプションを公式リファレンスで確認。', en: 'See how git diff works and what its options do in the official reference.' }
  },
  {
    name: 'Docker Docs', mark: '▤', url: 'https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/',
    label: { ja: 'コンテナを理解する', en: 'Understand containers' },
    description: { ja: 'コンテナの基本的な考え方を学べる公式ドキュメント。', en: 'Official documentation on the basic idea of a container.' }
  }
];
