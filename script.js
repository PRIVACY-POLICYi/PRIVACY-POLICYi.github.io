// script.js — Pi SDK Sign-In & Payment Flow (Frontend) — IMEREKEBISHWA

const CONFIG = {
  version: "2.0",
  // App yako inafunguliwa kwenye pinet.com ndani ya Pi Browser, kwa hiyo sandbox ni false.
  // Lazima ilingane na USE_SANDBOX ndani ya index.html.
  sandbox: false,
  // Weka URL ya server inayoendesha mafaili ya api/ (mfano Vercel). Bila slash mwishoni.
  backendBaseUrl: "https://privacy-policyigithubio.vercel.app",
  // Njia hizi zinalingana na mafaili api/pi-approve.js, api/pi-complete.js, api/pi-incomplete.js
  paths: {
    approve: "/api/pi-approve",
    complete: "/api/pi-complete",
    incomplete: "/api/pi-incomplete"
  },
  scopes: ["username", "payments"]
};

let currentUser = null;
let isPiReady = false;

// Inaandika ujumbe kwenye kisanduku cha hali kilichopo kwenye index.html (id="piStatusText")
function setStatus(message) {
  const el = document.getElementById("piStatusText");
  if (el) {
    el.textContent = message;
    el.dataset.sw = message;
    el.dataset.en = message;
  }
  console.log("[Pi Status]:", message);
}

function backendReady() {
  return CONFIG.backendBaseUrl && !CONFIG.backendBaseUrl.includes("YOUR_BACKEND_URL_HERE");
}

function initPiSDK() {
  if (!window.Pi) {
    setStatus("SDK ya Pi haijapakia. Hakikisha unafungua ndani ya Pi Browser.");
    return false;
  }
  try {
    window.Pi.init({ version: CONFIG.version, sandbox: CONFIG.sandbox });
    isPiReady = true;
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
  if (!backendReady()) return;
  setStatus("Kuna malipo ya zamani yanakamilishwa...");
  postToBackend(CONFIG.paths.incomplete, {
    paymentId: payment.identifier,
    txid: payment.transaction && payment.transaction.txid
  }).catch((err) => console.error("Imeshindwa kushughulikia malipo yaliyokwama:", err));
}

async function signInWithPi() {
  if (!isPiReady && !initPiSDK()) return null;

  setStatus("Inaunganisha na akaunti yako ya Pi...");
  try {
    const authResult = await window.Pi.authenticate(CONFIG.scopes, onIncompletePaymentFound);
    currentUser = authResult.user;

    const authBtn = document.getElementById("piAuthBtn");
    if (authBtn) authBtn.textContent = "@" + currentUser.username;
    const badge = document.getElementById("piUserBadge");
    if (badge) badge.textContent = "Akaunti: @" + currentUser.username;

    setStatus(`Umeingia kama @${currentUser.username}`);
    return authResult;
  } catch (err) {
    console.error("Pi authenticate error:", err);
    setStatus("Imeshindwa kuingia na Pi Network: " + (err && err.message ? err.message : err));
    return null;
  }
}

// Inakubali njia zote mbili:
//   payWithPi(0.0003, "Memo", "item_id")            <- jinsi index.html inavyoita
//   payWithPi({ amount, memo, metadata })
async function payWithPi(amountOrOptions, memoArg, itemIdArg) {
  const opts =
    amountOrOptions !== null && typeof amountOrOptions === "object"
      ? amountOrOptions
      : { amount: amountOrOptions, memo: memoArg, metadata: { itemId: itemIdArg || "" } };
  const amount = Number(opts.amount);
  const memo = opts.memo || "Malipo ya huduma";
  const metadata = opts.metadata || {};

  if (!amount || amount <= 0) {
    setStatus("Kiasi cha malipo si sahihi.");
    return;
  }

  if (!backendReady()) {
    setStatus("Malipo hayawezi kuanza: weka backendBaseUrl ndani ya script.js kwanza.");
    return;
  }

  if (!currentUser) {
    const auth = await signInWithPi();
    if (!auth) return;
  }

  setStatus(`Inaandaa malipo ya ${amount} Pi...`);

  const paymentData = {
    amount,
    memo,
    metadata: { ...metadata, username: currentUser.username, timestamp: Date.now() }
  };

  const callbacks = {
    onReadyForServerApproval: async (paymentId) => {
      setStatus("Inaidhinisha malipo kwenye server...");
      try {
        await postToBackend(CONFIG.paths.approve, { paymentId });
      } catch (err) {
        console.error(err);
        setStatus("Server imeshindwa kuidhinisha malipo: " + err.message);
      }
    },
    onReadyForServerCompletion: async (paymentId, txid) => {
      setStatus("Inakamilisha muamala kwenye blockchain...");
      try {
        await postToBackend(CONFIG.paths.complete, { paymentId, txid });
        setStatus("Malipo yamekamilika kikamilifu!");
      } catch (err) {
        console.error(err);
        setStatus("Server imeshindwa kukamilisha malipo: " + err.message);
      }
    },
    onCancel: () => setStatus("Malipo yameghairiwa."),
    onError: (error, payment) => {
      console.error("Payment error:", error, payment);
      setStatus("Hitilafu wakati wa malipo: " + (error && error.message ? error.message : error));
    }
  };

  try {
    window.Pi.createPayment(paymentData, callbacks);
  } catch (err) {
    console.error("createPayment failed:", err);
    setStatus("Imeshindwa kuanzisha malipo.");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initPiSDK();
});

// Inafanya functions zipatikane kwa onclick="..." kwenye index.html
window.signInWithPi = signInWithPi;
window.payWithPi = payWithPi;
window.PiApp = { initPiSDK, signInWithPi, payWithPi };
