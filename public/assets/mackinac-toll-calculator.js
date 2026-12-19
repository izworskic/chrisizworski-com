(function () {
  "use strict";

  function byId(id) {
    return document.getElementById(id);
  }

  function clampInteger(value, minimum, maximum, fallback) {
    var parsed = Math.round(Number(value));
    if (!Number.isFinite(parsed)) parsed = fallback;
    return Math.min(maximum, Math.max(minimum, parsed));
  }

  function calculateToll(vehicleClass, leadAxles, towedAxles, motorhomeTowingAuto) {
    var lead = clampInteger(leadAxles, 2, 12, 2);
    var towed = clampInteger(towedAxles, 0, 12, 0);
    var isOther = vehicleClass === "other";
    var leadRate = isOther ? 5 : 2;
    var towedRate = isOther && motorhomeTowingAuto && towed > 0 ? 2 : leadRate;
    return {
      total: lead * leadRate + towed * towedRate,
      leadAxles: lead,
      towedAxles: towed,
      leadRate: leadRate,
      towedRate: towedRate,
      exceptionApplied: isOther && motorhomeTowingAuto && towed > 0,
    };
  }

  // The Authority publishes a 2.3% credit/debit fee. Round each crossing
  // independently to cents; actual transaction rounding may differ.
  function paymentComparison(total, vehicleClass, leadAxles, towedAxles) {
    if (!Number.isInteger(total) || total <= 0) return null;
    var cents = total * 100;
    var fee = Math.round(cents * 23 / 1000);
    return {
      cardOneCents: cents + fee,
      cardReturnCents: 2 * (cents + fee),
      macPassCandidate: vehicleClass === "passenger" && leadAxles === 2 && towedAxles === 0,
      qualifyingMacPassReturnCents: cents
    };
  }

  var shareKeys = ["vehicle", "lead", "towed", "motorhome"];
  var shareUrl = "";
  var shareRevision = 0;

  function readShareSetup(query) {
    var params = new URLSearchParams(query);
    if (!shareKeys.every(function (key) { return params.getAll(key).length === 1; })) return null;
    var vehicle = params.get("vehicle");
    var lead = params.get("lead");
    var towed = params.get("towed");
    var motorhome = params.get("motorhome");
    if ((vehicle !== "passenger" && vehicle !== "other") ||
        !/^(?:[2-9]|1[0-2])$/.test(lead) || !/^(?:[0-9]|1[0-2])$/.test(towed) ||
        !/^[01]$/.test(motorhome) ||
        (motorhome === "1" && (vehicle !== "other" || towed === "0"))) return null;
    return {vehicle:vehicle, lead:lead, towed:towed, motorhome:motorhome === "1"};
  }

  function buildShareUrl(vehicle, lead, towed, motorhome) {
    var url = new URL("https://chrisizworski.com/mackinac-bridge-tolls/");
    url.searchParams.set("vehicle", vehicle);
    url.searchParams.set("lead", lead);
    url.searchParams.set("towed", towed);
    url.searchParams.set("motorhome", motorhome ? "1" : "0");
    return url.href;
  }

  function updateShareState(url) {
    byId("tollShareButton").disabled = !url;
    if (shareUrl === url) return;
    shareUrl = url;
    shareRevision += 1;
    byId("tollShareUrl").value = "";
    byId("tollShareResult").hidden = true;
    byId("tollShareStatus").textContent = "";
  }

  function shareSetup() {
    if (!shareUrl) return;
    var url = shareUrl;
    var revision = shareRevision;
    var status = byId("tollShareStatus");
    byId("tollShareUrl").value = url;
    byId("tollShareResult").hidden = false;
    status.textContent = "Trip link ready. Select it to copy.";
    if (typeof navigator === "undefined" || !navigator.clipboard || !navigator.clipboard.writeText) return;
    try {
      navigator.clipboard.writeText(url).then(function () {
        if (revision === shareRevision) status.textContent = "Trip link copied.";
      }, function () { /* The visible link remains available for manual copy. */ });
    } catch (error) {
      // Browser policy can deny clipboard access. The visible link is still usable.
    }
  }

  function restoreShareSetup(inputs, query) {
    var params = new URLSearchParams(query);
    if (!shareKeys.some(function (key) { return params.has(key); })) return;
    var setup = readShareSetup(params);
    var notice = byId("tollRestoredSetup");
    var cls = inputs[0], lead = inputs[1], towed = inputs[2], motorhome = inputs[3];
    var defaultOption = Array.prototype.find.call(cls.options, function (option) { return option.defaultSelected; }) || cls.options[0];
    var pristine = cls.value === defaultOption.value && lead.value === lead.defaultValue &&
      towed.value === towed.defaultValue && motorhome.checked === motorhome.defaultChecked;
    if (setup && pristine) {
      cls.value = setup.vehicle;
      lead.value = setup.lead;
      towed.value = setup.towed;
      motorhome.checked = setup.motorhome;
      notice.textContent = "Trip setup loaded. Fares are recalculated using the rates shown here.";
    } else {
      notice.textContent = setup ? "Your existing vehicle setup was kept." : "That trip link could not be loaded. Check the vehicle setup below.";
    }
    notice.hidden = false;
  }

  function render() {
    var classInput = byId("guideTollClass");
    var leadInput = byId("guideLeadAxles");
    var towedInput = byId("guideTowedAxles");
    var exceptionInput = byId("guideMotorhomeAuto");
    if (!classInput || !leadInput || !towedInput || !exceptionInput) return;

    var hint = byId("tollInputHint");
    function validCount(input) {
      var valid = input.value !== "" && input.validity.valid && Number.isInteger(input.valueAsNumber);
      if (valid) input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
      return valid;
    }
    var leadValid = validCount(leadInput);
    var towedValid = validCount(towedInput);
    if (hint) hint.hidden = leadValid && towedValid;
    var resetException = classInput.value !== "other" || (towedValid && towedInput.valueAsNumber === 0);
    exceptionInput.disabled = resetException || !towedValid;
    if (resetException) exceptionInput.checked = false;
    if (!leadValid || !towedValid) {
      updateShareState("");
      ["guideTollTotal", "guideRoundTripTotal", "guideCardOne", "guideCardReturn"].forEach(function (id) {
        var output = byId(id);
        if (output) output.textContent = "—";
      });
      byId("guideTollFormula").textContent = "Enter valid axle counts for an estimate.";
      var macPass = byId("guideMacPassExample");
      if (macPass) macPass.textContent = "Enter valid axle counts to check this trip.";
      return;
    }

    var result = calculateToll(classInput.value, leadInput.value, towedInput.value, exceptionInput.checked);
    updateShareState(buildShareUrl(classInput.value, result.leadAxles, result.towedAxles, result.exceptionApplied));
    byId("guideTollTotal").textContent = "$" + result.total.toFixed(2);
    var standardReturn = byId("guideRoundTripTotal");
    if (standardReturn) standardReturn.textContent = "$" + (2 * result.total).toFixed(2);
    var formula = result.leadAxles + " lead axles × $" + result.leadRate.toFixed(2);
    if (result.towedAxles) {
      formula += " + " + result.towedAxles + " towed axles × $" + result.towedRate.toFixed(2);
    }
    if (result.exceptionApplied) formula += " • motorhome/auto exception";
    byId("guideTollFormula").textContent = formula;
    var payment = paymentComparison(result.total, classInput.value, result.leadAxles, result.towedAxles);
    if (payment && byId("guideCardOne")) {
      byId("guideCardOne").textContent = "$" + (payment.cardOneCents / 100).toFixed(2);
      byId("guideCardReturn").textContent = "$" + (payment.cardReturnCents / 100).toFixed(2);
      byId("guideMacPassExample").textContent = payment.macPassCandidate
        ? "If your existing MacPass account, vehicle and return trip qualify: $" + (payment.qualifyingMacPassReturnCents / 100).toFixed(2) + " for both crossings."
        : "This configuration does not qualify for the two-axle passenger vehicle return discount. Budget the standard two-crossing fare.";
    }
  }

  function init() {
    var fields = byId("tollFields");
    var fallback = byId("tollStaticFallback");
    var inputs = ["guideTollClass", "guideLeadAxles", "guideTowedAxles", "guideMotorhomeAuto"].map(byId);
    var share = byId("tollShare");
    var button = byId("tollShareButton");
    if (!fields || !fallback || !share || !button || inputs.some(function (input) { return !input; })) return;
    inputs.forEach(function (input) {
      input.addEventListener("input", render);
      input.addEventListener("change", render);
    });

    // A disabled fieldset suppresses native validity checks until enabled.
    // Keep it hidden until successful setup, and fail back to the static answer.
    fields.disabled = false;
    try {
      restoreShareSetup(inputs, window.location.search);
      render();
    } catch (error) {
      fields.disabled = true;
      throw error;
    }
    button.addEventListener("click", shareSetup);
    byId("tollTicketHeading").textContent = "Your Mackinac crossing";
    fallback.hidden = true;
    fields.hidden = false;
    share.hidden = false;
  }

  // Reuse the bridge authority calculations without mounting another calculator.
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { calculateToll: calculateToll, paymentComparison: paymentComparison };
    return;
  }
  if (byId("ferry-form")) {
    window.MackinacBridgeCosts = { calculateToll: calculateToll, paymentComparison: paymentComparison };
    return;
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
