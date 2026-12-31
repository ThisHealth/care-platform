# Privacy notes for reviewers (not a compliance statement)
In place: AI consent with history and withdrawal; patient data download; chat and reading erasure with account deactivation (clinical notes and invoices are kept); optional chat retention period; field encryption of history, notes, chats, AI suggestions, sign-in secrets and queued email.
Not encrypted by the app: names, emails, birth dates, appointment reasons, readings, uploaded knowledge text, invoices. Rely on disk encryption.
Sent to third parties when configured: chat text and patient context to the AI provider; chat and document text to the embedding provider; email addresses to the email provider; subscription amounts to Razorpay.
To settle for DPDP: notice wording, lawful basis, consent for processing beyond AI, children's data, correction and grievance handling, breach notification, processor contracts, cross-border transfer, retention periods for medical records.
ABDM: nothing implemented. It would need ABHA linking, consent manager integration, FHIR records and sandbox certification.

Audit: sign-in failures, refused requests (403/404) by signed-in users, changes, and views of patient, invoice, appointment, document, user, email and audit lists. Entries hold IDs, not record contents, and are not tamper-proof. Erasure removes chats and readings from the live database only; existing backups still contain them until they expire.

## Backup retention and erasure (procedure to adopt)
Keep daily backups 35 days and delete older folders, for example `find /var/backups/care -mindepth 1 -maxdepth 1 -mtime +35 -exec rm -rf {} +`, applied to off-site copies too. The app does not do this itself. Backups made after an erasure do not contain the erased chats, readings or suggestions (tested); older ones do until deleted. Keep a list of erasures (audit log) and repeat them after restoring an older backup. Clinical notes, including approved AI suggestions, appointments, milestones, notifications and invoices are retained.
