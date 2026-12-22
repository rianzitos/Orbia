// Lê o .env (ou as variáveis do servidor de deploy) e gera src/environments/environment.ts.
//
// Por que existe: o Angular roda no navegador, onde não há .env. Os valores precisam
// entrar no código na hora do build, e este script faz isso sem ninguém ter que
// editar arquivo de código com dados do próprio projeto.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const url = (process.env.SUPABASE_URL ?? '').trim();
const key = (process.env.SUPABASE_PUBLISHABLE_KEY ?? '').trim();

// Chaves de servidor ignoram todas as permissões do banco. Uma delas dentro do site
// daria acesso total a qualquer visitante, então o build para aqui.
if (key.startsWith('sb_secret_') || roleInside(key) === 'service_role') {
  console.error(
    '\n[env] SUPABASE_PUBLISHABLE_KEY contém uma chave SECRETA.\n' +
      '      Use a chave "publishable" (sb_publishable_...) ou "anon". A secreta nunca vai para o navegador.\n',
  );
  process.exit(1);
}

if (!url || !key) {
  console.warn(
    '\n[env] SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY não definida.\n' +
      '      O site vai abrir numa tela de configuração. Veja docs/INSTALACAO.md.\n',
  );
}

mkdirSync('src/environments', { recursive: true });
writeFileSync(
  'src/environments/environment.ts',
  `// Gerado por scripts/write-env.mjs. Não edite: mude o .env.
export const environment = {
  supabaseUrl: ${JSON.stringify(url)},
  supabaseKey: ${JSON.stringify(key)},
};
`,
);

/** Chaves antigas são JWTs: o papel fica escrito no meio do token. */
function roleInside(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).role;
  } catch {
    return undefined;
  }
}
