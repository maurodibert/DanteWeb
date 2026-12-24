#!/bin/zsh
# paypal-live.sh — pasa el PayPal de producción (Vercel) de sandbox a la cuenta real de Dante.
# Uso: copiar el Secret de la app «Dante Music Shop Live» (developer.paypal.com → Live)
#      y correr:  zsh scripts/paypal-live.sh
# El Secret se lee del portapapeles, se prueba contra PayPal y recién ahí se carga en Vercel.
# No se imprime en ningún lado y el portapapeles queda vacío al final.
set -e
cd "$(dirname "$0")/.."

CLIENT_ID="AQqGZ9e_7PyiUUMI9VuSHW-LRvbVyPDrpblwowMkhBEFy3jWZHk7KwqB_YPA8J2TOAs3qURB7uX7wBzm"
BASE="https://api-m.paypal.com"
SECRET="$(pbpaste | tr -d '[:space:]')"

if [[ ${#SECRET} -lt 40 ]]; then
  echo "✗ En el portapapeles no hay un Secret (copialo con el botón de copiar de PayPal)."; exit 1
fi

CODE=$(curl -s -o /dev/null -w '%{http_code}' -u "$CLIENT_ID:$SECRET" \
  -d grant_type=client_credentials "$BASE/v1/oauth2/token")
if [[ "$CODE" != "200" ]]; then
  echo "✗ PayPal rechazó el Secret (HTTP $CODE). No cambié nada en Vercel."; exit 1
fi
echo "✓ PayPal live acepta las credenciales."

for NAME in NEXT_PUBLIC_PAYPAL_CLIENT_ID PAYPAL_CLIENT_SECRET PAYPAL_API_BASE; do
  vercel env rm "$NAME" production -y >/dev/null 2>&1 || true
done
printf '%s' "$CLIENT_ID" | vercel env add NEXT_PUBLIC_PAYPAL_CLIENT_ID production >/dev/null
printf '%s' "$SECRET"    | vercel env add PAYPAL_CLIENT_SECRET production >/dev/null
printf '%s' "$BASE"      | vercel env add PAYPAL_API_BASE production >/dev/null
printf '' | pbcopy
echo "✓ Vercel producción con PayPal live. Portapapeles vaciado. Falta volver a publicar."
