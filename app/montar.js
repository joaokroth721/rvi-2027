// Junta o app e a identidade visual em app/publico, a pasta que o Cloudflare publica.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CABECALHOS } from './cabecalhos.js';

const aqui = dirname(fileURLToPath(import.meta.url));
const identidade = join(aqui, '..', 'identidade-visual'), publico = join(aqui, 'publico');
rmSync(publico, { recursive: true, force: true });
mkdirSync(publico);
cpSync(join(aqui, 'web'), publico, { recursive: true });
for (const parte of ['tokens.css', 'components/bundle.css', 'fonts', 'assets']) {
  cpSync(join(identidade, parte), join(publico, 'identidade', parte), { recursive: true });
}
writeFileSync(join(publico, '_headers'), `/*\n${Object.entries(CABECALHOS).map(([k, v]) => `  ${k}: ${v}\n`).join('')}`);
