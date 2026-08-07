#!/usr/bin/env bash
# =============================================================================
# Mediqora — Cloud Run Zero-Downtime Deployment
# =============================================================================
# Usage:
#   ./scripts/deploy-cloud-run.sh              # Déploiement blue/green standard
#   ./scripts/deploy-cloud-run.sh --rollback   # Rollback instantané
#
# Prerequisites:
#   - gcloud CLI authenticated
#   - Cloud Run service name: mediqora-backend
#   - Region: europe-west9 (Paris) — adapte si besoin
# =============================================================================

set -euo pipefail

# ─── CONFIG ─────────────────────────────────────────────────
PROJECT_ID="${GCP_PROJECT_ID:-quora-med}"
REGION="${GCP_REGION:-europe-west9}"
SERVICE_NAME="${CLOUD_RUN_SERVICE:-mediqora-backend}"
IMAGE_NAME="gcr.io/${PROJECT_ID}/${SERVICE_NAME}"
HEALTH_PATH="${HEALTH_PATH:-/api/health}"
MAX_WAIT_HEALTH="${MAX_WAIT_HEALTH:-900}"  # 15 min max pour le healthcheck
HEALTH_INTERVAL="${HEALTH_INTERVAL:-10}"    # Check every 10s

# ─── HELPERS ───────────────────────────────────────────────
log()  { echo "[$(date -u '+%H:%M:%S')] $*"; }
err()  { echo "[$(date -u '+%H:%M:%S')] ❌ $*" >&2; }
ok()   { echo "[$(date -u '+%H:%M:%S')] ✅ $*"; }

get_service_url() {
  gcloud run services describe "${SERVICE_NAME}" \
    --region="${REGION}" \
    --format='value(status.url)' 2>/dev/null || echo ""
}

get_current_revision() {
  gcloud run services describe "${SERVICE_NAME}" \
    --region="${REGION}" \
    --format='value(status.latestReadyRevisionName)' 2>/dev/null || echo ""
}

get_revision_url() {
  local revision="$1"
  gcloud run revisions describe "${revision}" \
    --region="${REGION}" \
    --format='value(status.url)' 2>/dev/null || echo ""
}

# ─── HEALTH CHECK ──────────────────────────────────────────
wait_for_health() {
  local url="$1"
  local max_wait="${2:-$MAX_WAIT_HEALTH}"
  local interval="${3:-$HEALTH_INTERVAL}"
  local elapsed=0

  log "Attente du healthcheck sur ${url}${HEALTH_PATH}..."
  log "Timeout max: ${max_wait}s | Intervalle: ${interval}s"

  while [ "$elapsed" -lt "$max_wait" ]; do
    local http_code
    http_code=$(curl -s -o /dev/null -w "%{http_code}" "${url}${HEALTH_PATH}" 2>/dev/null || echo "000")

    if [ "$http_code" = "200" ]; then
      # Vérifier aussi le body pour readiness
      local body
      body=$(curl -sf "${url}${HEALTH_PATH}" 2>/dev/null || echo '{"ready":false}')
      local ready
      ready=$(echo "$body" | grep -o '"ready":[^,}]*' | grep -o '[^:]*$' | tr -d ' "')

      if [ "$ready" = "true" ]; then
        ok "Healthcheck 200 + ready=true après ${elapsed}s"
        return 0
      fi
      log "Health 200 mais ready=${ready:-false} — attente..."
    fi

    sleep "$interval"
    elapsed=$((elapsed + interval))
    log "  ... ${elapsed}s écoulés (HTTP ${http_code})"
  done

  err "Healthcheck TIMEOUT après ${max_wait}s"
  return 1
}

# ─── BLUE/GREEN DEPLOY ─────────────────────────────────────
deploy() {
  log "🔵🟢 Cloud Run Blue/Green Deployment"
  log "   Service: ${SERVICE_NAME}"
  log "   Region:  ${REGION}"
  log "   Project: ${PROJECT_ID}"

  # Step 1: Get current revision (BLUE) — this is what's serving traffic
  local current_revision
  current_revision=$(get_current_revision)
  local current_url
  current_url=$(get_service_url)

  log "----------------------------------------"
  log "BLUE (actif):   ${current_revision}"
  log "BLUE URL:       ${current_url}"
  log "----------------------------------------"

  # Step 2: Build and push Docker image
  log "Step 1/5: Build & Push Docker image..."
  local image_tag
  image_tag="${IMAGE_NAME}:$(date +%Y%m%d-%H%M%S)"

  gcloud builds submit \
    --tag="${image_tag}" \
    --project="${PROJECT_ID}" \
    --timeout=1200 \
    --quiet || {
    err "Build failed — BLUE ${current_revision} reste actif, aucun impact."
    exit 1
  }
  ok "Image pushed: ${image_tag}"

  # Step 3: Deploy new revision WITHOUT routing traffic (GREEN)
  log "Step 2/5: Deploy GREEN revision (--no-traffic)..."
  local new_revision

  gcloud run deploy "${SERVICE_NAME}" \
    --image="${image_tag}" \
    --region="${REGION}" \
    --project="${PROJECT_ID}" \
    --no-traffic \
    --tag="green" \
    --cpu=2 \
    --memory=2Gi \
    --min-instances=0 \
    --max-instances=5 \
    --concurrency=80 \
    --timeout=120 \
    --cpu-boost \
    --no-cpu-throttling \
    --set-env-vars="NODE_ENV=production,DEPLOY_TIMESTAMP=$(date +%s)" \
    --quiet || {
    err "Deploy GREEN failed — BLUE ${current_revision} reste actif."
    exit 1
  }

  # Récupérer l'URL de la nouvelle revision
  local green_url
  green_url=$(get_service_url)
  log "GREEN URL: ${green_url}"

  # Step 4: Wait for GREEN to be fully healthy
  log "Step 3/5: Attente de la readiness GREEN..."
  if ! wait_for_health "${green_url}" "${MAX_WAIT_HEALTH}" "${HEALTH_INTERVAL}"; then
    err "GREEN n'est pas devenu healthy — BLUE ${current_revision} reste actif."
    err "Rollback automatique : GREEN ne reçoit aucun trafic."
    exit 1
  fi
  ok "GREEN est healthy et prêt à recevoir du trafic."

  # Step 5: Migrate 100% traffic to GREEN
  log "Step 4/5: Migration du trafic BLUE → GREEN..."

  gcloud run services update-traffic "${SERVICE_NAME}" \
    --region="${REGION}" \
    --project="${PROJECT_ID}" \
    --to-tags=green=100 \
    --quiet || {
    err "Traffic migration failed — BLUE ${current_revision} reste actif."
    exit 1
  }

  # Step 6: Verify traffic is flowing correctly
  log "Step 5/5: Vérification trafic sur GREEN..."
  sleep 5
  if wait_for_health "${green_url}" 60 5; then
    ok "GREEN est maintenant en production (100% trafic)."
    ok "BLUE ${current_revision} est idle — prêt pour rollback si nécessaire."
  else
    err "Vérification post-migration échouée — ROLLBACK automatique..."
    rollback_to "${current_revision}"
    exit 1
  fi

  log "========================================"
  ok "DÉPLOIEMENT ZERO-DOWNTIME TERMINÉ"
  log "   Nouvelle revision: ${new_revision}"
  log "   URL:               ${green_url}"
  log "========================================"
}

# ─── ROLLBACK ──────────────────────────────────────────────
rollback_to() {
  local target_revision="${1:?'Revision cible requise'}"
  log "🔄 ROLLBACK → ${target_revision}"

  gcloud run services update-traffic "${SERVICE_NAME}" \
    --region="${REGION}" \
    --project="${PROJECT_ID}" \
    --to-revisions="${target_revision}=100" \
    --quiet

  ok "Rollback terminé — trafic restauré sur ${target_revision}"
}

rollback_last() {
  log "🔄 Rollback vers la dernière revision stable..."
  local revisions
  revisions=$(gcloud run revisions list \
    --service="${SERVICE_NAME}" \
    --region="${REGION}" \
    --format='value(name)' \
    --limit=5 2>/dev/null)

  # Prendre la 2ème (la précédente)
  local target
  target=$(echo "$revisions" | sed -n '2p')
  if [ -z "$target" ]; then
    err "Aucune revision précédente trouvée."
    exit 1
  fi
  rollback_to "${target}"
}

# ─── MAIN ──────────────────────────────────────────────────
case "${1:-deploy}" in
  deploy|blue-green)
    deploy
    ;;
  rollback)
    if [ -n "${2:-}" ]; then
      rollback_to "$2"
    else
      rollback_last
    fi
    ;;
  status)
    echo "Service:    ${SERVICE_URL}"
    echo "Revision:   $(get_current_revision)"
    echo "URL:        $(get_service_url)"
    ;;
  *)
    echo "Usage: $0 {deploy|rollback [revision]|status}"
    echo ""
    echo "  deploy           Déploiement blue/green zero-downtime"
    echo "  rollback [rev]   Rollback vers une revision (ou la dernière stable)"
    echo "  status           Affiche l'état actuel"
    ;;
esac
