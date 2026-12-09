# Despliegue en el VPS (Unidad 3)

Contenedores nuevos, unidos a la red `manual_vps_bds_nosql_ecommerce_net`:

| Contenedor | Qué es | Puerto (solo local) | Ruta pública (Nginx + HTTPS) |
|---|---|---|---|
| `api_u3` | API REST híbrida + Swagger | 127.0.0.1:3000 | `https://peiutxj.tech/api/v1/...`, `/docs/`, `/openapi.json`, `/health` |
| `graphql_u3` | GraphQL protegido con JWT | 127.0.0.1:4001 | `https://peiutxj.tech/graphql` (cuando el admin cambie el proxy) |

## 1. Código en el VPS

```bash
cd ~
git clone -b Manual_VPS_API_Hibrida https://github.com/CarlosRene77/Practicas_BDN_240221.git u3
cd ~/u3/Manual_VPS_API_Hibrida/deploy
```

Para actualizar después: `cd ~/u3 && git pull`.

## 2. Variables (contraseñas)

```bash
cp api.env.example api.env
cp graphql.env.example graphql.env
nano api.env        # PGPASSWORD, contraseña Mongo en MONGO_URL, JWT_SECRET
nano graphql.env    # mismo JWT_SECRET; contraseñas de graphql_service y graphql_ecommerce
chmod 600 api.env graphql.env
```

`api.env` y `graphql.env` están en `.gitignore`: nunca se suben.

## 3. Levantar

```bash
sudo docker compose up -d --build
sudo docker compose ps          # ambos deben quedar "healthy"
curl -s http://127.0.0.1:3000/health
sudo docker compose logs -f api # Ctrl+C para salir
```

## 4. Nginx (lo hace el administrador del VPS)

Ver `nginx_u3.conf`: bloques para `/api/`, `/docs/`, `/openapi.json`, `/health` y el cambio de `/graphql` a 4001.

## Comandos útiles

```bash
sudo docker compose restart api
sudo docker compose down          # detiene (NO usar -v: borraría el volumen de la bitácora alterna)
sudo docker compose up -d --build # después de git pull
```
