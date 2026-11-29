/* AERONEX — local deterministic assistant.
 *
 * This is not a language model. It matches a question against a small set of
 * intents and answers from the snapshot that is already on screen. If the data is
 * missing it says so. Nothing is sent to a cloud service and no API key exists in
 * this build.
 */
(function () {
  "use strict";

  var context = null;
  var messages = [];
  var storageKey = "aeronex.v1.chat";

  var SUGGESTIONS = [
    "What is the air quality like right now?",
    "Which pollutant is the main concern?",
    "When is the better time to go outside?",
    "What should I do indoors?",
    "How can I reduce my exposure today?",
    "Is it safe to exercise outdoors?"
  ];

  function loadMessages() {
    try {
      var raw = window.sessionStorage.getItem(storageKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function persistMessages() {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch (error) {
      /* session storage unavailable; the conversation stays in memory */
    }
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function addMessage(role, text, meta) {
    messages.push({
      role: role,
      text: text,
      meta: meta || "",
      time: nowTime()
    });
    if (messages.length > 40) messages = messages.slice(-40);
    persistMessages();
    renderMessages();
  }

  function renderMessages() {
    var list = document.getElementById("chatList");
    if (!list) return;
    list.replaceChildren();
    messages.forEach(function (message) {
      var row = document.createElement("div");
      row.className = "msg " + (message.role === "user" ? "msg-user" : "msg-assistant");

      if (message.role === "assistant") {
        var avatar = document.createElement("span");
        avatar.className = "msg-avatar";
        avatar.setAttribute("aria-hidden", "true");
        avatar.innerHTML = '<svg class="icon"><use href="#i-assistant"></use></svg>';
        row.appendChild(avatar);
      }

      var body = document.createElement("div");
      body.style.maxWidth = "100%";
      var bubble = document.createElement("div");
      bubble.className = "msg-bubble";
      bubble.textContent = message.text;
      body.appendChild(bubble);

      if (message.role === "assistant") {
        var meta = document.createElement("div");
        meta.className = "msg-meta";
        var metaText = document.createElement("span");
        metaText.textContent = message.time + " · " + (message.meta || "Local deterministic engine");
        meta.appendChild(metaText);
        var speak = document.createElement("button");
        speak.type = "button";
        speak.setAttribute("aria-label", "Read this answer aloud");
        speak.innerHTML = '<svg class="icon"><use href="#i-speak"></use></svg>';
        speak.addEventListener("click", function () { window.Aeronex.assistant.speak(message.text); });
        meta.appendChild(speak);
        body.appendChild(meta);
      }

      row.appendChild(body);
      list.appendChild(row);
    });
    list.scrollTop = list.scrollHeight;
  }

  function renderSuggestions() {
    var row = document.getElementById("suggestions");
    if (!row) return;
    row.replaceChildren();
    SUGGESTIONS.forEach(function (question) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip suggestion";
      chip.textContent = question;
      chip.addEventListener("click", function () {
        window.Aeronex.assistant.send(question);
      });
      row.appendChild(chip);
    });
  }

  function setContext(next) {
    context = next || null;
    var card = document.getElementById("contextCard");
    var noCard = document.getElementById("noContextCard");
    if (!card || !noCard) return;
    if (context && context.snapshot) {
      card.hidden = false;
      noCard.hidden = true;
      document.getElementById("contextText").textContent =
        context.snapshot.location.name + " · " +
        context.assessment.scaleLabel + " " +
        (context.assessment.value === null ? "—" : context.assessment.value) +
        " · " + context.freshness.headline + " · modelled data";
    } else {
      card.hidden = true;
      noCard.hidden = false;
    }
  }

  function reset() {
    messages = [];
    persistMessages();
    renderMessages();
  }

  function pm25Line(snapshot) {
    var value = snapshot.values.PM2_5;
    if (value === null || value === undefined) return "PM2.5 was not returned for this hour.";
    var comparison = value <= 15 ? "at or below the WHO 2021 24-hour guideline of 15 µg/m³" :
      "above the WHO 2021 24-hour guideline of 15 µg/m³";
    return "PM2.5 is modelled at " + Math.round(value) + " µg/m³, " + comparison + ".";
  }

  function summaryAnswer() {
    var snapshot = context.snapshot;
    var assessment = context.assessment;
    var freshness = context.freshness;
    var lines = [];
    lines.push("For " + snapshot.location.name + ", the " + assessment.scaleLabel + " is " +
      (assessment.value === null ? "unavailable" : assessment.value + " (" + assessment.categoryLabel + ")") +
      " in the current model hour.");
    lines.push(pm25Line(snapshot));
    if (assessment.dominantPollutant) {
      lines.push("The largest AERONEX breakpoint sub-index comes from " +
        window.Aeronex.engine.POLLUTANT_BY_KEY[assessment.dominantPollutant].label + ".");
    }
    lines.push("This is modelled data from Open-Meteo, not a monitoring-station reading. " + freshness.headline + ".");
    return lines.join(" ");
  }

  function pollutantAnswer() {
    var snapshot = context.snapshot;
    var assessment = context.assessment;
    var bits = [];
    if (assessment.dominantPollutant) {
      var pollutant = window.Aeronex.engine.POLLUTANT_BY_KEY[assessment.dominantPollutant];
      bits.push("The dominant pollutant by AERONEX breakpoint estimate is " + pollutant.label + ".");
      bits.push(pollutant.description);
    } else {
      bits.push("No pollutant had a usable breakpoint sub-index for this hour.");
    }
    var present = window.Aeronex.engine.POLLUTANTS.filter(function (item) {
      return snapshot.values[item.key] !== null && snapshot.values[item.key] !== undefined;
    });
    if (present.length) {
      bits.push("Values returned: " + present.map(function (item) {
        return item.label + " " + Math.round(snapshot.values[item.key]) + " " + item.unit;
      }).join(", ") + ".");
    }
    var missing = window.Aeronex.engine.POLLUTANTS.filter(function (item) {
      return snapshot.values[item.key] === null || snapshot.values[item.key] === undefined;
    });
    if (missing.length) {
      bits.push("Missing this hour: " + missing.map(function (item) { return item.label; }).join(", ") +
        ". Missing values are not treated as zero.");
    }
    bits.push("NH₃ is not provided by Open-Meteo, so a CPCB AQI cannot be calculated.");
    return bits.join(" ");
  }

  function windowAnswer() {
    var recommendation = context.recommendation;
    if (!recommendation || !recommendation.windows.length) {
      return "No outdoor window stands out in the next 24 hours. That usually means every modelled hour carries a higher-exposure signal. " +
        "A shorter, less intense session outdoors is the lower-exposure choice, and indoor activity is reasonable.";
    }
    var best = recommendation.bestWindow;
    var bits = [recommendation.summary];
    bits.push("The best-scoring stretch is " + best.headline + " with a relative score of " + best.score + "/100.");
    if (best.avgUsAqi !== null) bits.push("Modelled US AQI in that window averages " + best.avgUsAqi + ".");
    if (best.cautions.length) bits.push(best.cautions.join(" "));
    bits.push("These are relative rankings, not a safety guarantee.");
    return bits.join(" ");
  }

  function indoorAnswer() {
    var indoor = context.indoor;
    if (!indoor || !indoor.items.length) {
      return "I do not have enough outdoor data to tailor indoor suggestions. General guidance: ventilate while cooking, damp-wipe rather than dry sweep, and avoid unvented combustion indoors.";
    }
    var top = indoor.items.slice(0, 3).map(function (item) {
      return item.title + ". " + item.body;
    });
    return top.join(" ") + " " + indoor.disclaimer;
  }

  function exposureAnswer() {
    var snapshot = context.snapshot;
    var assessment = context.assessment;
    var bits = [];
    bits.push("The practical lever is time and intensity outdoors, not a single number.");
    if (assessment.value !== null && assessment.value > 100) {
      bits.push("With the modelled index above 100, shift vigorous activity indoors or to the lowest-scoring-exposure hour.");
    } else if (assessment.value !== null && assessment.value > 50) {
      bits.push("With the modelled index above 50, consider shortening prolonged or intense outdoor sessions.");
    } else {
      bits.push("The modelled index is relatively low, so normal activity is reasonable for most people.");
    }
    bits.push("Keep windows closed during elevated particle periods, run a HEPA purifier in the room you use most, and ventilate when outdoor PM2.5 falls.");
    bits.push("A well-fitted mask can reduce particle exposure in smoky conditions, but it is not a substitute for reducing time outdoors.");
    if (snapshot.values.PM2_5 !== null && snapshot.values.PM2_5 !== undefined) bits.push(pm25Line(snapshot));
    return bits.join(" ");
  }

  function exerciseAnswer() {
    var assessment = context.assessment;
    var recommendation = context.recommendation;
    var profile = context.profile;
    var bits = [];
    if (assessment.value === null) {
      return "I cannot judge exercise conditions without a usable air-quality index for this location. Open Home while online first.";
    }
    if (assessment.value <= 50) {
      bits.push("The modelled index is in the Good band, so outdoor exercise is reasonable for most people.");
    } else if (assessment.value <= 100) {
      bits.push("The modelled index is Moderate. Most people can exercise outdoors; sensitive individuals may prefer a shorter or easier session.");
    } else if (assessment.value <= 150) {
      bits.push("The modelled index is Unhealthy for sensitive groups. Reduce prolonged or intense outdoor exertion.");
    } else {
      bits.push("The modelled index is in an unhealthy band. Move vigorous exercise indoors or postpone it.");
    }
    if (recommendation && recommendation.bestWindow) {
      bits.push("The relatively better window is " + recommendation.bestWindow.headline + ".");
    }
    if (profile && (profile.hasChildren || profile.hasOlderAdults || (profile.sensitivities && profile.sensitivities.length))) {
      bits.push("Your household profile includes self-reported sensitivity, so use a shorter session and stop if symptoms appear.");
    }
    bits.push("This is general information, not medical advice.");
    return bits.join(" ");
  }

  function profileAnswer() {
    var profile = context.profile;
    if (!profile) {
      return "No family profile is set. You can add one from the family button; it stays in this browser and only adjusts explanations and relative scoring.";
    }
    var traits = [];
    if (profile.hasChildren) traits.push("children");
    if (profile.hasOlderAdults) traits.push("older adults");
    if (profile.sensitivities && profile.sensitivities.length) traits.push(profile.sensitivities.length + " self-reported sensitivity flag(s)");
    if (profile.outdoorWork) traits.push("outdoor work");
    return "The active profile is " + profile.name + " with a household size of " + profile.householdSize +
      (traits.length ? ", including " + traits.join(", ") : "") +
      ". AERONEX uses this only to adjust relative planning scores and wording. It is not a diagnosis and it never leaves this device.";
  }

  function helpAnswer() {
    return "I can explain the current modelled air quality, name the dominant pollutant, suggest a relatively better outdoor window, " +
      "summarise indoor guidance, and describe how to reduce exposure. I answer only from the snapshot loaded on this device. " +
      "I do not call a cloud model, I do not give medical advice, and I will say when data is missing.";
  }

  function matchIntent(text) {
    var lower = text.toLowerCase();
    if (/(indoor|inside|home|purifier|ventilat|filter)/.test(lower)) return "indoor";
    if (/(exercise|run|running|jog|workout|gym|cycle|cycling)/.test(lower)) return "exercise";
    if (/(window|when|time|outside|outdoor|go out|walk)/.test(lower)) return "window";
    if (/(pollutant|pm2|pm10|ozone|o3|no2|so2|co\b|dominant)/.test(lower)) return "pollutant";
    if (/(protect|reduce|exposure|mask|avoid|safe)/.test(lower)) return "exposure";
    if (/(profile|family|child|children|sensitive|asthma|older)/.test(lower)) return "profile";
    if (/(compare|emission|travel|car|bus|train|commute|carbon)/.test(lower)) return "travel";
    if (/(history|trend|past|week|yesterday|insight)/.test(lower)) return "history";
    if (/(help|what can you|who are you|how do you)/.test(lower)) return "help";
    return "summary";
  }

  function answer(text) {
    if (!context || !context.snapshot) {
      return "I do not have a verified environmental snapshot to reason from yet. " +
        "Open Home once while connected, then ask me again. I will not guess values that the app has not loaded.";
    }
    switch (matchIntent(text)) {
      case "pollutant": return pollutantAnswer();
      case "window": return windowAnswer();
      case "indoor": return indoorAnswer();
      case "exercise": return exerciseAnswer();
      case "exposure": return exposureAnswer();
      case "profile": return profileAnswer();
      case "help": return helpAnswer();
      case "travel":
        return "The Planner tab compares estimated CO₂e for walking, cycling, bus, metro, rail, motorbike, petrol and diesel cars, an electric car and a carpool. " +
          "Enter a one-way distance there. The factors are published averages, not measurements of your trip.";
      case "history":
        return "Insights shows trends from snapshots stored on this device. It compares the earlier and recent halves of the selected window and reports when there are not enough samples. " +
          "Missing values are never treated as zero.";
      default: return summaryAnswer();
    }
  }

  function send(text) {
    var trimmed = String(text || "").trim();
    if (!trimmed) return;
    addMessage("user", trimmed);
    var reply = answer(trimmed);
    addMessage("assistant", reply, "Local deterministic engine");
    if (window.Aeronex.storage.getSettings().ttsEnabled) {
      window.Aeronex.assistant.speak(reply);
    }
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      window.Aeronex.app.toast("Speech synthesis is not available in this browser.", true);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = Number(window.Aeronex.storage.getSettings().speechRate) || 0.95;
      utterance.pitch = 1;
      utterance.lang = navigator.language || "en";
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      window.Aeronex.app.toast("Could not start speech synthesis.", true);
    }
  }

  function init() {
    messages = loadMessages();
    renderSuggestions();
    renderMessages();
    var form = document.getElementById("chatForm");
    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var input = document.getElementById("chatInput");
        if (!input) return;
        var text = input.value;
        input.value = "";
        send(text);
      });
    }
    var clear = document.getElementById("clearChat");
    if (clear) {
      clear.addEventListener("click", function () {
        if (window.confirm("Clear this conversation? It is stored only in this browser session.")) reset();
      });
    }
  }

  window.Aeronex = window.Aeronex || {};
  window.Aeronex.assistant = {
    init: init,
    setContext: setContext,
    send: send,
    speak: speak,
    reset: reset,
    getContext: function () { return context; }
  };
})();
