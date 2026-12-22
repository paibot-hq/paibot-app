// /usr/share/common-licenses: the licences Debian's packages point to. The names are the real ones; the texts are only their titles.
import { ROOT } from '../vfs.ts';
import { prepare } from '../world.ts';

const TITLES: Record<string, string> = {
  'Apache-2.0': '\n                                 Apache License\n                           Version 2.0, January 2004\n                        http://www.apache.org/licenses/\n',
  Artistic: '\n\n\n\n                         The "Artistic License"\n',
  BSD: 'Copyright (c) The Regents of the University of California.\nAll rights reserved.\n',
  'CC0-1.0': 'Creative Commons Legal Code\n\nCC0 1.0 Universal\n',
  'GFDL-1.2': '                GNU Free Documentation License\n                  Version 1.2, November 2002\n',
  'GFDL-1.3': '\n                GNU Free Documentation License\n                 Version 1.3, 3 November 2008\n',
  'GPL-1': '\n                    GNU GENERAL PUBLIC LICENSE\n                     Version 1, February 1989\n',
  'GPL-2': '                    GNU GENERAL PUBLIC LICENSE\n                       Version 2, June 1991\n',
  'GPL-3': '                    GNU GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007\n',
  'LGPL-2': '                  GNU LIBRARY GENERAL PUBLIC LICENSE\n                       Version 2, June 1991\n',
  'LGPL-2.1': '                  GNU LESSER GENERAL PUBLIC LICENSE\n                       Version 2.1, February 1999\n',
  'LGPL-3': '                   GNU LESSER GENERAL PUBLIC LICENSE\n                       Version 3, 29 June 2007\n',
  'MPL-1.1': '                          MOZILLA PUBLIC LICENSE\n                                Version 1.1\n',
  'MPL-2.0': 'Mozilla Public License Version 2.0\n==================================\n',
};
prepare(m => {
  if (m.distro !== 'ubuntu') return;
  const dir = '/usr/share/common-licenses';
  for (const [name, title] of Object.entries(TITLES)) m.put(`${dir}/${name}`, `${title}\n（練習用の環境では、ここまでです。本物では、この下に全文が入っています）\n`);
  for (const [name, target] of [['GFDL', 'GFDL-1.3'], ['GPL', 'GPL-3'], ['LGPL', 'LGPL-3']]) m.fs.symlink(target, `${dir}/${name}`, ROOT);
  // The shape every Debian copyright file has; the packages' other ones stay a line or two.
  m.put('/usr/share/doc/coreutils/copyright', `Format: https://www.debian.org/doc/packaging-manuals/copyright-format/1.0/
Comment: This is the Debian GNU/Linux packaged version of the GNU core
 utilities.
 （練習用に短くしてあります）
Source: ftp://ftp.gnu.org/gnu/coreutils

Files: *
Copyright: (C) 1984-2023 Free Software Foundation, Inc.
License: GPL-3+

License: GPL-3+
 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 .
 On Debian systems, the complete text of the GNU General Public License
 can be found in \`/usr/share/common-licenses/GPL-3'.
`);
});
