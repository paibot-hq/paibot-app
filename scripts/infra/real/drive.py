# Runs command lines in an interactive bash on a terminal, as a person would, and prints each line's output as JSON.
# stdin: {"setup": "...", "user": "student", "cwd": "", "lines": [{"run": "...", "type": ["..."]}], "login": false}
import json, os, pty, re, select, subprocess, sys, time, termios, struct, fcntl, signal
job = json.load(sys.stdin)
if job.get('setup'):
    r = subprocess.run(['bash', '-c', 'umask 022\n' + job['setup']], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, cwd='/root', stdin=subprocess.DEVNULL, text=True)
    if r.stdout.strip(): print(json.dumps({'setup': r.stdout}), file=sys.stderr)
MARK = '@@%d@@' % os.getpid()
rc = '/tmp/.driverc'
open(rc, 'w').write("""[ -f /etc/bash.bashrc ] && . /etc/bash.bashrc
[ -f ~/.bashrc ] && . ~/.bashrc
unalias ls grep egrep fgrep ll la l 2>/dev/null
unset command_not_found_handle
alias ls='ls --color=auto' grep='grep --color=auto' ll='ls -alF' la='ls -A' l='ls -CF'
bind 'set enable-bracketed-paste off' 2>/dev/null
PROMPT_COMMAND='__s=$?; PS1="%s:$__s:"; unset __s'
PS2='@@more@@'
export LANG=C.UTF-8 TERM=xterm-256color
stty -echo cols 80 rows 24
""" % MARK)
os.chmod(rc, 0o644)
user = job.get('user', 'student')
pid, fd = pty.fork()
if pid == 0:
    os.umask(0o22)
    os.environ.clear()
    os.environ.update({'TERM': 'xterm-256color', 'LANG': 'C.UTF-8', 'PATH': '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'})
    home = '/root' if user == 'root' else '/home/' + user
    os.environ.update({'HOME': home, 'USER': user, 'LOGNAME': user, 'SHELL': '/bin/bash'})
    os.chdir(job.get('cwd') or home)
    if user != 'root':
        import pwd, grp
        pw = pwd.getpwnam(user)
        os.initgroups(user, pw.pw_gid); os.setgid(pw.pw_gid); os.setuid(pw.pw_uid)
    os.execv('/bin/bash', ['bash', '--rcfile', rc, '-i'])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 24, 80, 0, 0))
def until(pattern, limit):
    data = b''
    end = time.time() + limit
    while time.time() < end:
        r, _, _ = select.select([fd], [], [], 0.05)
        if r:
            try: chunk = os.read(fd, 65536)
            except OSError: return data.decode('utf-8', 'replace'), None
            if not chunk: return data.decode('utf-8', 'replace'), None
            data += chunk
        m = re.search(pattern, data.decode('utf-8', 'replace'))
        if m: return data.decode('utf-8', 'replace'), m
    return data.decode('utf-8', 'replace'), False
prompt = MARK + r':(\d+):'
until(prompt, 10)
results = []
for line in job['lines']:
    if isinstance(line, str): line = {'run': line}
    for part in line['run'].split('\n'):
        os.write(fd, (part + '\n').encode())
        if '\n' in line['run']: time.sleep(0.02)
    for typed in line.get('type') or []:
        time.sleep(line.get('delay', 0.35))
        keys = {'Esc': '\x1b', 'Enter': '\r', 'Up': '\x1b[A', 'Down': '\x1b[B', 'Tab': '\t', 'C-c': '\x03', 'C-z': '\x1a', 'C-d': '\x04', 'Space': ' '}
        text = re.sub(r'<([A-Z][A-Za-z0-9-]*)>', lambda m: keys.get(m.group(1), m.group(0)), typed)
        os.write(fd, text.encode() if line.get('raw') or '<' in typed else (typed + '\n').encode())
    out, m = until(prompt, line.get('limit', 20))
    if m is False: os.write(fd, b'\x03'); more, m = until(prompt, 3); out += '\n!!timeout'
    text = out if not m else re.split(prompt, out)[0]
    results.append({'run': line['run'], 'out': text.replace('\r\n', '\n').replace('@@more@@', ''), 'status': int(m.group(1)) if m else -1})
    if m is None: break
print(json.dumps(results, ensure_ascii=False))
