#!/usr/bin/env bash
# The capture in front of the virtual PC: its TCP connections, all but the shared folder's, go through mitmproxy; tcpdump notes every packet's head.
set -x; work=$1; here=$(cd "$(dirname "$0")/.." && pwd); mkdir -p $work/tap/m; cd $work/tap
curl -sSL https://downloads.mitmproxy.org/12.3.2/mitmproxy-12.3.2-linux-x86_64.tar.gz | tar xz -C m; command -v tcpdump || sudo apt-get install -yqq tcpdump > /dev/null
pid=$(docker inspect -f '{{.State.Pid}}' win); in="sudo nsenter -t $pid -n"; $in ip -br addr; $in iptables -t nat -S; $in iptables -S | head -20; $in sysctl net.ipv4.ip_forward
cp "$here/net/tap.py" tap.py; : > flows.jsonl; chmod 666 flows.jsonl
setsid nohup sudo nsenter -t $pid -n env FLOWS=$PWD/flows.jsonl $PWD/m/mitmdump --mode transparent --listen-port 8080 --set confdir=$PWD/ca --set show_ignored_hosts=true -q -s tap.py > tap.log 2>&1 < /dev/null &
for i in $(seq 20); do sudo test -e ca/mitmproxy-ca-cert.cer && break; sleep 1; done; sudo cp ca/mitmproxy-ca-cert.cer $work/share/in/mitm.cer; sudo chmod a+r $work/share/in/mitm.cer
setsid nohup sudo nsenter -t $pid -n tcpdump -i any -s 120 -w headers.pcap -U 'not port 445 and not port 139 and not port 8006 and not port 5900' > dump.log 2>&1 < /dev/null &
guest=$($in iptables -t nat -S | grep -oE '172\.[0-9]+\.[0-9]+\.[0-9]+' | head -1); echo "guest $guest"
$in iptables -t nat -I PREROUTING ! -i eth0 -p tcp -m addrtype ! --dst-type LOCAL -j REDIRECT --to-ports 8080
$in iptables -I FORWARD -p udp --dport 443 -j REJECT; $in ip6tables -I FORWARD -j REJECT || true; sleep 2; $in ss -ltnp | head; cat tap.log
