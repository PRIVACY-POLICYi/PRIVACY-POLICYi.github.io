// script.js — Pi SDK Sign-In & Payment Flow (Frontend)

const CONFIG = {
  version: "2.0",
  sandbox: true, // Badilisha kuwa false ukiwa tayari kwa Mainnet (production)
  backendBaseUrl: "https://YOUR_BACKEND_URL_HERE", // Weka URL ya server yako (si GitHub Pages)
  scopes: ["username", "payments"]
};

let currentUser = null;
let isPiReady = false;

function setStatus(message) {
  const el = document.getElementById("pi-status") || document.querySelector("[data-pi-status]");
  if (el) el.textContent = message;
  console.log("[Pi Status]:", message);
}

function initPiSDK() {
  if (!window.Pi) {
    setStatus("SDK ya Pi haijapakia. Hakikisha unafungua ndani ya Pi Browser.");
    return false;
  }

  try {
    window.Pi.init({
      version: CONFIG.version,
      sandbox: CONFIG.sandbox
    });
    isPiReady = true;
    setStatus("Pi SDK iko tayari.");
    return true;
  } catch (err) {
    console.error("Pi.init error:", err);
    setStatus("Hitilafu wakati wa kuwasha Pi SDK.");
    return false;
  }
}

async function postToBackend(path, payload) {
  const res = await fetch(`${CONFIG.backendBaseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Backend error (${res.status}): ${text}`);
  }
  return res.json();
}

function onIncompletePaymentFound(payment) {
  console.warn("Malipo yaliyokwama yamepatikana:", payment);
  setStatus("Kuna malipo ya zamani yanakamilishwa...");

  // Tuma kwenye backend yako ili yakamilishwe au kughairiwa ipasavyo
  postToBackend("/api/pi/incomplete", {
    paymentId: payment.identifier,
    txid: payment.transaction && payment.transaction.txid
  }).catch((err) => {
    console.error("Imeshindwa kushughulikia malipo yaliyokwama:", err);
  });
}

async function signInWithPi() {
  if (!isPiReady && !initPiSDK()) return null;

  setStatus("Inaunganisha na akaunti yako ya Pi...");
  try {
    const authResult = await window.Pi.authenticate(
      CONFIG.scopes,
      onIncompletePaymentFound
    );

    currentUser = authResult.user;

    // Hiari: thibitisha accessToken kwenye backend yako
    if (CONFIG.backendBaseUrl && !CONFIG.backendBaseUrl.includes("YOUR_BACKEND_URL_HERE")) {
      await postToBackend("/api/pi/verify-auth", {
        accessToken: authResult.accessToken,
        user: authResult.user
      });
    }

    setStatus(`Umeingia kama @${currentUser.username}`);
    return authResult;
  } catch (err) {
    console.error("Pi authenticate error:", err);
    setStatus("Imeshindwa kuingia na Pi Network.");
    return null;
  }
}

async function payWithPi({ amount, memo, metadata = {} }) {
  if (!currentUser) {
    const auth = await signInWithPi();
    if (!auth) return;
  }

  if (!amount || Number(amount) <= 0) {
    setStatus("Kiasi cha malipo si sahihi.");
    return;
  }

  setStatus(`Inaandaa malipo ya ${amount} Pi...`);

  const paymentData = {
    amount: Number(amount),
    memo: memo || "Malipo ya huduma",
    metadata: {
      ...metadata,
      username: currentUser.username,
      timestamp: Date.now()
    }
  };

  const callbacks = {
    onReadyForServerApproval: async (paymentId) => {
      setStatus("Inaidhinisha malipo kwenye server...");
      await postToBackend("/api/pi/approve", { paymentId });
    },

    onReadyForServerCompletion: async (paymentId, txid) => {
      setStatus("Inakamilisha muamala kwenye blockchain...");
      const result = await postToBackend("/api/pi/complete", { paymentId, txid });
      setStatus("Malipo yamekamilika kikamilifu!");
      return result;
    },

    onCancel: (paymentId) => {
      console.log("Malipo yameghairiwa:", paymentId);
      setStatus("Malipo yameghairiwa.");
    },

    onError: (error, payment) => {
      console.error("Payment error:", error, payment);
      setStatus("Hitilafu imetokea wakati wa malipo.");
    }
  };

  try {
    return await window.Pi.createPayment(paymentData, callbacks);
  } catch (err) {
    console.error("createPayment failed:", err);
    setStatus("Imeshindwa kuanzisha malipo.");
  }
}

// Unganisha vitufe vyako kwenye index.html
document.addEventListener("DOMContentLoaded", () => {
  initPiSDK();

  const loginBtn = document.getElementById("pi-login-btn");
  if (loginBtn) {
    loginBtn.addEventListener("click", () => signInWithPi());
  }

  // Mfano: weka data-amount="0.0003" na data-memo="Fani za kielimu" kwenye vitufe vya malipo
  document.querySelectorAll("[data-pi-pay]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const amount = btn.getAttribute("data-amount");
      const memo = btn.getAttribute("data-memo") || "Huduma ya Pi";
      const itemId = btn.getAttribute("data-item-id") || "";
      payWithPi({ amount, memo, metadata: { itemId } });
    });
  });
});

// Ruhusu kuitwa moja kwa moja ikihitajika
window.PiApp = {
  initPiSDK,
  signInWithPi,
  payWithPi
};
