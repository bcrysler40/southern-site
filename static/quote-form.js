(function () {
  function cookie(name) {
    var m = document.cookie.match("(^|;)\\s*" + name + "\\s*=\\s*([^;]+)");
    return m ? m.pop() : "";
  }
  function digits(value) {
    return String(value || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  }
  function validPhone(value) {
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits(value));
  }
  function showError(form, message) {
    var box = form.querySelector(".qf-error");
    if (!box) return;
    box.hidden = !message;
    box.textContent = message || "";
  }
  function setReverse(form) {
    var reason = form.querySelector("[name=reason_for_inquiry]");
    var on = reason && reason.value === "Reverse Mortgage";
    form.querySelectorAll("[data-reverse]").forEach(function (row) {
      row.hidden = !on;
      row.querySelectorAll("input").forEach(function (input) {
        input.required = on;
        if (!on) input.value = "";
      });
    });
  }
  function bind(form) {
    if (form.dataset.bound) return;
    form.dataset.bound = "1";
    var reason = form.querySelector("[name=reason_for_inquiry]");
    if (reason) reason.addEventListener("change", function () { setReverse(form); });
    setReverse(form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      showError(form, "");
      var first = form.firstname.value.trim();
      var last = form.lastname.value.trim();
      var email = form.email.value.trim();
      var phone = form.mobilephone.value.trim();
      var why = form.reason_for_inquiry.value;
      var value = form.estimated_home_value.value.trim();
      var sms = form.sms_consent.checked;
      if (!first || !last || !email || !why || !value) {
        showError(form, "Please complete all required fields.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError(form, "Please enter a valid email address.");
        return;
      }
      if (phone && !validPhone(phone)) {
        showError(form, "Please enter a valid mobile phone number.");
        return;
      }
      if (sms && !validPhone(phone)) {
        showError(form, "Enter the mobile number that should receive texts, or leave the text-message box unchecked.");
        return;
      }
      if (why === "Reverse Mortgage") {
        if (!form.current_loan_balance.value.trim() || !form.address.value.trim() || !form.city_and_state.value.trim() || !form.zip.value.trim()) {
          showError(form, "Please complete the reverse mortgage fields.");
          return;
        }
      }
      if (!form.process_consent.checked) {
        showError(form, "Please agree to allow Luminate Bank to store and process your personal data.");
        return;
      }
      var btn = form.querySelector("[type=submit]");
      if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
      fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstname: first,
          lastname: last,
          email: email,
          mobilephone: phone,
          reason_for_inquiry: why,
          estimated_home_value: value,
          current_loan_balance: form.current_loan_balance ? form.current_loan_balance.value.trim() : "",
          address: form.address ? form.address.value.trim() : "",
          city_and_state: form.city_and_state ? form.city_and_state.value.trim() : "",
          zip: form.zip ? form.zip.value.trim() : "",
          process_consent: form.process_consent.checked,
          communications_consent: form.communications_consent.checked,
          sms_consent: sms,
          website: form.website ? form.website.value : "",
          pageUri: location.href,
          pageName: document.title,
          hutk: cookie("hubspotutk")
        })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok && j && j.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error((res.j && res.j.error) || "send failed");
          var card = form.closest(".quote-card") || form.parentNode;
          var thanks = card.querySelector(".qf-thanks");
          form.hidden = true;
          if (thanks) thanks.hidden = false;
          window.dispatchEvent(new CustomEvent("hs-form-event:on-submission:success", {
            detail: { formId: "f7c9da26-9530-4f31-92b1-4db11e576281" }
          }));
        })
        .catch(function (err) {
          showError(form, err.message || "Something went wrong sending your request. Please try again or call 352-622-1521.");
          if (btn) { btn.disabled = false; btn.textContent = "Submit"; }
        });
    });
  }
  document.querySelectorAll("form.quote-form").forEach(bind);
})();
