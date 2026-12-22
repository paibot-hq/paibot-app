// Disks and file systems. The state they share is in disk-lib.ts.
import './disk-part.ts';
import './disk-mkfs.ts';
import './disk-mount.ts';
import './disk-lvm.ts';
import './disk-io.ts';
import { DISKS_LOG } from './systemd.ts';
import { disks } from './disk-lib.ts';

// The kernel's lines about the disks when the computer starts.
DISKS_LOG.push(m => disks(m).list.filter(disk => !disk.rom && !disk.usb).flatMap((disk, i) => [
  `sd ${i}:0:0:0: [${disk.name}] ${disk.bytes / 512} 512-byte logical blocks: (${(disk.bytes / 1e9).toFixed(1)} GB/${(disk.bytes / 1024 ** 3).toFixed(1)} GiB)`,
  ...disk.table ? [` ${disk.name}: ${disk.table.parts.map(part => `${disk.name}${part.n}`).join(' ')}`] : [],
]));
