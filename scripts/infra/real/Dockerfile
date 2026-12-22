# A real Ubuntu 24.04 with systemd, against which the practice shell of the Linux lessons (src/tools/infra/shell) is checked:
#   docker build -t linux-real scripts/infra/real
#   docker run -d --name real --hostname pc01 --privileged --cgroupns=private --tmpfs /run linux-real
#   node scripts/infra/compare.mjs real src/tools/infra/cases/*.json          compare
#   node scripts/infra/compare.mjs --record real src/tools/infra/cases/x.json   keep the real output in the case file, for npm test
FROM ubuntu:24.04
RUN yes | unminimize || true
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get -y install systemd systemd-sysv systemd-timesyncd sudo passwd procps psmisc \
  iproute2 iputils-ping iputils-tracepath bind9-dnsutils bind9-host ncat nmap lsof traceroute rsyslog logrotate cron anacron at ufw \
  netplan.io ifupdown openssh-server openssh-client gnupg man-db manpages vim tmux xz-utils bzip2 file plocate util-linux e2fsprogs \
  xfsprogs dosfstools lvm2 parted gdisk fdisk usbutils pciutils kmod locales curl wget apt-file dbus less nano bsdmainutils tzdata iw \
  language-pack-ja python3 firewalld network-manager chrony dnf rpm createrepo-c tree bc util-linux-extra; \
  systemctl disable firewalld NetworkManager chrony ssh rsyslog 2>/dev/null; true
RUN userdel -r ubuntu; useradd -m -s /bin/bash -c 'Student,,,' -G sudo,adm,users student; \
  echo 'student ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/student; ln -sf /usr/share/zoneinfo/Asia/Tokyo /etc/localtime; echo Asia/Tokyo > /etc/timezone
COPY drive.py /drive.py
CMD ["/sbin/init"]
