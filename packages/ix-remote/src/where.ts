// The networks of this PC: which address a phone can reach, and who is near.
import { BlockList, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';

export interface Adapter { name: string; address: string; netmask: string; /** Of a VPN or a virtual machine: hardly ever the network of the phone. */ virtual: boolean }
// By the name: the system says nothing else that tells a VPN from Wi-Fi. A miss costs little: it is only listed among the others.
const VIRTUAL = /vpn|vethernet|hyper-v|virtualbox|vbox|vmware|vmnet|docker|\bwsl|\btap|\bu?tun|wireguard|\bwg\d|zerotier|tailscale|nordlynx|hamachi|radmin|npcap|loopback|bluetooth|^br-|^veth|^virbr|^bridge|^awdl|^llw/i;

/** Real ones first, then by name: always the same order, or the QR code moves away under the phone. 169.254.x.x is left out: Windows gives it to a network without a router, and no phone gets there. */
export function adapters(all: ReturnType<typeof networkInterfaces> = networkInterfaces()): Adapter[] {
  return Object.entries(all).flatMap(([name, list]) => (list ?? []).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ name, address: a.address, netmask: a.netmask, virtual: VIRTUAL.test(name) })))
    .sort((a, b) => Number(a.virtual) - Number(b.virtual) || (a.name < b.name ? -1 : a.name > b.name ? 1 : a.address < b.address ? -1 : 1));
}

const HOME = new BlockList(); for (const [net, bits] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16], ['100.64.0.0', 10]] as const) HOME.addSubnet(net, bits);
/** In a private range, or in a network that this PC is in: some houses use public addresses inside. */
export function near(address: string, mine: Adapter[]): boolean {
  const a = address.replace(/^::ffff:/, ''); if (!isIPv4(a)) return a === '::1'; if (HOME.check(a)) return true;
  const n = (s: string) => s.split('.').reduce((x, y) => x * 256 + Number(y), 0) >>> 0;
  return mine.some(m => m.netmask !== '0.0.0.0' && (n(a) & n(m.netmask)) === (n(m.address) & n(m.netmask)));
}
