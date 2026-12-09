#!/usr/bin/env bash
# Diagnóstico de SOLO LECTURA del VPS para la Unidad 3 (no cambia nada).
# Uso:  bash diagnostico_vps.sh > diagnostico.txt 2>&1
# Luego revisa diagnostico.txt (que no tenga contraseñas) y compártelo.

sec(){ echo; echo "================ $1 ================"; }

sec "SISTEMA"
uname -a
cat /etc/os-release 2>/dev/null | grep -E '^(NAME|VERSION)='
echo "CPUs: $(nproc)"; free -h; df -h / | tail -1
echo "Usuario: $(whoami)  Grupos: $(id -Gn)"

sec "DOCKER"
docker --version 2>/dev/null || echo "Docker NO instalado"
docker compose version 2>/dev/null || echo "Docker Compose v2 NO disponible"
sudo docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' 2>/dev/null
sec "VOLUMENES Y REDES"
sudo docker volume ls 2>/dev/null
sudo docker network ls 2>/dev/null

sec "ARCHIVOS docker-compose EN EL SERVIDOR"
sudo find / -xdev \( -name 'docker-compose*.yml' -o -name 'compose*.yml' -o -name 'compose*.yaml' \) \
  -not -path '*/node_modules/*' 2>/dev/null | head -20

sec "MOTORES INSTALADOS DIRECTO EN EL SISTEMA (fuera de Docker)"
for s in mysql mariadb postgresql mongod nginx apache2 caddy; do
  printf "%-12s %s\n" "$s" "$(systemctl is-active $s 2>/dev/null)"
done

sec "PUERTOS ABIERTOS"
sudo ss -tlnp 2>/dev/null | awk 'NR==1 || /LISTEN/'

sec "FIREWALL"
sudo ufw status verbose 2>/dev/null || echo "ufw no instalado"

sec "HERRAMIENTAS"
for c in git node npm python3 pip3 certbot pgloader psql mongosh mysql; do
  printf "%-10s %s\n" "$c" "$(command -v $c >/dev/null && ($c --version 2>&1 | head -1) || echo 'no')"
done

sec "FIN"
