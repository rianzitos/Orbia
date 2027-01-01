import { ITEM_LENGTH } from './tier-draft';

// Nomes que a câmera, o navegador ou o sistema inventam. Não dizem o que há na imagem.
const AUTOMATIC =
  /^(image|images|img|imagem|foto|photo|picture|unnamed|untitled|download|dsc|pxl|screenshot|screen shot|captura|captura de tela|whatsapp image)([\s\d.:]| at| às| wa| am| pm)*$/i;
// Códigos como "3f2ab1c94d". Um número curto passa: pode ser um jogo, como "1942".
const CODE = /^(?=.*\d)[\da-f]{8,}( [\da-f]+)*$/i;

/**
 * O nome do arquivo vira o nome do item: "hollow-knight_capa (1).png" vira
 * "Hollow knight capa". Devolve vazio quando o nome não quer dizer nada.
 */
export function nameFromFile(fileName: string): string {
  const words = fileName
    .normalize('NFC') // o macOS separa a letra do acento, e "ã" contaria como duas
    .replace(/\.[a-z\d]{2,5}$/i, '')
    .replace(/\s*\(\d+\)$/, '') // a cópia "(1)" que o navegador põe
    .replace(/[_\-+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (AUTOMATIC.test(words) || CODE.test(words)) {
    return '';
  }
  return (words.charAt(0).toUpperCase() + words.slice(1)).slice(0, ITEM_LENGTH).trim();
}

/** "Imagem 1", "Imagem 2"... pulando os que já existem. */
export function nextImageName(taken: ReadonlySet<string>): string {
  let number = 1;
  while (taken.has(`Imagem ${number}`)) {
    number++;
  }
  return `Imagem ${number}`;
}
