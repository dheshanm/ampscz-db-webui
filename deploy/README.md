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

## Troubleshooting

- `journalctl -u ampscz-db-webui`: the container exits at once if the sign-in settings are missing or incomplete, and names them.
- "The sign-in service can't be reached": the app couldn't load the discovery URL. It retries on the next sign-in. `unable to get local issuer certificate` in the log means `root_ca.crt` is missing or wrong.
- Sign everyone out: change `BETTER_AUTH_SECRET` and restart.
