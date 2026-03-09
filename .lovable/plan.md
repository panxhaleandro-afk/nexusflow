

# Plan : Ajouter les mentions légales et conditions de paiement sur la facture PDF

## Objectif
Ajouter un bloc de mentions légales obligatoires belges entre les notes et le footer, incluant les conditions de paiement et les pénalités de retard.

## Modifications

### Fichier : `src/lib/generateInvoicePdf.ts`

Après le bloc "NOTES" (ligne ~390) et avant le "FOOTER" (ligne ~392), insérer une section **"CONDITIONS & MENTIONS LÉGALES"** :

**Contenu du bloc** (texte en petit, 7pt, couleur slate) :
- **Conditions de paiement** : "Paiement à 30 jours à compter de la date de facture, sauf mention contraire."
- **Pénalités de retard** : "En cas de retard de paiement, un intérêt de retard de 10% par an sera appliqué de plein droit, conformément à la loi du 2 août 2002 concernant la lutte contre le retard de paiement dans les transactions commerciales."
- **Indemnité forfaitaire** : "Toute somme impayée à l'échéance sera majorée d'une indemnité forfaitaire de 10% avec un minimum de 40,00 €."
- **Mention TVA** : "TVA belge — Assujetti soumis au régime normal."
- **Mention ITAA** (si applicable) : "Membre de l'ITAA — Institut des conseillers fiscaux et des experts-comptables."

**Rendu visuel** : texte compact en 6.5-7pt, séparé par une fine ligne horizontale, avant le footer coloré. Gestion automatique du saut de page si l'espace restant est insuffisant.

### Aucun changement de base de données requis

Les mentions sont statiques/standard pour la pratique belge. Pas besoin de champs supplémentaires.

