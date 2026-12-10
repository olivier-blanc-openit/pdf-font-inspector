# pdf-font-inspector

Outil web qui inventorie les polices d'un PDF et la façon dont chacune y est stockée (incorporée ou non, sous-ensemble, Type 3, droits d'incorporation, copyright). Tout se passe dans le navigateur : le PDF n'est envoyé nulle part.

État : à construire. Licence libre à choisir. Déploiement prévu sur GitHub Pages.

`reference/polices_pdf.py` : premier script d'analyse (Python, sans dépendance, sur un PDF décompressé par `qpdf --qdf`), qui a servi à vérifier des documents le 10.12.2026. Il sert de référence pour les résultats attendus.
