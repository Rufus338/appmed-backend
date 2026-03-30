# DNS Checklist pour mediqora.org (SPF / DKIM / DMARC)

Suivez ces étapes pour améliorer la délivrabilité des e‑mails envoyés depuis `@mediqora.org`.

1. SPF (Sender Policy Framework)
   - Ajoutez un enregistrement TXT pour le domaine principal (`mediqora.org`):
     - Exemple (si vous utilisez Hostinger SMTP):
       `v=spf1 include:spf.hostinger.com -all`
   - Si vous utilisez un fournisseur tiers (SendGrid, Mailgun, Postmark), ajoutez leur include.

2. DKIM (DomainKeys Identified Mail)
   - Activez DKIM dans votre fournisseur SMTP (ou via votre provider d'envoi).
   - Le provider vous donnera une paire de clés et un enregistrement TXT du type `default._domainkey.mediqora.org`.
   - Exemple: `default._domainkey IN TXT "v=DKIM1; k=rsa; p=MIIBIjANBgkq..."`

3. DMARC
   - Créez un enregistrement TXT `_dmarc.mediqora.org`.
   - Débutez en mode monitoring (p=none) :
     `v=DMARC1; p=none; rua=mailto:postmaster@mediqora.org; ruf=mailto:postmaster@mediqora.org; pct=100; sp=none; ri=86400`
   - Après validation (quelques jours), passez à `p=quarantine` puis `p=reject` si tout est correct.

4. Vérifications et tests
   - Utilisez des outils en ligne : MXToolbox, Mail-Tester, dmarcian pour vérifier l’état des enregistrements.
   - Envoyez des e‑mails de test à Mail-Tester et vérifiez l’authentification SPF/DKIM/DMARC.

5. Conseils pratiques
   - Utilisez un fournisseur transactionnel (Mailgun, SendGrid, Postmark) pour une meilleure délivrabilité.
   - Activez BIMI si vous voulez afficher le logo (optionnel, nécessite DMARC en `quarantine` ou `reject`).

---

Document généré automatiquement par l’audit de préparation au déploiement.
