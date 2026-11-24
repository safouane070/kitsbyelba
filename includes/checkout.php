<?php /* Bestelvenster (#mbg) + bevestigingsscherm (#cscreen): één bron voor index, shop en productpagina.
   Logica: js/checkout.js. Stijl: css/cart-shared.css (venster) + css/checkout-confirm.css (bevestiging). */ ?>
<div class="mbg" id="mbg">
  <div class="modal kbe-checkout" role="dialog" aria-modal="true" aria-labelledby="mtitleOrder">
    <div class="mhead">
      <h2 class="mtitle" id="mtitleOrder">Je bestelling</h2>
      <button type="button" class="xbtn" onclick="closeModal()" aria-label="Bestelvenster sluiten">✕</button>
    </div>
        <div class="mbody">
      <form class="checkout-layout" id="kbeCheckoutForm" novalidate onsubmit="event.preventDefault();placeOrder()">
        <div class="checkout-fields">
          <p class="checkout-intro">Vul je gegevens in. Je betaalt daarna met een Tikkie.</p>
          <fieldset class="checkout-group">
            <legend>Contact</legend>
            <div class="fg"><label class="flabel" for="fName">Volledige naam</label><input class="finput" id="fName" autocomplete="name" maxlength="120" required aria-describedby="fNameError"><span class="checkout-field-error" id="fNameError" hidden></span></div>
            <div class="checkout-field-pair">
              <div class="fg"><label class="flabel" for="fEmail">E-mail</label><input class="finput" id="fEmail" type="email" autocomplete="email" maxlength="254" placeholder="jij@voorbeeld.nl" required aria-describedby="fEmailError"><span class="checkout-field-error" id="fEmailError" hidden></span></div>
              <div class="fg"><label class="flabel" for="fPhone">WhatsApp-nummer</label><input class="finput" id="fPhone" type="tel" autocomplete="tel" maxlength="30" placeholder="06 12345678" required aria-describedby="fPhoneHint fPhoneError"><p class="checkout-field-hint" id="fPhoneHint">Hierop sturen we je betaalverzoek (Tikkie) en updates over je bestelling.</p><span class="checkout-field-error" id="fPhoneError" hidden></span></div>
            </div>
          </fieldset>
          <fieldset class="checkout-group">
            <legend>Bezorgadres</legend>
            <div class="fg"><label class="flabel" for="fCountry">Land</label><select class="fselect" id="fCountry" autocomplete="country"><option value="nl">Nederland</option><option value="be">België</option><option value="de">Duitsland</option><option value="fr">Frankrijk</option></select></div>
            <div class="fg"><label class="flabel" for="fStreet">Straat en huisnummer</label><input class="finput" id="fStreet" autocomplete="street-address" maxlength="200" placeholder="Bijvoorbeeld Kerkstraat 12" required aria-describedby="fStreetError"><span class="checkout-field-error" id="fStreetError" hidden></span></div>
            <div class="checkout-address-pair">
              <div class="fg"><label class="flabel" for="fZip">Postcode</label><input class="finput" id="fZip" autocomplete="postal-code" maxlength="20" placeholder="1234 AB" required aria-describedby="fZipError"><span class="checkout-field-error" id="fZipError" hidden></span></div>
              <div class="fg"><label class="flabel" for="fCity">Plaats</label><input class="finput" id="fCity" autocomplete="address-level2" maxlength="100" placeholder="Amsterdam" required aria-describedby="fCityError"><span class="checkout-field-error" id="fCityError" hidden></span></div>
            </div>
            <p class="fzip-hint" id="fZipHint">Controleer je postcode en plaats voor verzending.</p>
          </fieldset>
          <details class="checkout-optional"><summary>Bezorgwens toevoegen</summary><div class="fg"><label class="flabel" for="fNotes">Opmerking <span class="opt">(optioneel)</span></label><input class="finput" id="fNotes" placeholder="Bijvoorbeeld een bezorgwens"></div></details>
          <div class="hp-trap" aria-hidden="true"><label for="checkoutHpWebsite">Website</label><input type="text" id="checkoutHpWebsite" name="website" tabindex="-1" autocomplete="off" value=""></div>
        </div>
        <aside class="checkout-summary" aria-label="Jouw bestelling"><div class="mrecap" id="mrecap"></div>
        <div class="checkout-confirm">
          <p class="checkout-error-summary" id="checkoutError" role="alert" hidden></p>
          <button type="submit" class="msub" id="msub">Verstuur naar WhatsApp</button>
          <p class="checkout-payment-note">Je verstuurt je bestelling via WhatsApp. Daarna ontvang je een Tikkie, meestal binnen 24 uur.</p><p class="checkout-return-note">Retourneren is niet mogelijk, behalve als wij een fout maken. <a href="faq.php">Lees de voorwaarden in de FAQ</a>.</p>
        </div>
        </aside>
      </form>
    </div>
  </div>
</div>

<!-- CONFIRM SCREEN -->
<div class="cscreen" id="cscreen">

  <!-- top nav -->
  <div class="cscreen-nav">
    <span class="cscreen-logo">KitsByElbaa</span>
    <button type="button" class="cscreen-back" onclick="backShop()">← Verder winkelen</button>
  </div>

  <!-- two-column body -->
  <div class="cscreen-body">

    <!-- LEFT: success + steps -->
    <div class="cscreen-left">
      <div class="ccheck" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></div>
      <h2 class="ctitle">Bijna klaar!<br><em>nog 1 stap</em></h2>
      <p class="csub" id="csub">We hebben WhatsApp geopend met je bestelling. <strong>Verstuur het bericht</strong> om te bestellen — daarna krijg je een Tikkie. Je bestelling is pas definitief na betaling.</p>

      <a class="wa-confirm-btn" id="waConfirmBtn" href="#" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
        Open WhatsApp
      </a>
      <button type="button" class="wa-sent-btn" id="waSentBtn" onclick="confirmOrderSent()">Ik heb mijn bestelling verstuurd ✓</button>
      <p class="wa-sent-done" id="waSentDone" hidden>Bedankt! We verwerken je bestelling en sturen je een Tikkie.</p>

      <div class="steps">
        <div class="step">
          <div class="step-i" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.6-4.8A8.5 8.5 0 1 1 21 11.5z"/></svg></div>
          <div class="step-text">
            <span class="step-l">Verstuur je bestelling</span>
            <span class="step-d">Stuur het WhatsApp-bericht dat we openden</span>
          </div>
        </div>
        <div class="step">
          <div class="step-i" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></div>
          <div class="step-text">
            <span class="step-l">Snelle bevestiging</span>
            <span class="step-d">We appen je terug om te bevestigen</span>
          </div>
        </div>
        <div class="step">
          <div class="step-i" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/></svg></div>
          <div class="step-text">
            <span class="step-l">Tikkie via WhatsApp</span>
            <span class="step-d">Betaal eenvoudig via de link</span>
          </div>
        </div>
        <div class="step">
          <div class="step-i" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m21 8-9-5-9 5v8l9 5 9-5z"/><path d="M3.3 7 12 12l8.7-5"/><path d="M12 22V12"/></svg></div>
          <div class="step-text">
            <span class="step-l">Op voorraad 1–2 werkdagen · Nabestelling 7–12 werkdagen</span>
            <span class="step-d">Verzonden met PostNL</span>
          </div>
        </div>
      </div>
    </div>

    <!-- RIGHT: order summary card -->
    <div class="cscreen-right">
      <div class="ccard">
        <div class="ccard-head">
          <div class="cord-lbl">Bestelreferentie</div>
          <div class="cord-id" id="cord-id-val">#KD-000000</div>
        </div>
        <div class="ccard-body" id="ccard"></div>
        <div class="cord-total" id="cord-total-row">
          <span>Totaal</span><span>€0,00</span>
        </div>
      </div>
    </div>

  </div><!-- /cscreen-body -->
</div>
