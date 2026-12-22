// What files.example.net, a made-up download site of the practice network, has: small text files to fetch with curl and wget and to
// check with sha256sum. The list of checksums is worked out when somebody first asks for it.
import { OUTSIDE } from '../state.ts';
import { bin } from './text-lib.ts';

const log = Array.from({ length: 60 }, (_, i) => {
  const ip = ['192.0.2.31', '192.0.2.44', '198.51.100.23', '203.0.113.9', '203.0.113.77'][(i * 7 + (i >> 2)) % 5], [path, size] = [['/', 1024], ['/about.html', 512], ['/img/logo.png', 20480], ['/login', 330], ['/old.html', 153], ['/news/', 2048]][(i * 5 + (i >> 3)) % 6] as [string, number];
  const status = path === '/old.html' ? 404 : path === '/login' && i % 4 === 0 ? 401 : i === 41 ? 500 : 200;
  return `${ip} - - [18/Jan/2027:08:${String(Math.floor(i * 0.9)).padStart(2, '0')}:${String(i * 37 % 60).padStart(2, '0')} +0900] "${path === '/login' ? 'POST' : 'GET'} ${path} HTTP/1.1" ${status} ${size}\n`;
}).join('');
const FILES: Record<string, string> = {
  'hello.txt': 'こんにちは。ダウンロードの練習用のファイルです。\nこのファイルが見えていれば、ダウンロードは成功です。\n',
  'words.txt': 'apple\nbanana\ncherry\napple\ngrape\nbanana\napple\nlemon\npeach\ncherry\nmelon\napple\nkiwi\nlemon\nbanana\n',
  'sales.csv': 'date,item,price,count\n2027-01-04,notebook,180,12\n2027-01-04,pen,120,30\n2027-01-05,eraser,80,9\n2027-01-05,notebook,180,7\n2027-01-06,ruler,150,4\n2027-01-06,pen,120,18\n2027-01-07,notebook,180,15\n2027-01-07,stapler,640,2\n2027-01-08,pen,120,25\n2027-01-08,eraser,80,14\n',
  'access.log': log,
  'backup.sh': '#!/bin/bash\n# ~/docs の中身を、日付の付いた書庫にまとめる（練習用）\nset -eu\n\nsrc="$HOME/docs"\ndest="$HOME/backup"\n\nmkdir -p "$dest"\ntar czf "$dest/docs-$(date +%Y%m%d).tar.gz" -C "$HOME" "$(basename "$src")"\necho "saved: $dest"\n',
};
const names = Object.keys(FILES).sort();
const list = (title: string, dir: string) => `<!DOCTYPE html>\n<html>\n<head><title>${title}</title></head>\n<body>\n<h1>${title}</h1>\n<ul>\n${[...names, 'SHA256SUMS'].map(name => `<li><a href="${dir}${name}">${name}</a></li>\n`).join('')}</ul>\n</body>\n</html>\n`;
// The mirror's copy of words.txt has a line missing, so that its checksum does not match the list's.
export const PAGES: Record<string, string> = {
  '/': list('練習用のファイル置き場', '/'), ...Object.fromEntries(names.map(name => [`/${name}`, FILES[name]])),
  '/mirror/': list('ミラー（写し）', '/mirror/'), ...Object.fromEntries(names.map(name => [`/mirror/${name}`, name === 'words.txt' ? FILES[name].replace('melon\n', '') : FILES[name]])),
};
const site = OUTSIDE.find(host => host.names.includes('files.example.net'));
if (site) site.pages = PAGES;
export async function sums(): Promise<string> {
  const { sha256 } = await import('./text-digest.ts');
  return PAGES['/SHA256SUMS'] = PAGES['/mirror/SHA256SUMS'] = names.map(name => `${sha256(bin(FILES[name]))}  ${name}\n`).join('');
}
