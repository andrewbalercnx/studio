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
[[ $(gcloud projects describe "$p" --format='value(projectNumber)') == "$num" ]] || { echo "Project number mismatch"; exit 1; }
gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$p"
gcloud iam service-accounts describe "$sa" --project="$p" >/dev/null
roles=$(gcloud projects get-iam-policy "$p" --flatten='bindings[].members' \
  --filter="bindings.members=serviceAccount:$sa" --format='value(bindings.role)' | sort -u)
[[ "$roles" == roles/datastore.viewer ]] || { echo "Check direct project roles for $sa. Expected only roles/datastore.viewer. Found: $roles"; exit 1; }
wif=(gcloud iam workload-identity-pools)
opts=(--location=global --project="$p")
if ! "${wif[@]}" describe "$pool" "${opts[@]}" >/dev/null 2>&1; then
  "${wif[@]}" create "$pool" "${opts[@]}" --display-name='StoryPic diagnostic workflow'
fi
opts+=(--workload-identity-pool="$pool")
providers=$("${wif[@]}" providers list "${opts[@]}" --format='value(name)')
if [[ -z "$providers" ]]; then
  "${wif[@]}" providers create-oidc github "${opts[@]}" \
    --issuer-uri=https://token.actions.githubusercontent.com \
    --attribute-mapping="google.subject=assertion.repository_id" \
    --attribute-condition="$condition"
else
  [[ "$providers" == "projects/$num/locations/global/workloadIdentityPools/$pool/providers/github" ]] || { echo "Unexpected provider in dedicated pool"; exit 1; }
  cfg=$("${wif[@]}" providers describe github "${opts[@]}" --format=json)
  jq -e --arg c "$condition" '.attributeCondition==$c and .attributeMapping=={"google.subject":"assertion.repository_id"} and .oidc.issuerUri=="https://token.actions.githubusercontent.com" and ((.oidc.allowedAudiences // [])|length==0)' <<<"$cfg" >/dev/null || { echo "Unexpected trust configuration"; exit 1; }
fi
gcloud iam service-accounts add-iam-policy-binding "$sa" --project="$p" \
  --role=roles/iam.workloadIdentityUser --condition=None \
  --member="principal://iam.googleapis.com/projects/$num/locations/global/workloadIdentityPools/$pool/subject/$repo" >/dev/null
echo 'D1 federation configured. Allow five minutes for IAM propagation.'
