# Hostinger-publicatie — 27 november 2026

Doel: `https://kitsbyelbaa.nl`, bestaande PHP/HTML-website op Hostinger.

Tien bronbestanden zijn via de bestaande Hostinger-API-koppeling gepubliceerd. Vooraf is de live broninhoud opgeslagen, de wijziging vergeleken en gecontroleerd dat er sinds de backup geen andere wijzigingen live waren gedaan. Na elke upload is de remote SHA-256 met het lokale bestand vergeleken: **10/10 gelijk**.

Gepubliceerd:

```text
css/footer.css
css/pages-shared.css
css/shop.css
css/product.css
js/home.js
js/shop-core.js
product.php
shop.html
account.php
index.html
```

Dit bevat zowel de eerder lokale contrast-/label-/ID-correcties als de nieuwe fixes voor zoekresultaten bij langzaam laden, wishlistverwijdering en de mobiele filterlade, inclusief Safari-focusherstel. De tekstverfijningen behouden de bestaande merkstijl.

Database, klantgegevens, uploads, productieconfiguratie en beveiligingsheaders zijn niet gewijzigd. Er zijn geen echte bestellingen, berichten of e-mails verstuurd.

Backup en bestandsverificatie: `.impeccable/deploy-2026-11-27/before/`, `manifest.json` en `publication.json`. Deze bestanden bevatten geen API-authenticatiegegevens. De bestaande sleutel is uitsluitend tijdens de uitvoering uit de lokale configuratie gelezen.

Live controles:

- Backend- en HTTP-testset tegen de live basis-URL: **85 geslaagd, 0 mislukt**.
- Playwright op de live site: **76/76 geslaagd** — 19 per desktop-, Android-, iPhone- en tabletprofiel. **0 ongehanteerde JavaScript-fouten en 0 onverwachte HTTP-fouten** in de definitieve run; procesexitcode 0.
- Browserresultaten en screenshots: `.impeccable/qa-live-2026-11-27/`.
- De Playwright-run gebruikt echte live pagina’s en producten. Alleen bestelverzoeken en de externe WhatsApp-overdracht worden afgevangen. Dit is browseremulatie, geen fysieke telefoontest.

Uitvoering: `tools/deploy_hostinger_qa.py`. De upload gebruikt het gedocumenteerde Hostinger TUS-protocol en wijzigt uitsluitend de bestanden uit het gecontroleerde manifest.
