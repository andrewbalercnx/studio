#!/usr/bin/env bash
# Run once in Google Cloud Shell as a project IAM administrator.
set -euo pipefail
p=studio-6508342045-13669
num=682539229514
sa=storypic-diagnostics@$p.iam.gserviceaccount.com
pool=storypic-d1
repo=1105737362
ref=andrewbalercnx/studio/.github/workflows/storypic-diagnostics.yml@refs/heads/main
condition="assertion.repository_id=='$repo' && assertion.repository_owner_id=='231169130' && assertion.actor_id=='231169130' && assertion.ref=='refs/heads/main' && assertion.event_name=='workflow_dispatch' && assertion.workflow_ref=='$ref' && assertion.run_attempt=='1'"
stop() { echo "STOP: $*" >&2; exit 1; }
trap 'echo "STOP: Cloud Shell failed at line $LINENO. Check the preceding Google Cloud error." >&2' ERR
actual=$(gcloud projects describe "$p" --format='value(projectNumber)')
[[ "$actual" == "$num" ]] || stop "Project $p is number $actual, workflow expects $num"
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$p"
accounts=$(gcloud iam service-accounts list --project="$p" --format=json)
if ! jq -e --arg sa "$sa" 'any(.[]; .email==$sa)' <<<"$accounts" >/dev/null; then
  echo "Creating dedicated account $sa"
  gcloud iam service-accounts create storypic-diagnostics --project="$p" --display-name="StoryPic diagnostics" --quiet
  for delay in 2 4 8 16 30; do
    sleep "$delay"
    if gcloud iam service-accounts describe "$sa" --project="$p" >/dev/null 2>&1; then break; fi
  done
fi
account=$(gcloud iam service-accounts describe "$sa" --project="$p" --format=json)
jq -e --arg sa "$sa" '.email==$sa and .disabled!=true' <<<"$account" >/dev/null || stop "Service account disabled or address mismatch"
direct_roles() {
  jq -r --arg who "serviceAccount:$sa" '[.bindings[] | select(.members | index($who)) | .role] | unique | join(",")'
}
roles=$(gcloud projects get-iam-policy "$p" --format=json | direct_roles)
if [[ -z "$roles" ]]; then
  keys=$(gcloud iam service-accounts keys list --iam-account="$sa" --project="$p" --managed-by=user --format=json)
  jq -e 'length==0' <<<"$keys" >/dev/null || stop "Unexpected user-managed keys"
  bindings=$(gcloud iam service-accounts get-iam-policy "$sa" --project="$p" --format=json)
  jq -e '(.bindings // [])|length==0' <<<"$bindings" >/dev/null || stop "Unexpected pre-existing account bindings"
  echo "Granting Cloud Datastore Viewer to $sa"
  roles=$(gcloud projects add-iam-policy-binding "$p" --member="serviceAccount:$sa" \
    --role=roles/datastore.viewer --condition=None --format=json | direct_roles)
fi
[[ "$roles" == roles/datastore.viewer ]] || stop "Expected only roles/datastore.viewer directly assigned to $sa. Found: ${roles:-none}"
base="projects/$num/locations/global/workloadIdentityPools/$pool"
issuer=https://token.actions.githubusercontent.com
wif=(gcloud iam workload-identity-pools)
opts=(--location=global --project="$p")
prov=("${wif[@]}" providers)
flags=("${opts[@]}" --workload-identity-pool="$pool")
pools=$("${wif[@]}" list "${opts[@]}" --show-deleted --format=json)
poolcfg=$(jq -c --arg name "$base" '.[]|select(.name==$name)' <<<"$pools")
if [[ -z "$poolcfg" ]]; then
  "${wif[@]}" create "$pool" "${opts[@]}" --display-name='StoryPic diagnostic workflow'
else
  jq -e '.state=="ACTIVE" and ((.mode // "FEDERATION")=="FEDERATION")' <<<"$poolcfg" >/dev/null || stop "Pool deleted or incompatible. No pool restored."
fi
providers=$("${prov[@]}" list "${flags[@]}" --show-deleted --format=json)
trust=(--issuer-uri="$issuer" --attribute-mapping="google.subject=assertion.repository_id" --attribute-condition="$condition")
if jq -e 'length==0' <<<"$providers" >/dev/null; then
  "${prov[@]}" create-oidc github "${flags[@]}" "${trust[@]}"
else
  jq -e --arg n "$base/providers/github" --arg i "$issuer" 'length==1 and .[0].name==$n and .[0].state=="ACTIVE" and .[0].oidc.issuerUri==$i and (.[0].oidc.jwksJson // "")==""' <<<"$providers" >/dev/null || stop "Unexpected, deleted or unrelated provider in dedicated pool"
  "${prov[@]}" update-oidc github "${flags[@]}" "${trust[@]}" --no-disabled --allowed-audiences="https://iam.googleapis.com/$base/providers/github"
fi
cfg=$("${prov[@]}" describe github "${flags[@]}" --format=json)
jq -e --arg c "$condition" --arg i "$issuer" --arg n "$base/providers/github" '
  .name==$n and .state=="ACTIVE" and .disabled!=true and .attributeCondition==$c
  and .attributeMapping=={"google.subject":"assertion.repository_id"} and .oidc.issuerUri==$i
  and ((.oidc.allowedAudiences // [])==[] or .oidc.allowedAudiences==[("https://iam.googleapis.com/"+$n)])
' <<<"$cfg" >/dev/null || stop "Provider verification failed"
if jq -e '.disabled==true' <<<"${poolcfg:-null}" >/dev/null; then
  "${wif[@]}" update "$pool" "${opts[@]}" --no-disabled
fi
"${wif[@]}" describe "$pool" "${opts[@]}" --format=json | jq -e '.state=="ACTIVE" and .disabled!=true' >/dev/null || stop "Pool inactive"
principal="principal://iam.googleapis.com/$base/subject/$repo"
gcloud iam service-accounts add-iam-policy-binding "$sa" --project="$p" \
  --role=roles/iam.workloadIdentityUser --condition=None --member="$principal" --format=json |
  jq -e --arg m "$principal" 'any(.bindings[]; .role=="roles/iam.workloadIdentityUser" and .condition==null and (.members|index($m)!=null))' >/dev/null || stop "Binding verification failed"
echo "D1 READY: provider active and IAM binding verified. Allow five minutes for propagation."
