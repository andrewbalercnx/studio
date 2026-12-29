# D1 · Book diagnostics

Only the GitHub owner can dispatch storypic-diagnostics.yml on main. Use a fresh run, since retries are excluded. No production reads on push or pull request.

1. Verify the dedicated service account has only Cloud Datastore Viewer, including inherited permissions. The viewer role can read the entire database. The script enforces pilot ownership, and bypasses Firestore client rules via IAM. Protect main and review changes to the workflow and scripts before merging.
2. In Google Cloud Shell review and run setup.sh with bash. It enables IAM, IAM Credentials and STS APIs, checks the account and creates a dedicated workload identity pool and provider. Never add another provider to this pool. The principal is bound on this one service account only.
3. Set the GitHub Actions repository secret STORYPIC_DIAGNOSTIC_BOOK to the target book document ID. No Google keys. Wait five minutes after the binding, then run gh workflow run storypic-diagnostics.yml --ref main from the owner account.
4. Download encrypted-report with gh run download RUN_ID -n encrypted-report into an empty private directory. Run openssl cms -decrypt -binary -inform DER -in report.cms -inkey ~/.config/storypic/report.key. Only accept the output on exit code zero. Artifacts expire after one day. Run metadata is public. The workspace stores only the local decryption key outside the checkout. If it is lost, generate a new RSA certificate and matching private key locally, replace recipient.pem through review and rerun. Never commit the private key.
5. Turn rows show index, matched terms and added cast positions. Cast positions refer to the original zero-based story cast array. Physical rows show physical page, manuscript page, first repeated mapping, first repeated art URL and whether art exists. Repetition counts are overlapping 12-word windows. These are clues, not proof of narrative duplication or image content.

To stop access immediately disable the workflow and disable the provider with
`gcloud iam workload-identity-pools providers update-oidc github --location=global --workload-identity-pool=storypic-d1 --project=studio-6508342045-13669 --disabled`.
Remove the workloadIdentityUser binding from the service account and delete the target secret for permanent removal. Previously issued tokens may remain valid until expiry.

Run python3 -B scripts/diagnostics/test_report.py locally with synthetic data.
