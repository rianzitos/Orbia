// Completa, no index.html já pronto, o endereço da imagem que aparece na prévia do link.
//
// Por que existe: WhatsApp, LinkedIn e outros só aceitam o endereço inteiro, com https e
// domínio, e o domínio só é conhecido na hora de publicar. A Vercel informa o dela; em
// outra hospedagem, defina SITE_URL (https://seu-site.com). Sem nenhum dos dois, o
// caminho fica como está.

import { readFileSync, writeFileSync } from 'node:fs';

const INDEX = 'dist/orbia/browser/index.html';
const PATH = '/brand/orbia-share.png';

const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.SITE_URL || (domain && `https://${domain}`);

if (site) {
  const html = readFileSync(INDEX, 'utf8');
  const found = `content="${PATH}"`;
  if (!html.includes(found)) {
    console.error(`\n[prévia] ${INDEX} não tem ${found}. A tag og:image mudou?\n`);
    process.exit(1);
  }
  writeFileSync(INDEX, html.replace(found, `content="${new URL(PATH, site).href}"`));
}
