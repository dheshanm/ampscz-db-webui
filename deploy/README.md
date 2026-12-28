# Deployment: pnl-ampscz-1

nginx (TLS, port 443) → `127.0.0.1:3000` → podman container, run by systemd. Sign-in goes through Authentik on `pnl-auth-1`. All commands run as root on the server.

| File here | Installed as |
|---|---|
| `ampscz-db-webui.container` | `/etc/containers/systemd/ampscz-db-webui.container` |
| `nginx.conf` | `/etc/nginx/conf.d/ampscz-db-webui.conf` |
| `step-cert-renew.conf` | `/etc/systemd/system/step-cert-renew-pnl-ampscz-1.service.d/reload-nginx.conf` |
| – | `/etc/ampscz-db-webui/env`: the settings from `.env.example`, without quotes, mode 0600 |
| – | `/etc/ampscz-db-webui/root_ca.crt`: copy of `/etc/pki/ca-trust/source/anchors/step-ca-root.crt`, mode 0644 |

## Authentik

An OAuth2/OpenID provider and an application, both `ampscz-db-webui`:

- Client type confidential, with a signing key and the default `openid`, `email` and `profile` scopes.
- Redirect URI (strict): `https://pnl-ampscz-1.partners.org/api/auth/callback/oidc`
- Discovery URL: `https://pnl-auth-1.partners.org/application/o/ampscz-db-webui/.well-known/openid-configuration`

Without a group or policy bound to the application, **every** Authentik account can sign in. To restrict access, bind a group to it; the app needs no change.

## Install

```bash
git clone https://github.com/dheshanm/ampscz-db-webui.git /opt/ampscz-db-webui
cd /opt/ampscz-db-webui

install -d -m 0700 /etc/ampscz-db-webui
install -m 0644 /etc/pki/ca-trust/source/anchors/step-ca-root.crt /etc/ampscz-db-webui/root_ca.crt
install -m 0600 .env.example /etc/ampscz-db-webui/env    # then fill it in

dnf install -y nginx
setsebool -P httpd_can_network_connect on                # let nginx reach the container
install -m 0644 deploy/nginx.conf /etc/nginx/conf.d/ampscz-db-webui.conf
install -D -m 0644 deploy/step-cert-renew.conf \
  /etc/systemd/system/step-cert-renew-pnl-ampscz-1.service.d/reload-nginx.conf
install -m 0644 deploy/ampscz-db-webui.container /etc/containers/systemd/

deploy/build.sh
systemctl daemon-reload
systemctl start ampscz-db-webui
nginx -t && systemctl enable --now nginx
firewall-cmd --permanent --add-service=http --add-service=https && firewall-cmd --reload
```

## Database

The app keeps what users write in its own schema, `webui`, and creates and updates it at the start. **The pipeline can't recreate this data, so it needs a backup**, unlike the rest of the database:

```bash
pg_dump -h pnl-postgres-1.partners.org -U pipeline -d ampscz_db -n webui -Fc -f webui-$(date +%F).dump
```

Without `WEBUI_DATABASE_URL`, it uses the account of `DATABASE_URL`, which needs `CREATE` on the database. Better is a role that can do nothing else. As a Postgres administrator:

```sql
CREATE ROLE webui_rw LOGIN PASSWORD '…';
CREATE SCHEMA IF NOT EXISTS webui AUTHORIZATION webui_rw;
-- If the app has already created the schema with another account, change the owner of the schema and its tables instead.
```

## Update

```bash
cd /opt/ampscz-db-webui && git pull && deploy/build.sh && systemctl restart ampscz-db-webui
```

## Roll back

```bash
podman images ampscz-db-webui                                              # tags are commit hashes
podman tag localhost/ampscz-db-webui:<hash> localhost/ampscz-db-webui:current
systemctl restart ampscz-db-webui
```

The tables of the `webui` schema stay as they are: migrations only add, so older versions can use them. The log then names the migrations it doesn't know.

## Troubleshooting

- "Flags, featured subjects and comments are unavailable" in the log: the `webui` schema couldn't be created or reached. The forms still work, and it tries again every half minute.
- `journalctl -u ampscz-db-webui`: the container exits at once if the sign-in settings are missing or incomplete, and names them.
- "The sign-in service can't be reached": the app couldn't load the discovery URL. It retries on the next sign-in. `unable to get local issuer certificate` in the log means `root_ca.crt` is missing or wrong.
- Sign everyone out: change `BETTER_AUTH_SECRET` and restart.
