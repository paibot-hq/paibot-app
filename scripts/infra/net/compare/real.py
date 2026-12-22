"""Builds the networks of compare.mjs with real software, inside a privileged Linux container that has FRR and iproute2: routers are
network namespaces with an FRR of their own, switches are kernel bridges with spanning tree. Reads the cases as JSON on standard input and
prints what the real software made of them. Every namespace, process and file that it makes is removed again. IPv4 only: the kernel of
the machine this was written on has IPv6 switched off, so OSPFv3 could not be run (cases.mjs says what is done instead).

    docker exec -i frr python3 -I /tmp/real.py [how many at a time] < cases.json
"""
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

HELLO, DEAD = 1, 4


def sh(*args, text=None, ok=False):
    done = subprocess.run(args, input=text, capture_output=True, text=True)
    if done.returncode and not ok:
        raise RuntimeError(f"{' '.join(args)}: {done.stderr.strip()} {done.stdout.strip()}\n{text or ''}")
    return done.stdout


def ip(ns, lines, ok=False):
    return sh('ip', '-n', ns, '-batch', '-', text='\n'.join(lines) + '\n', ok=ok)


def make(ns, lines=()):
    sh('ip', 'netns', 'add', ns)
    settings = ['net.ipv4.ip_forward=1', 'net.ipv4.conf.all.rp_filter=0', 'net.ipv4.conf.default.rp_filter=0', 'net.ipv4.conf.all.send_redirects=0', 'net.ipv4.conf.default.send_redirects=0']
    sh('ip', 'netns', 'exec', ns, 'sysctl', '-q', '-w', *settings)
    ip(ns, ['link set lo up', *lines])


# ---- routers

def daemon_files(r):
    static, ospf = [], []
    for route in r['statics']:
        words = [route['net'], route['via'], *([route['iface']] if route.get('iface') else []), str(route['ad'])]
        static.append('ip route ' + ' '.join(words))
    for i in r['ifaces']:
        if i['ospf']:
            ospf += [f"interface {i['dev']}", ' ip ospf area 0', f" ip ospf cost {i['cost']}"]
            if i['dev'] != 'lo':
                ospf += [f" ip ospf hello-interval {HELLO}", f" ip ospf dead-interval {i.get('dead', DEAD)}", f" ip ospf priority {i['priority']}"]
                ospf += [' ip ospf network point-to-point' if i.get('point') else ' ip ospf network broadcast']
            if i.get('passive'):
                ospf.append(' ip ospf passive')
            ospf.append('exit')
    ospf += ['router ospf', *([f" ospf router-id {r['rid']}"] if r.get('rid') else []), ' timers throttle lsa all 0', ' timers lsa min-arrival 0', ' timers throttle spf 0 50 200',
             *([' default-information originate always'] if r['originate'] else []), 'exit']
    return {'zebra': [], 'staticd': static, 'ospfd': ospf}


def start(ns, files):
    for place in ('/etc/frr', '/var/run/frr', '/tmp/compare-frr'):
        os.makedirs(f'{place}/{ns}', exist_ok=True)
        shutil.chown(f'{place}/{ns}', 'frr', 'frr')
    for name, lines in files.items():
        conf = f'/tmp/compare-frr/{ns}/{name}.conf'
        with open(conf, 'w') as out:
            out.write('\n'.join(lines) + '\n')
        shutil.chown(conf, 'frr', 'frr')
        subprocess.run(['ip', 'netns', 'exec', ns, f'/usr/lib/frr/{name}', '-N', ns, '-d', '-f', conf, '-A', '127.0.0.1', '--log', f'file:/tmp/compare-frr/{ns}/log'],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def stop(ns):
    # Only what runs in this namespace.
    for pid in sh('ip', 'netns', 'pids', ns, ok=True).split():
        try:
            os.kill(int(pid), signal.SIGKILL)
        except ProcessLookupError:
            pass
    sh('ip', 'netns', 'del', ns, ok=True)
    for place in ('/etc/frr', '/var/run/frr', '/tmp/compare-frr'):
        shutil.rmtree(f'{place}/{ns}', ignore_errors=True)


def ask(ns, *commands):
    """The JSON answers of vtysh to several show commands (one after another on its output)."""
    out = sh('vtysh', '-N', ns, *[word for command in commands for word in ('-c', command)], ok=True)
    read, at, found = json.JSONDecoder(), 0, []
    while True:
        at = next((n for n in range(at, len(out)) if out[n] == '{'), -1)
        if at < 0:
            break
        value, at = read.raw_decode(out, at)
        found.append(value)
    if len(found) != len(commands):
        raise RuntimeError(f'{ns}: {len(found)} answers for {commands}: {out[:400]}')
    return found


def routes_of(table):
    out = []
    for prefix, entries in table.items():
        for entry in entries:
            if not entry.get('selected') or entry['protocol'] not in ('connected', 'static', 'ospf'):
                continue
            hops, inside = [], False
            for hop in entry.get('nexthops', []):
                # What a recursive next hop resolves to follows it, marked "resolver".
                if hop.get('resolver') or hop.get('duplicate'):
                    continue
                if entry['protocol'] == 'connected':
                    hops.append(hop['interfaceName'])
                else:
                    hops.append(hop.get('ip', hop.get('interfaceName')))
            # OSPF's way to the router's own loopback address (/32 beside the connected /24), which IOS shows as a local route.
            if entry['protocol'] == 'ospf' and hops == ['lo']:
                continue
            out.append([prefix, {'connected': 'C', 'static': 'S', 'ospf': 'O'}[entry['protocol']], entry.get('distance', 0), entry.get('metric', 0), sorted(hops)])
    return sorted(out)


def look(ns):
    commands = ['show ip route json', 'show ip ospf neighbor json', 'show ip ospf interface json']
    got = ask(ns, *commands)
    state = lambda text: text.split('/')[0].upper().replace('TWOWAY', '2WAY').replace('2-WAY', '2WAY')
    near = sorted([rid, one['ifaceName'].split(':')[0], state(one.get('nbrState') or one['state'])] for rid, many in got[1]['neighbors'].items() for one in many)
    elected = {}
    for name, one in got[2].get('interfaces', {}).items():
        if name != 'lo' and one.get('networkType') == 'BROADCAST' and not one.get('timerPassiveIface'):
            elected[name] = [one.get('drId', '0.0.0.0'), one.get('bdrId', '0.0.0.0'), one['state']]
    return {'routes': routes_of(got[0]), 'neighbors': near, 'elected': elected}


def settle(case, spaces):
    """Waits until nothing has changed for four looks, and gives the last one."""
    time.sleep(DEAD + 4)
    last, same, began = None, 0, time.time()
    while same < 4 and time.time() - began < 45:
        now = {r['name']: look(spaces[r['name']]) for r in case['routers']}
        same = same + 1 if now == last else 0
        last = now
        time.sleep(1.2)
    return last, same >= 4


def routing(case):
    tag = case['id']
    spaces = {r['name']: f"{tag}{r['name']}" for r in case['routers']} | {h['name']: f"{tag}{h['name']}" for h in case['hosts']}
    middle = f'{tag}sw'
    try:
        make(middle, [line for s in case['segments'] if s['shared'] for line in (f"link add {s['id']} type bridge stp_state 0 forward_delay 0 mcast_snooping 0", f"link set {s['id']} up")])
        for r in case['routers']:
            make(spaces[r['name']])
        for h in case['hosts']:
            make(spaces[h['name']])
        up = {}
        # Cables, their ends not yet up.
        for n, cable in enumerate(case['cables']):
            ends = []
            for end in cable['ends']:
                if end[0] in spaces:
                    ends.append((spaces[end[0]], end[1], end[2]))
                else:
                    ends.append((middle, f'c{n}', None))
            (a, x, mac_a), (b, y, mac_b) = ends
            sh('ip', 'link', 'add', x, *(['address', mac_a] if mac_a else []), 'netns', a, 'type', 'veth', 'peer', 'name', y, *(['address', mac_b] if mac_b else []), 'netns', b)
            for (space, name, _), end in zip(ends, cable['ends']):
                if space == middle:
                    ip(middle, [f'link set {name} master {end[0]}'])
                if not cable.get('cut'):
                    up.setdefault(space, []).append(f'link set {name} up')
        for r in case['routers']:
            ip(spaces[r['name']], [f"addr add {i['ip']} dev {i['dev']}" for i in r['ifaces']])
        for h in case['hosts']:
            ip(spaces[h['name']], [f"addr add {h['ip']} dev eth0"])
        for r in case['routers']:
            start(spaces[r['name']], daemon_files(r))
        names = [spaces[r['name']] for r in case['routers']]
        for ns in names:
            for _ in range(60):
                try:
                    look(ns)
                    break
                except (RuntimeError, KeyError):
                    time.sleep(.2)
        # Everything starts together: all cables are plugged in within a moment, well inside the wait timer. But a late router's.
        late = spaces.get(case.get('late'))
        for space in [middle, *[s for s in up if s != middle]]:
            if space in up and space != late:
                ip(space, up[space])
        for h in case['hosts']:
            ip(spaces[h['name']], [f"route add default via {h['gateway']}"], ok=True)
        last, settled = settle(case, spaces)
        if late and late in up:
            ip(late, up[late])
            last, again = settle(case, spaces)
            settled = settled and again
        pings = []
        def one(p):
            source, target = p
            args = ['ip', 'netns', 'exec', spaces[source], 'ping', '-n', '-c', '1', '-W', '1', target]
            # The first may be lost to address resolution on a busy machine.
            return [source, target, any(subprocess.run(args, capture_output=True).returncode == 0 for _ in range(3))]
        with ThreadPoolExecutor(6) as pool:
            pings = list(pool.map(one, case['pings']))
        return {'id': tag, 'settled': settled, 'routers': last, 'pings': pings}
    finally:
        for ns in [*spaces.values(), middle]:
            stop(ns)


# ---- switches

def tree(case):
    tag, spaces = case['id'], {s['name']: f"{case['id']}{s['name']}" for s in case['switches']}
    try:
        for s in case['switches']:
            make(spaces[s['name']], [f"link add br0 address {s['mac']} type bridge stp_state 1 forward_delay 200 hello_time 100 max_age 1000 priority {s['priority']}"])
        for n, link in enumerate(case['links']):
            (a, x), (b, y) = link['ends']
            sh('ip', 'link', 'add', x, 'netns', spaces[a], 'type', 'veth', 'peer', 'name', y, 'netns', spaces[b])
        for s in case['switches']:
            # Ports are numbered in the order they join.
            for p in s['ports']:
                ip(spaces[s['name']], [f"link set {p['dev']} master br0", f"link set {p['dev']} type bridge_slave cost {p['cost']} priority {p['priority'] // 4}"])
        for s in case['switches']:
            ip(spaces[s['name']], ['link set br0 up', *[f"link set {p['dev']} up" for p in s['ports']]])
        time.sleep(6)
        def look():
            out = {}
            for s in case['switches']:
                # From the kernel itself: iproute2 6.1 prints the bridge's own id as root_id.
                names = [p['dev'] for p in s['ports']]
                files = [f'/sys/class/net/br0/bridge/{name}' for name in ('root_id', 'bridge_id', 'root_path_cost', 'root_port')]
                files += [f'/sys/class/net/{name}/brport/{what}' for name in names for what in ('port_no', 'state', 'designated_bridge')]
                got = sh('ip', 'netns', 'exec', spaces[s['name']], 'cat', *files).split()
                (root_id, own, cost, root_port), ports = got[:4], {}
                for name, (number, state, bridge) in zip(names, zip(got[4::3], got[5::3], got[6::3])):
                    # A blocked port whose cable another port of the same bridge serves is a backup, any other an alternate port.
                    root = int(root_port) == int(number, 16) & 0x3ff and root_port != '0'
                    ports[name] = {'0': 'disabled', '1': 'listening', '2': 'learning', '3': 'Root' if root else 'Desg', '4': 'Back' if bridge == own else 'Altn'}[state]
                out[s['name']] = {'root': root_id, 'cost': int(cost), 'ports': dict(sorted(ports.items()))}
            return out
        last, same, began = None, 0, time.time()
        while same < 4 and time.time() - began < 40:
            now = look()
            settled = all(role[0].isupper() for s in now.values() for role in s['ports'].values())
            same = same + 1 if settled and now == last else 0
            last = now
            time.sleep(1.1)
        return {'id': tag, 'settled': same >= 4, 'switches': last}
    finally:
        for ns in spaces.values():
            stop(ns)


def run(case):
    began = time.time()
    try:
        return (routing if case['kind'] == 'routing' else tree)(case) | {'seconds': round(time.time() - began, 1)}
    except Exception as error:  # reported with the case, so that the others go on
        return {'id': case['id'], 'error': f'{type(error).__name__}: {error}'}


if __name__ == '__main__':
    cases = json.load(sys.stdin)
    with ThreadPoolExecutor(int(sys.argv[1]) if len(sys.argv) > 1 else 12) as pool:
        print(json.dumps(list(pool.map(run, cases))))
