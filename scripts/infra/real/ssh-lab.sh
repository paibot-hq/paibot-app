#!/bin/bash
# Gives the container <name> (default: ssh; see ./Dockerfile) a second computer to log in to, for src/tools/infra/cases/ssh.json:
# server01 (192.168.1.20) beside pc01 (192.168.1.10), as in the practice shell. `reset-server01` in the first one puts the
# second back as it was; each case's setup calls it where it exists.
#   bash scripts/infra/real/ssh-lab.sh ssh [image]
set -e
pc=${1:-ssh} image=${2:-lab-real} server=${1:-ssh}-server01
docker network inspect lan >/dev/null 2>&1 || docker network create --subnet 192.168.1.0/24 lan >/dev/null
docker rm -f "$server" >/dev/null 2>&1 || true
docker run -d --name "$server" --hostname server01 --network lan --ip 192.168.1.20 --privileged --cgroupns=private --tmpfs /run "$image" >/dev/null
docker network connect --ip 192.168.1.10 lan "$pc" 2>/dev/null || true
sleep 2
docker exec -i "$pc" bash -s <<'IN'
umask 022; mkdir -p /etc/lab; [ -f /etc/lab/key ] || ssh-keygen -q -t ed25519 -N '' -f /etc/lab/key
sed '/server01\|192.168.1.10/d' /etc/hosts > /tmp/h; printf '192.168.1.10\tpc01\n192.168.1.20\tserver01\n' >> /tmp/h; cat /tmp/h > /etc/hosts; rm /tmp/h
echo student:student | chpasswd
cat > /usr/local/sbin/reset-server01 <<'X'
#!/bin/bash
ssh -i /etc/lab/key -p 2200 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR root@192.168.1.20 /usr/local/sbin/reset-lab
X
chmod 755 /usr/local/sbin/reset-server01
IN
docker exec -i "$server" bash -s <<IN
umask 022; cat > /usr/local/sbin/reset-lab <<'X'
#!/bin/bash
umask 022; pkill -KILL -u student; rm -rf /home/student; cp -r /etc/skel /home/student; chown -R student:student /home/student; chmod 700 /home/student
cp /etc/lab/sshd_config /etc/ssh/sshd_config; echo student:student | chpasswd; touch /home/student/.hushlogin
usermod -s /bin/bash student; rm -rf /tmp/*; systemctl reset-failed ssh.service ssh.socket; systemctl stop ssh.socket ssh.service; systemctl disable -q ssh.socket; systemctl enable --now ssh.service
X
chmod 755 /usr/local/sbin/reset-lab
mkdir -p /etc/lab /root/.ssh; cp /etc/ssh/sshd_config /etc/lab/sshd_config
printf '192.168.1.10\tpc01\n' >> /etc/hosts
echo '$(docker exec "$pc" cat /etc/lab/key.pub)' > /root/.ssh/authorized_keys
printf 'Port 2200\nPidFile /run/lab-sshd.pid\nPermitRootLogin yes\nUsePAM no\n' > /etc/lab/sshd
install -d -m 755 /run/sshd
printf '[Service]\nExecStartPre=/usr/bin/install -d -m 755 /run/sshd\nExecStart=/usr/sbin/sshd -D -f /etc/lab/sshd\n' > /etc/systemd/system/lab-sshd.service
mkdir -p /etc/systemd/system/ssh.service.d; printf '[Service]\nRuntimeDirectoryPreserve=yes\n' > /etc/systemd/system/ssh.service.d/lab.conf
systemctl daemon-reload; systemctl start lab-sshd
IN
