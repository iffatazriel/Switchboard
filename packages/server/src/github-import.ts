import { getAllSettings } from './db.js';

export interface ParsedGithubUrl {
  owner: string;
  repo: string;
  branch?: string;
  subpath?: string;
  isBlob: boolean;
  canonicalRepoUrl: string;
}

export function parseGithubUrl(input: string): ParsedGithubUrl | null {
  const trimmed = input.trim().replace(/\/+$/, '');
  // Shorthand owner/repo
  const shortMatch = trimmed.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/);
  if (shortMatch) {
    const [, owner, rawRepo] = shortMatch;
    const repo = rawRepo.replace(/\.git$/, '');
    return {
      owner,
      repo,
      isBlob: false,
      canonicalRepoUrl: `https://github.com/${owner}/${repo}`,
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (!['github.com', 'www.github.com'].includes(url.hostname)) {
    return null;
  }

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/, '');
  let branch: string | undefined;
  let subpath: string | undefined;
  let isBlob = false;

  if (parts.length >= 4 && (parts[2] === 'blob' || parts[2] === 'tree')) {
    isBlob = parts[2] === 'blob';
    branch = parts[3];
    subpath = parts.slice(4).join('/');
  }

  return {
    owner,
    repo,
    branch,
    subpath,
    isBlob,
    canonicalRepoUrl: `https://github.com/${owner}/${repo}`,
  };
}

function getGhHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || getAllSettings().githubToken || '';
  return {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'agent-hub-local',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: getGhHeaders(), signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'agent-hub-local' }, signal: AbortSignal.timeout(12000) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function resolveDefaultBranch(owner: string, repo: string): Promise<string> {
  const info = await fetchJson<{ default_branch?: string }>(`https://api.github.com/repos/${owner}/${repo}`);
  if (info?.default_branch) return info.default_branch;
  // Rate-limit safe fallback: probe main vs master via raw.githubusercontent.com
  const mainOk = await fetchText(`https://raw.githubusercontent.com/${owner}/${repo}/main/README.md`);
  if (mainOk !== null) return 'main';
  const masterOk = await fetchText(`https://raw.githubusercontent.com/${owner}/${repo}/master/README.md`);
  if (masterOk !== null) return 'master';
  return 'main';
}

function parseFrontmatter(md: string): { name?: string; description?: string; body: string } {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { body: md };
  const fm = match[1];
  const body = match[2].trim();
  const nameMatch = fm.match(/^name:\s*["']?(.+?)["']?\s*$/m);
  const descMatch = fm.match(/^description:\s*["']?(.+?)["']?\s*$/m);
  return {
    name: nameMatch?.[1]?.trim(),
    description: descMatch?.[1]?.trim(),
    body: body || md,
  };
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'skill';
}

export interface ImportedSkillCandidate {
  slug: string;
  name: string;
  description: string;
  content: string;
  sourceRepo: string;
  sourcePath: string;
}

export async function importSkillsFromGithub(rawUrl: string): Promise<ImportedSkillCandidate[]> {
  const parsed = parseGithubUrl(rawUrl);
  if (!parsed) {
    throw new Error('URL GitHub tidak valid. Gunakan format https://github.com/owner/repo atau owner/repo.');
  }

  const branch = parsed.branch || (await resolveDefaultBranch(parsed.owner, parsed.repo));
  const rawBase = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}`;

  // Direct markdown file link
  if (parsed.isBlob && parsed.subpath) {
    const md = await fetchText(`${rawBase}/${parsed.subpath}`);
    if (!md) throw new Error(`Gagal mengambil file ${parsed.subpath} dari GitHub.`);
    const fm = parseFrontmatter(md);
    const parentDir = parsed.subpath.split('/').slice(-2, -1)[0] || parsed.repo;
    const baseName = parsed.subpath.split('/').pop()?.replace(/\.md$/i, '') || parentDir;
    const derivedName = fm.name || (baseName.toLowerCase() === 'skill' ? parentDir : baseName);
    return [
      {
        slug: slugify(derivedName),
        name: derivedName,
        description: fm.description || `Diimpor dari ${parsed.owner}/${parsed.repo}`,
        content: md,
        sourceRepo: parsed.canonicalRepoUrl,
        sourcePath: parsed.subpath,
      },
    ];
  }

  // Scan repo tree via GitHub API, with rate-limit-safe raw fallback
  const tree = await fetchJson<{ tree?: { path: string; type: string }[] }>(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${branch}?recursive=1`
  );

  const prefix = parsed.subpath ? `${parsed.subpath.replace(/\/+$/, '')}/` : '';
  let targets: string[] = [];

  if (tree?.tree) {
    const mdFiles = tree.tree
      .filter((f) => f.type === 'blob' && f.path.toLowerCase().endsWith('.md') && (!prefix || f.path.startsWith(prefix)))
      .map((f) => f.path);

    // Priority 1: SKILL.md files
    targets = mdFiles.filter((p) => /(^|\/)skill\.md$/i.test(p));
    // Priority 2: markdown files inside skills/ directory
    if (targets.length === 0) {
      targets = mdFiles.filter((p) => /(^|\/)skills\//i.test(p) && !/readme\.md$/i.test(p));
    }
    // Priority 3: root markdown files (e.g. antislop.md or README.md)
    if (targets.length === 0) {
      targets = mdFiles.filter((p) => !p.includes('/')).slice(0, 3);
    }
  } else {
    // Fallback when GitHub API is rate-limited: probe raw.githubusercontent.com directly
    const probePaths = [
      `${prefix}SKILL.md`,
      `${prefix}skill.md`,
      `${prefix}README.md`,
    ];
    for (const p of probePaths) {
      const text = await fetchText(`${rawBase}/${p}`);
      if (text) {
        targets = [p];
        break;
      }
    }
  }

  if (targets.length === 0) {
    throw new Error(`Tidak ditemukan file SKILL.md atau markdown skill di ${parsed.owner}/${parsed.repo}.`);
  }

  const selected = targets.slice(0, 12);
  const results = await Promise.all(
    selected.map(async (filePath): Promise<ImportedSkillCandidate | null> => {
      const md = await fetchText(`${rawBase}/${filePath}`);
      if (!md) return null;
      const fm = parseFrontmatter(md);
      const parts = filePath.split('/');
      const fileName = parts[parts.length - 1].replace(/\.md$/i, '');
      const parentDir = parts.length >= 2 ? parts[parts.length - 2] : parsed.repo;
      const headingMatch = fm.body.match(/^#\s+(.+)$/m);
      const name =
        fm.name ||
        (fileName.toLowerCase() === 'skill' ? parentDir : headingMatch?.[1]?.trim() || fileName);
      const slug = slugify(fileName.toLowerCase() === 'skill' ? parentDir : name);
      return {
        slug,
        name,
        description: fm.description || `Diimpor dari ${parsed.owner}/${parsed.repo}/${filePath}`,
        content: md,
        sourceRepo: parsed.canonicalRepoUrl,
        sourcePath: filePath,
      };
    })
  );

  return results.filter((x): x is ImportedSkillCandidate => x !== null);
}

export interface ImportedMcpCandidate {
  name: string;
  transport: 'stdio' | 'sse';
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  sourceRepo: string;
  note: string;
}

function extractMcpServersJson(readme: string): Record<string, { command?: string; args?: string[]; url?: string; env?: Record<string, string> }> | null {
  const codeBlocks = Array.from(readme.matchAll(/```(?:json|jsonc)?\r?\n([\s\S]*?)```/gi));
  for (const m of codeBlocks) {
    const raw = m[1].trim();
    if (!raw.includes('mcpServers') && !raw.includes('"command"')) continue;
    try {
      const cleaned = raw.replace(/\/\/[^\n]*/g, '').replace(/,\s*([}\]])/g, '$1');
      const parsed = JSON.parse(cleaned) as Record<string, unknown>;
      if (parsed.mcpServers && typeof parsed.mcpServers === 'object') {
        return parsed.mcpServers as Record<string, { command?: string; args?: string[]; url?: string; env?: Record<string, string> }>;
      }
    } catch {
      // keep trying other blocks
    }
  }
  return null;
}

export async function importMcpFromGithub(rawUrl: string): Promise<ImportedMcpCandidate[]> {
  const parsed = parseGithubUrl(rawUrl);
  if (!parsed) {
    throw new Error('URL GitHub tidak valid. Gunakan format https://github.com/owner/repo atau owner/repo.');
  }

  const branch = parsed.branch || (await resolveDefaultBranch(parsed.owner, parsed.repo));
  const prefix = parsed.subpath ? `${parsed.subpath.replace(/\/+$/, '')}/` : '';
  const rawBase = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${branch}/${prefix}`;

  const [pkgText, pyText, mcpJsonText, readmeText] = await Promise.all([
    fetchText(`${rawBase}package.json`),
    fetchText(`${rawBase}pyproject.toml`),
    fetchText(`${rawBase}mcp.json`),
    fetchText(`${rawBase}README.md`),
  ]);

  // 1. Direct mcp.json or README mcpServers block
  const jsonSource = mcpJsonText || (readmeText ? readmeText : '');
  const extracted = jsonSource ? extractMcpServersJson(mcpJsonText ? `\`\`\`json\n${mcpJsonText}\n\`\`\`` : jsonSource) : null;
  if (extracted && Object.keys(extracted).length > 0) {
    return Object.entries(extracted).map(([srvName, cfg]) => {
      const isSse = Boolean(cfg.url && !cfg.command);
      return {
        name: srvName,
        transport: isSse ? 'sse' : 'stdio',
        command: cfg.command || (isSse ? '' : 'npx'),
        args: Array.isArray(cfg.args) ? cfg.args.map(String) : [],
        url: cfg.url || '',
        env: cfg.env && typeof cfg.env === 'object' ? cfg.env : {},
        sourceRepo: parsed.canonicalRepoUrl,
        note: `Diekstrak otomatis dari konfigurasi mcpServers (${parsed.owner}/${parsed.repo})`,
      };
    });
  }

  // 2. Node package.json -> npx -y <pkg.name>
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText) as { name?: string; description?: string };
      if (pkg.name) {
        return [
          {
            name: pkg.name.replace(/^@[^/]+\//, ''),
            transport: 'stdio',
            command: 'npx',
            args: ['-y', pkg.name],
            url: '',
            env: {},
            sourceRepo: parsed.canonicalRepoUrl,
            note: pkg.description || `Paket npm ${pkg.name} dari ${parsed.owner}/${parsed.repo}`,
          },
        ];
      }
    } catch {
      // ignore
    }
  }

  // 3. Python pyproject.toml -> uvx <name>
  if (pyText) {
    const nameMatch = pyText.match(/^\s*name\s*=\s*["']([^"']+)["']/m);
    if (nameMatch?.[1]) {
      return [
        {
          name: nameMatch[1],
          transport: 'stdio',
          command: 'uvx',
          args: [nameMatch[1]],
          url: '',
          env: {},
          sourceRepo: parsed.canonicalRepoUrl,
          note: `Paket Python uvx dari ${parsed.owner}/${parsed.repo}`,
        },
      ];
    }
  }

  // 4. Clean fallback
  return [
    {
      name: parsed.repo,
      transport: 'stdio',
      command: 'npx',
      args: ['-y', `github:${parsed.owner}/${parsed.repo}`],
      url: '',
      env: {},
      sourceRepo: parsed.canonicalRepoUrl,
      note: `Fallback GitHub stdio untuk ${parsed.owner}/${parsed.repo} (sesuaikan command/args jika perlu)`,
    },
  ];
}
