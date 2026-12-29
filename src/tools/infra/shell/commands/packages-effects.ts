// What a package brings besides its files: settings with their contents, users, directories, services. Contents are the shipped ones,
// shortened.
import type { Unit } from '../state.ts';

type UnitSeed = Partial<Unit> & { name: string; description: string; text: string; wants?: string | false; quiet?: boolean };
export interface Effect {
  unit?: UnitSeed[];
  // The unit another package brought that this one's set-up starts (nginx of nginx-common).
  starts?: string;
  users?: { name: string; gecos?: string; home?: string; shell?: string; group?: string; uid?: number }[]; groups?: string[];
  files?: Record<string, string>; links?: Record<string, string>; dirs?: [path: string, owner: string, mode?: number][];
  // Files its set-up makes, which its list of files does not name.
  made?: string[];
  // Lines the set-up prints; what else purging removes.
  lines?: string[]; purge?: string[];
}
const SHORT = '# （練習用に短くしてあります）\n';
const page = (title: string, body: string) => `<!DOCTYPE html>\n<html>\n<head>\n<title>${title}</title>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
const NGINX_PAGE = page('Welcome to nginx!', '<h1>Welcome to nginx!</h1>\n<p>If you see this page, the nginx web server is successfully installed and\nworking. Further configuration is required.</p>');
const APACHE_PAGE = page('Apache2 Ubuntu Default Page: It works', '<h1>Apache2 Default Page</h1>\n<h2>It works!</h2>\n<p>This is the default welcome page used to test the correct operation of the Apache2 server after installation on Ubuntu systems.</p>');
const HTTPD_PAGE = page('HTTP Server Test Page powered by AlmaLinux', '<h1>AlmaLinux Test Page</h1>\n<p>This page is used to test the proper operation of the HTTP server after it has been installed.</p>');

const nginxConf = (user: string, more: string) => `${SHORT}user ${user};
worker_processes auto;
error_log /var/log/nginx/error.log;
pid /run/nginx.pid;

events {
    worker_connections 1024;
}

http {
    sendfile            on;
    tcp_nopush          on;
    keepalive_timeout   65;

    include             /etc/nginx/mime.types;
    default_type        application/octet-stream;

    access_log  /var/log/nginx/access.log;
${more}}
`;
const MIME = 'types {\n    text/html                             html htm shtml;\n    text/css                              css;\n    image/png                             png;\n    image/jpeg                            jpeg jpg;\n    application/javascript                js;\n    application/json                      json;\n}\n';
const rotate = (glob: string, owner: string) => `${glob} {\n\tdaily\n\tmissingok\n\trotate 14\n\tcompress\n\tdelaycompress\n\tnotifempty\n\tcreate 0640 ${owner}\n\tsharedscripts\n}\n`;

const NGINX_UNIT = (distro: 'ubuntu' | 'rhel'): UnitSeed => ({
  name: 'nginx.service', description: distro === 'ubuntu' ? 'A high performance web server and a reverse proxy server' : 'The nginx HTTP and reverse proxy server', type: 'forking', comm: 'nginx',
  exec: distro === 'ubuntu' ? 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;' : 'nginx: master process /usr/sbin/nginx',
  ports: [{ proto: 'tcp', port: 80 }], root: distro === 'ubuntu' ? '/var/www/html' : '/usr/share/nginx/html', index: distro === 'ubuntu' ? ['index.html', 'index.htm', 'index.nginx-debian.html'] : ['index.html'], server: distro === 'ubuntu' ? 'nginx/1.24.0 (Ubuntu)' : 'nginx/1.20.1',
  text: distro === 'ubuntu'
    ? "[Unit]\nDescription=A high performance web server and a reverse proxy server\nDocumentation=man:nginx(8)\nAfter=network-online.target remote-fs.target nss-lookup.target\nWants=network-online.target\nConditionFileIsExecutable=/usr/sbin/nginx\n\n[Service]\nType=forking\nPIDFile=/run/nginx.pid\nExecStartPre=/usr/sbin/nginx -t -q -g 'daemon on; master_process on;'\nExecStart=/usr/sbin/nginx -g 'daemon on; master_process on;'\nExecReload=/usr/sbin/nginx -g 'daemon on; master_process on;' -s reload\nExecStop=-/sbin/start-stop-daemon --quiet --stop --retry QUIT/5 --pidfile /run/nginx.pid\nTimeoutStopSec=5\nKillMode=mixed\n\n[Install]\nWantedBy=multi-user.target\n"
    : '[Unit]\nDescription=The nginx HTTP and reverse proxy server\nAfter=network-online.target remote-fs.target nss-lookup.target\nWants=network-online.target\n\n[Service]\nType=forking\nPIDFile=/run/nginx.pid\nExecStartPre=/usr/bin/rm -f /run/nginx.pid\nExecStartPre=/usr/sbin/nginx -t\nExecStart=/usr/sbin/nginx\nExecReload=/usr/sbin/nginx -s reload\nKillSignal=SIGQUIT\nTimeoutStopSec=5\nKillMode=mixed\nPrivateTmp=true\n\n[Install]\nWantedBy=multi-user.target\n',
});
const DOCKER_UNITS = (dockerd: string): UnitSeed[] => [
  { name: 'docker.service', description: 'Docker Application Container Engine', type: 'notify', comm: 'dockerd', exec: `${dockerd} -H fd:// --containerd=/run/containerd/containerd.sock`,
    text: `[Unit]\nDescription=Docker Application Container Engine\nDocumentation=https://docs.docker.com\nAfter=network-online.target firewalld.service containerd.service\nWants=network-online.target containerd.service\n\n[Service]\nType=notify\nExecStart=${dockerd} -H fd:// --containerd=/run/containerd/containerd.sock\nExecReload=/bin/kill -s HUP $MAINPID\nTimeoutSec=0\nRestartSec=2\nRestart=always\nDelegate=yes\nKillMode=process\nOOMScoreAdjust=-500\n\n[Install]\nWantedBy=multi-user.target\n` },
  { name: 'docker.socket', description: 'Docker Socket for the API', type: 'socket', wants: 'sockets.target', wantedBy: 'sockets.target', text: '[Unit]\nDescription=Docker Socket for the API\n\n[Socket]\nListenStream=/run/docker.sock\nSocketMode=0660\nSocketUser=root\nSocketGroup=docker\n\n[Install]\nWantedBy=sockets.target\n' },
];
const CONTAINERD: Effect = {
  unit: [{ name: 'containerd.service', description: 'containerd container runtime', type: 'notify', comm: 'containerd', exec: '/usr/bin/containerd',
    text: '[Unit]\nDescription=containerd container runtime\nDocumentation=https://containerd.io\nAfter=network.target dbus.service\n\n[Service]\nExecStartPre=-/sbin/modprobe overlay\nExecStart=/usr/bin/containerd\nType=notify\nDelegate=yes\nKillMode=process\nRestart=always\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n' }],
};
const oneshot = (name: string, description: string, exec: string, target = 'multi-user.target'): UnitSeed => ({ name, description, type: 'oneshot', comm: exec.split(' ')[0].split('/').pop()!, exec, wants: target, wantedBy: target, text: `[Unit]\nDescription=${description}\n\n[Service]\nType=oneshot\nExecStart=${exec}\nRemainAfterExit=yes\n\n[Install]\nWantedBy=${target}\n` });
const CLUSTER = (version: string, user = 'postgres') => `listen_addresses = 'localhost'\t\t# what IP address(es) to listen on;\nport = 5432\t\t\t\t# (change requires restart)\nmax_connections = 100\t\t\t# (change requires restart)\n# PostgreSQL ${version} (${user})\n`;
const HBA = 'local   all             postgres                                peer\n\n# TYPE  DATABASE        USER            ADDRESS                 METHOD\n\nlocal   all             all                                     peer\nhost    all             all             127.0.0.1/32            scram-sha-256\nhost    all             all             ::1/128                 scram-sha-256\n';

// Ubuntu's modules and settings that are on after the installation.
const MODULES = 'mpm_event authz_core authz_host authn_core auth_basic access_compat authn_file authz_user alias dir autoindex env mime negotiation setenvif filter deflate status reqtimeout'.split(' ');
const EXTRA_MODULES = 'headers rewrite ssl proxy proxy_http socache_shmcb cgi userdir'.split(' ');
const CONFS = 'charset localized-error-pages other-vhosts-access-log security serve-cgi-bin'.split(' ');
const entries = <T>(pairs: [string, T][]): Record<string, T> => Object.fromEntries(pairs);

const ubuntu: Record<string, Effect> = {
  'nginx-common': {
    unit: [{ ...NGINX_UNIT('ubuntu'), quiet: true }],
    files: {
      '/etc/nginx/nginx.conf': nginxConf('www-data', '\n    include /etc/nginx/conf.d/*.conf;\n    include /etc/nginx/sites-enabled/*;\n'),
      '/etc/nginx/mime.types': MIME, '/etc/logrotate.d/nginx': rotate('/var/log/nginx/*.log', 'www-data adm'),
      '/etc/nginx/sites-available/default': `${SHORT}server {\n\tlisten 80 default_server;\n\tlisten [::]:80 default_server;\n\n\troot /var/www/html;\n\n\tindex index.html index.htm index.nginx-debian.html;\n\n\tserver_name _;\n\n\tlocation / {\n\t\ttry_files $uri $uri/ =404;\n\t}\n}\n`,
      '/usr/share/nginx/html/index.html': NGINX_PAGE, '/var/www/html/index.nginx-debian.html': NGINX_PAGE, '/var/log/nginx/access.log': '', '/var/log/nginx/error.log': '',
    },
    made: ['/var/www/html/index.nginx-debian.html', '/var/log/nginx/access.log', '/var/log/nginx/error.log'],
    links: { '/etc/nginx/sites-enabled/default': '/etc/nginx/sites-available/default' }, dirs: [['/etc/nginx/conf.d', 'root'], ['/var/log/nginx', 'root'], ['/var/www/html', 'root']], purge: ['/var/log/nginx', '/etc/nginx', '/var/lib/nginx'],
  },
  nginx: { starts: 'nginx.service' },
  apache2: {
    unit: [{
      name: 'apache2.service', description: 'The Apache HTTP Server', type: 'forking', comm: 'apache2', exec: '/usr/sbin/apache2 -k start', ports: [{ proto: 'tcp', port: 80 }], root: '/var/www/html', index: ['index.html'], server: 'Apache/2.4.58 (Ubuntu) Server',
      text: '[Unit]\nDescription=The Apache HTTP Server\nAfter=network.target remote-fs.target nss-lookup.target\nDocumentation=https://httpd.apache.org/docs/2.4/\n\n[Service]\nType=forking\nEnvironment=APACHE_STARTED_BY_SYSTEMD=true\nExecStart=/usr/sbin/apachectl start\nExecStop=/usr/sbin/apachectl graceful-stop\nExecReload=/usr/sbin/apachectl graceful\nKillMode=mixed\nPrivateTmp=true\nRestart=on-abort\nOOMPolicy=continue\n\n[Install]\nWantedBy=multi-user.target\n',
    }, { ...oneshot('apache-htcacheclean.service', 'Disk Cache Cleaning Daemon for Apache HTTP Server', '/usr/bin/htcacheclean -d 120 -p /var/cache/apache2/mod_cache_disk -l 300M -n') }],
    files: {
      '/etc/apache2/apache2.conf': `${SHORT}DefaultRuntimeDir \${APACHE_RUN_DIR}\nPidFile \${APACHE_PID_FILE}\nTimeout 300\nKeepAlive On\nUser \${APACHE_RUN_USER}\nGroup \${APACHE_RUN_GROUP}\nHostnameLookups Off\nErrorLog \${APACHE_LOG_DIR}/error.log\nLogLevel warn\n\nIncludeOptional mods-enabled/*.load\nIncludeOptional mods-enabled/*.conf\nInclude ports.conf\n\n<Directory />\n\tOptions FollowSymLinks\n\tAllowOverride None\n\tRequire all denied\n</Directory>\n\n<Directory /var/www/>\n\tOptions Indexes FollowSymLinks\n\tAllowOverride None\n\tRequire all granted\n</Directory>\n\nAccessFileName .htaccess\nIncludeOptional conf-enabled/*.conf\nIncludeOptional sites-enabled/*.conf\n`,
      '/etc/apache2/ports.conf': '# If you just change the port or add more ports here, you will likely also\n# have to change the VirtualHost statement in\n# /etc/apache2/sites-enabled/000-default.conf\n\nListen 80\n\n<IfModule ssl_module>\n\tListen 443\n</IfModule>\n\n<IfModule mod_gnutls.c>\n\tListen 443\n</IfModule>\n',
      '/etc/apache2/envvars': 'export APACHE_RUN_USER=www-data\nexport APACHE_RUN_GROUP=www-data\nexport APACHE_PID_FILE=/var/run/apache2/apache2.pid\nexport APACHE_RUN_DIR=/var/run/apache2\nexport APACHE_LOG_DIR=/var/log/apache2\n',
      '/etc/apache2/sites-available/000-default.conf': '<VirtualHost *:80>\n\tServerAdmin webmaster@localhost\n\tDocumentRoot /var/www/html\n\n\tErrorLog ${APACHE_LOG_DIR}/error.log\n\tCustomLog ${APACHE_LOG_DIR}/access.log combined\n</VirtualHost>\n',
      '/etc/apache2/sites-available/default-ssl.conf': '<VirtualHost *:443>\n\tServerAdmin webmaster@localhost\n\tDocumentRoot /var/www/html\n\n\tSSLEngine on\n\tSSLCertificateFile      /etc/ssl/certs/ssl-cert-snakeoil.pem\n\tSSLCertificateKeyFile   /etc/ssl/private/ssl-cert-snakeoil.key\n</VirtualHost>\n',
      ...entries([...MODULES, ...EXTRA_MODULES].map(name => [`/etc/apache2/mods-available/${name}.load`, `LoadModule ${name}_module /usr/lib/apache2/modules/mod_${name}.so\n`])),
      ...entries(CONFS.map(name => [`/etc/apache2/conf-available/${name}.conf`, `# ${name}（練習用に短くしてあります）\n`])),
      '/var/www/html/index.html': APACHE_PAGE, '/var/log/apache2/access.log': '', '/var/log/apache2/error.log': '', '/var/log/apache2/other_vhosts_access.log': '',
    },
    made: ['/var/www/html/index.html', '/var/log/apache2/access.log', '/var/log/apache2/error.log', '/var/log/apache2/other_vhosts_access.log'],
    links: { ...entries(MODULES.map(name => [`/etc/apache2/mods-enabled/${name}.load`, `../mods-available/${name}.load`])), ...entries(CONFS.map(name => [`/etc/apache2/conf-enabled/${name}.conf`, `../conf-available/${name}.conf`])), '/etc/apache2/sites-enabled/000-default.conf': '../sites-available/000-default.conf' },
    dirs: [['/var/log/apache2', 'root', 0o750], ['/var/www/html', 'root'], ['/var/cache/apache2/mod_cache_disk', 'www-data']], purge: ['/var/log/apache2', '/etc/apache2', '/var/cache/apache2', '/var/lib/apache2'],
    lines: [...MODULES.map(name => `Enabling module ${name}.`), ...CONFS.map(name => `Enabling conf ${name}.`), 'Enabling site 000-default.'],
  },
  'ssl-cert': { unit: [oneshot('ssl-cert.service', 'Generate snakeoil SSL keypair', '/usr/sbin/make-ssl-cert generate-default-snakeoil')], groups: ['ssl-cert'], files: { '/etc/ssl/certs/ssl-cert-snakeoil.pem': '-----BEGIN CERTIFICATE-----\n（練習用）\n-----END CERTIFICATE-----\n' }, made: ['/etc/ssl/certs/ssl-cert-snakeoil.pem'], purge: ['/etc/ssl/certs/ssl-cert-snakeoil.pem'] },
  sysstat: {
    unit: [oneshot('sysstat.service', 'Resets System Activity Logs', '/usr/lib/sysstat/debian-sa1 --boot')], files: { '/etc/default/sysstat': '# Should sadc collect system activity informations? Valid values\n# are "true" and "false".\nENABLED="false"\n' }, made: ['/etc/default/sysstat'], purge: ['/etc/default/sysstat'],
    lines: ['', 'Creating config file /etc/default/sysstat with new version', 'update-alternatives: using /usr/bin/sar.sysstat to provide /usr/bin/sar (sar) in auto mode', 'Created symlink /etc/systemd/system/sysstat.service.wants/sysstat-collect.timer → /usr/lib/systemd/system/sysstat-collect.timer.', 'Created symlink /etc/systemd/system/sysstat.service.wants/sysstat-summary.timer → /usr/lib/systemd/system/sysstat-summary.timer.'],
  },
  'postgresql-client-16': { lines: ['update-alternatives: using /usr/share/postgresql/16/man/man1/psql.1.gz to provide /usr/share/man/man1/psql.1.gz (psql.1.gz) in auto mode'] },
  'postgresql-common': {
    users: [{ name: 'postgres', gecos: 'PostgreSQL administrator,,,', home: '/var/lib/postgresql', shell: '/bin/bash' }], dirs: [['/var/lib/postgresql', 'postgres'], ['/var/log/postgresql', 'postgres', 0o1775], ['/run/postgresql', 'postgres', 0o2775]],
    unit: [oneshot('postgresql.service', 'PostgreSQL RDBMS', '/bin/true')], purge: ['/var/log/postgresql', '/etc/postgresql-common'],
    lines: ['', 'Creating config file /etc/postgresql-common/createcluster.conf with new version', 'Building PostgreSQL dictionaries from installed myspell/hunspell packages...', 'Removing obsolete dictionary files:'],
  },
  'postgresql-16': {
    unit: [{ name: 'postgresql@16-main.service', description: 'PostgreSQL Cluster 16-main', type: 'forking', comm: 'postgres', user: 'postgres', quiet: true, exec: '/usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main -c config_file=/etc/postgresql/16/main/postgresql.conf', ports: [{ proto: 'tcp', port: 5432, addr: '127.0.0.1' }],
      text: '[Unit]\nDescription=PostgreSQL Cluster 16-main\nPartOf=postgresql.service\nBefore=postgresql.service\nAfter=network.target\n\n[Service]\nType=forking\nExecStart=-/usr/bin/pg_ctlcluster --skip-systemctl-redirect 16-main start\nExecStop=/usr/bin/pg_ctlcluster --skip-systemctl-redirect -m fast 16-main stop\nPIDFile=/run/postgresql/16-main.pid\nUser=postgres\n\n[Install]\nWantedBy=multi-user.target\n' }],
    files: { '/etc/postgresql/16/main/postgresql.conf': CLUSTER('16'), '/etc/postgresql/16/main/pg_hba.conf': HBA, '/var/lib/postgresql/16/main/PG_VERSION': '16\n' }, made: ['/etc/postgresql/16/main/postgresql.conf', '/etc/postgresql/16/main/pg_hba.conf', '/var/lib/postgresql/16/main/PG_VERSION'],
    dirs: [['/var/lib/postgresql/16/main', 'postgres', 0o700]], purge: ['/etc/postgresql/16', '/var/lib/postgresql/16'],
    lines: ['Creating new PostgreSQL cluster 16/main ...', '/usr/lib/postgresql/16/bin/initdb -D /var/lib/postgresql/16/main --auth-local peer --auth-host scram-sha-256 --no-instructions', 'The files belonging to this database system will be owned by user "postgres".', 'This user must also own the server process.', '', 'The database cluster will be initialized with locale "C.UTF-8".', 'The default database encoding has accordingly been set to "UTF8".', 'The default text search configuration will be set to "english".', '', 'Data page checksums are disabled.', '', 'fixing permissions on existing directory /var/lib/postgresql/16/main ... ok', 'creating subdirectories ... ok', 'selecting dynamic shared memory implementation ... posix', 'selecting default max_connections ... 100', 'selecting default shared_buffers ... 128MB', 'selecting default time zone ... Asia/Tokyo', 'creating configuration files ... ok', 'running bootstrap script ... ok', 'performing post-bootstrap initialization ... ok', 'syncing data to disk ... ok'],
  },
  'mysql-common': { files: { '/etc/mysql/my.cnf.fallback': '[client-server]\n\n!includedir /etc/mysql/conf.d/\n' }, lines: ['update-alternatives: using /etc/mysql/my.cnf.fallback to provide /etc/mysql/my.cnf (my.cnf) in auto mode'] },
  'mariadb-common': { files: { '/etc/mysql/mariadb.cnf': '[client-server]\n# Port or socket location where to connect\n# port = 3306\nsocket = /run/mysqld/mysqld.sock\n\n# Import all .cnf files from configuration directory\n!includedir /etc/mysql/conf.d/\n!includedir /etc/mysql/mariadb.conf.d/\n' }, links: { '/etc/mysql/my.cnf': '/etc/mysql/mariadb.cnf' }, lines: ['update-alternatives: using /etc/mysql/mariadb.cnf to provide /etc/mysql/my.cnf (my.cnf) in auto mode'] },
  'mariadb-server': {
    users: [{ name: 'mysql', gecos: 'MySQL Server,,,', shell: '/bin/false' }], dirs: [['/var/lib/mysql', 'mysql', 0o755], ['/run/mysqld', 'mysql'], ['/var/log/mysql', 'mysql', 0o2750]],
    unit: [{ name: 'mariadb.service', alias: 'mysql.service', description: 'MariaDB 10.11.14 database server', type: 'notify', comm: 'mariadbd', user: 'mysql', exec: '/usr/sbin/mariadbd', ports: [{ proto: 'tcp', port: 3306, addr: '127.0.0.1' }],
      text: `${SHORT}[Unit]\nDescription=MariaDB 10.11.14 database server\nDocumentation=man:mariadbd(8)\nDocumentation=https://mariadb.com/kb/en/library/systemd/\nAfter=network.target\n\n[Install]\nWantedBy=multi-user.target\n\n[Service]\nType=notify\nUser=mysql\nGroup=mysql\nExecStart=/usr/sbin/mariadbd\nKillSignal=SIGTERM\nRestart=on-abnormal\nRestartSec=5s\nTimeoutStartSec=900\nTimeoutStopSec=900\n` }],
    files: { '/etc/mysql/mariadb.conf.d/50-server.cnf': `${SHORT}[server]\n\n[mysqld]\npid-file                = /run/mysqld/mysqld.pid\nbasedir                 = /usr\nbind-address            = 127.0.0.1\ncharacter-set-server  = utf8mb4\ncollation-server      = utf8mb4_general_ci\n` }, purge: ['/var/lib/mysql', '/var/log/mysql', '/run/mysqld'],
  },
  rsync: { lines: ['rsync.service is a disabled or a static unit, not starting it.'] },
  containerd: CONTAINERD,
  'ubuntu-fan': { unit: [oneshot('ubuntu-fan.service', 'Ubuntu FAN network setup', '/usr/sbin/fanctl net start')] },
  'apt-file': { lines: ['The system-wide cache is empty. You may want to run \'apt-file update\'', 'as root to update the cache.'] },
  'containerd.io': CONTAINERD,
  'docker-ce': { groups: ['docker'], unit: DOCKER_UNITS('/usr/bin/dockerd'), dirs: [['/var/lib/docker', 'root', 0o710]], purge: ['/var/lib/docker'] },
  'docker.io': { groups: ['docker'], unit: DOCKER_UNITS('/usr/bin/dockerd'), dirs: [['/var/lib/docker', 'root', 0o710]], lines: ['info: Selecting GID from range 100 to 999 ...', "info: Adding group `docker' (GID 111) ..."], purge: ['/var/lib/docker'] },
};

const rhel: Record<string, Effect> = {
  'nginx-filesystem': { users: [{ name: 'nginx', gecos: 'Nginx web server', home: '/var/lib/nginx' }], dirs: [['/etc/nginx/conf.d', 'root'], ['/etc/nginx/default.d', 'root'], ['/usr/share/nginx/html', 'root']] },
  'nginx-core': {
    files: { '/etc/nginx/nginx.conf': nginxConf('nginx', '\n    include /etc/nginx/conf.d/*.conf;\n\n    server {\n        listen       80;\n        listen       [::]:80;\n        server_name  _;\n        root         /usr/share/nginx/html;\n\n        include /etc/nginx/default.d/*.conf;\n\n        error_page 404 /404.html;\n        location = /404.html {\n        }\n    }\n'), '/etc/nginx/mime.types': MIME, '/etc/logrotate.d/nginx': rotate('/var/log/nginx/*.log', 'nginx root'), '/usr/share/nginx/html/index.html': HTTPD_PAGE, '/usr/share/nginx/html/404.html': page('The page is not found', '<h1>nginx error!</h1>') },
    dirs: [['/var/log/nginx', 'root', 0o711], ['/var/lib/nginx', 'nginx', 0o770]],
  },
  nginx: { unit: [NGINX_UNIT('rhel')] },
  'httpd-filesystem': { users: [{ name: 'apache', gecos: 'Apache', home: '/usr/share/httpd', uid: 48 }], dirs: [['/var/www/html', 'root'], ['/var/www/cgi-bin', 'root'], ['/etc/httpd/conf.d', 'root'], ['/usr/share/httpd', 'root']] },
  'httpd-core': {
    files: {
      '/etc/httpd/conf/httpd.conf': `${SHORT}ServerRoot "/etc/httpd"\n\nListen 80\n\nInclude conf.modules.d/*.conf\n\nUser apache\nGroup apache\n\nServerAdmin root@localhost\n#ServerName www.example.com:80\n\n<Directory />\n    AllowOverride none\n    Require all denied\n</Directory>\n\nDocumentRoot "/var/www/html"\n\n<Directory "/var/www">\n    AllowOverride None\n    # Allow open access:\n    Require all granted\n</Directory>\n\n<Directory "/var/www/html">\n    Options Indexes FollowSymLinks\n    AllowOverride None\n    Require all granted\n</Directory>\n\n<IfModule dir_module>\n    DirectoryIndex index.html\n</IfModule>\n\nErrorLog "logs/error_log"\nLogLevel warn\n\nAddDefaultCharset UTF-8\nEnableSendfile on\nIncludeOptional conf.d/*.conf\n`,
      '/etc/httpd/conf.modules.d/00-base.conf': 'LoadModule alias_module modules/mod_alias.so\nLoadModule auth_basic_module modules/mod_auth_basic.so\nLoadModule dir_module modules/mod_dir.so\nLoadModule log_config_module modules/mod_log_config.so\nLoadModule mime_module modules/mod_mime.so\n', '/etc/httpd/conf.modules.d/00-mpm.conf': 'LoadModule mpm_event_module modules/mod_mpm_event.so\n',
      '/var/log/httpd/access_log': '', '/var/log/httpd/error_log': '',
    },
    made: ['/var/log/httpd/access_log', '/var/log/httpd/error_log'], links: { '/etc/httpd/logs': '../../var/log/httpd', '/etc/httpd/run': '/run/httpd' }, dirs: [['/var/log/httpd', 'root', 0o700]],
  },
  httpd: {
    unit: [{ name: 'httpd.service', description: 'The Apache HTTP Server', type: 'notify', comm: 'httpd', exec: '/usr/sbin/httpd -DFOREGROUND', ports: [{ proto: 'tcp', port: 80 }], root: '/var/www/html', index: ['index.html'], server: 'Apache/2.4.62 (AlmaLinux)',
      text: '[Unit]\nDescription=The Apache HTTP Server\nWants=httpd-init.service\nAfter=network.target remote-fs.target nss-lookup.target httpd-init.service\nDocumentation=man:httpd.service(8)\n\n[Service]\nType=notify\nEnvironment=LANG=C\n\nExecStart=/usr/sbin/httpd $OPTIONS -DFOREGROUND\nExecReload=/usr/sbin/httpd $OPTIONS -k graceful\n# Send SIGWINCH for graceful stop\nKillSignal=SIGWINCH\nKillMode=mixed\nPrivateTmp=true\nOOMPolicy=continue\n\n[Install]\nWantedBy=multi-user.target\n' }],
    files: { '/etc/httpd/conf.d/welcome.conf': '# This configuration file enables the default "Welcome" page if there\n# is no default index page present for the root URL.\n<LocationMatch "^/+$">\n    Options -Indexes\n    ErrorDocument 403 /.noindex.html\n</LocationMatch>\n\nAlias /.noindex.html /usr/share/httpd/noindex/index.html\n', '/usr/share/httpd/noindex/index.html': HTTPD_PAGE },
  },
  'mariadb-connector-c-config': { files: { '/etc/my.cnf': '#\n# This group is read both both by the client and the server\n# use it for options that affect everything\n#\n[client-server]\n\n#\n# include all files from the config directory\n#\n!includedir /etc/my.cnf.d\n\n' } },
  'mariadb-server': {
    users: [{ name: 'mysql', gecos: 'MySQL Server', home: '/var/lib/mysql', uid: 27 }], dirs: [['/var/lib/mysql', 'mysql'], ['/run/mariadb', 'mysql'], ['/var/log/mariadb', 'mysql', 0o750]],
    unit: [{ name: 'mariadb.service', alias: 'mysql.service', description: 'MariaDB 10.5 database server', type: 'notify', comm: 'mariadbd', user: 'mysql', exec: '/usr/libexec/mariadbd --basedir=/usr', ports: [{ proto: 'tcp', port: 3306 }],
      text: `${SHORT}[Unit]\nDescription=MariaDB 10.5 database server\nDocumentation=man:mariadbd(8)\nDocumentation=https://mariadb.com/kb/en/library/systemd/\nAfter=network.target\n\n[Install]\nWantedBy=multi-user.target\nAlias=mysql.service\nAlias=mysqld.service\n\n[Service]\nType=notify\nUser=mysql\nGroup=mysql\nExecStart=/usr/libexec/mariadbd --basedir=/usr\nTimeoutSec=300\nPrivateTmp=true\nRestart=on-abort\nRestartSec=5s\n` }],
    files: { '/etc/my.cnf.d/mariadb-server.cnf': '[server]\n\n[mysqld]\ndatadir=/var/lib/mysql\nsocket=/var/lib/mysql/mysql.sock\nlog-error=/var/log/mariadb/mariadb.log\npid-file=/run/mariadb/mariadb.pid\n' },
  },
  'postgresql-server': {
    users: [{ name: 'postgres', gecos: 'PostgreSQL Server', home: '/var/lib/pgsql', shell: '/bin/bash', uid: 26 }], dirs: [['/var/lib/pgsql', 'postgres', 0o700], ['/var/lib/pgsql/data', 'postgres', 0o700]],
    unit: [{ name: 'postgresql.service', description: 'PostgreSQL database server', type: 'notify', comm: 'postmaster', user: 'postgres', exec: '/usr/bin/postmaster -D /var/lib/pgsql/data', ports: [{ proto: 'tcp', port: 5432, addr: '127.0.0.1' }],
      text: '[Unit]\nDescription=PostgreSQL database server\nAfter=network.target\n\n[Service]\nType=notify\nUser=postgres\nGroup=postgres\nOOMScoreAdjust=-1000\nEnvironment=PGDATA=/var/lib/pgsql/data\nExecStartPre=/usr/libexec/postgresql-check-db-dir postgresql\nExecStart=/usr/bin/postmaster -D ${PGDATA}\nExecReload=/bin/kill -HUP $MAINPID\nKillMode=mixed\nKillSignal=SIGINT\nTimeoutSec=0\n\n[Install]\nWantedBy=multi-user.target\n' }],
  },
  'epel-release': {
    files: {
      '/etc/yum.repos.d/epel.repo': '[epel]\nname=Extra Packages for Enterprise Linux $releasever - $basearch\n# It is much more secure to use the metalink, but if you wish to use a local mirror\n# place its address here.\n#baseurl=https://download.example/pub/epel/$releasever/Everything/$basearch/\nmetalink=https://mirrors.fedoraproject.org/metalink?repo=epel-$releasever&arch=$basearch&infra=$infra&content=$contentdir\nenabled=1\ngpgcheck=1\ncountme=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-EPEL-$releasever\n',
      '/etc/yum.repos.d/epel-testing.repo': '[epel-testing]\nname=Extra Packages for Enterprise Linux $releasever - Testing - $basearch\nmetalink=https://mirrors.fedoraproject.org/metalink?repo=testing-epel$releasever&arch=$basearch&infra=$infra&content=$contentdir\nenabled=0\ngpgcheck=1\ncountme=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-EPEL-$releasever\n',
      '/etc/pki/rpm-gpg/RPM-GPG-KEY-EPEL-9': '-----BEGIN PGP PUBLIC KEY BLOCK-----\n（練習用）\n-----END PGP PUBLIC KEY BLOCK-----\n',
    },
  },
  'containerd.io': { unit: [{ ...CONTAINERD.unit![0] }] },
  'docker-ce': { groups: ['docker'], unit: DOCKER_UNITS('/usr/bin/dockerd'), dirs: [['/var/lib/docker', 'root', 0o710]] },
};
export const EFFECTS: Record<'ubuntu' | 'rhel', Record<string, Effect>> = { ubuntu, rhel };
export const MODULE_NAMES = { on: MODULES, off: EXTRA_MODULES };
