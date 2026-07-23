// FinanceOrbit — quote calculation and UI logic

const currencies = [
  "AUD", "AWG", "BBD", "BMD", "BRL", "BSD", "CAD", "CHF", "CLP",
  "CNY", "COP", "CRC", "CZK", "DKK", "DOP", "EUR", "GBP", "GTQ",
  "HKD", "HNL", "ILS", "INR", "JMD", "JPY", "KRW", "KYD", "MXN",
  "NIO", "NOK", "NZD", "PAB", "PEN", "PLN", "QAR", "RON", "RUB",
  "SAR", "SEK", "SGD", "THB", "TRY", "TTD", "USD", "UYU", "XCD", "ZAR"
];

const getElement = (id) => document.getElementById(id);

let exchangeRate = 1;

// ---------- Setup ----------

function populateCurrencies() {
  const currencyNames = new Intl.DisplayNames(["en"], { type: "currency" });
  const select = getElement("currency");

  currencies.forEach((currencyCode) => {
    const option = new Option(
      `${currencyCode} — ${currencyNames.of(currencyCode)}`,
      currencyCode,
      currencyCode === "USD",
      currencyCode === "USD"
    );

    select.add(option);
  });
}

// ---------- Formatting ----------

function formatCurrency(value, currency = "USD") {
  return new Intl.NumberFormat(navigator.language, {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(value);
}

function displayMoney(usdValue, currency) {
  const usdAmount = formatCurrency(usdValue);

  if (currency === "USD") {
    return usdAmount;
  }

  const convertedAmount = formatCurrency(usdValue * exchangeRate, currency);

  return `${usdAmount} <span class="converted">/ ${convertedAmount}</span>`;
}

function createSummaryRow(label, value, isHighlighted = false) {
  const highlightClass = isHighlighted ? " highlight" : "";

  return `
    <div class="summary-row${highlightClass}">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `;
}

// ---------- Finance calculations ----------

function calculateLoanPayment(principal, annualRate, months) {
  if (principal <= 0) {
    return 0;
  }

  const monthlyRate = annualRate / 100 / 12;

  if (monthlyRate === 0) {
    return principal / months;
  }

  return (
    principal * monthlyRate * Math.pow(1 + monthlyRate, months)
  ) / (
    Math.pow(1 + monthlyRate, months) - 1
  );
}

function getFincoInterestRate(months, includesFlightAbsorber) {
  if (includesFlightAbsorber) {
    return months <= 6 ? 3.99 : 6.99;
  }

  return months <= 6 ? 5.99 : 8.99;
}

// ---------- Form reading and validation ----------

function getNumberValue(id) {
  return Number(getElement(id).value);
}

function readQuoteForm() {
  return {
    currency: getElement("currency").value,
    total: getNumberValue("total"),
    investmentPercent: getNumberValue("investmentPercent"),
    adminCost: getNumberValue("admin"),
    hasFlightAbsorber: getElement("fly").value === "yes",
    flightValue: getNumberValue("flyValue"),
    flightQuantity: getNumberValue("flyQty"),
    fincoMonths: getNumberValue("months"),
    balanceMonths: getNumberValue("balanceMonths"),
    balanceRate: getNumberValue("balanceRate")
  };
}

function validateQuote(quote) {
  if (!Number.isFinite(quote.total) || quote.total <= 0) {
    return "Enter a valid membership amount.";
  }

  if (!Number.isInteger(quote.flightQuantity) || quote.flightQuantity < 0) {
    return "Absorber quantity must be zero or a positive whole number.";
  }

  if (!Number.isInteger(quote.balanceMonths) || quote.balanceMonths < 1) {
    return "Balance term must be at least one month.";
  }

  if (!Number.isFinite(quote.balanceRate) || quote.balanceRate < 0) {
    return "Interest rate cannot be negative.";
  }

  return "";
}

// ---------- Exchange rates ----------

async function getExchangeRate(currency) {
  if (currency === "USD") {
    return 1;
  }

  getElement("rate-status").textContent = "Updating exchange rate…";

  try {
    const response = await fetch("https://open.er-api.com/v6/latest/USD");
    const data = await response.json();
    const rate = data?.rates?.[currency];

    if (!response.ok || !Number.isFinite(rate)) {
      throw new Error("Currency rate unavailable");
    }

    getElement("rate-status").textContent = `Live ${currency} rate applied.`;
    return rate;
  } catch {
    getElement("rate-status").textContent =
      "Exchange conversion unavailable; USD amounts remain accurate.";

    return 1;
  }
}

// ---------- Quote rendering ----------

function renderQuote(quote) {
  const initialInvestment = quote.total * quote.investmentPercent;
  const dueToday = initialInvestment * 0.25;
  const fincoBase = initialInvestment * 0.75;

  const flightTotal = quote.hasFlightAbsorber
    ? quote.flightValue * quote.flightQuantity
    : 0;

  const fincoAmount = fincoBase + flightTotal;

  const fincoInterest = getFincoInterestRate(
    quote.fincoMonths,
    quote.hasFlightAbsorber
  );

  const fincoMonthly = calculateLoanPayment(
    fincoAmount,
    fincoInterest,
    quote.fincoMonths
  );

  const balanceAmount = quote.total - initialInvestment;

  const balanceMonthly = calculateLoanPayment(
    balanceAmount,
    quote.balanceRate,
    quote.balanceMonths
  );

  const totalMonthly = fincoMonthly + balanceMonthly;
  const output = getElement("output");

  output.className = "";

  output.innerHTML = `
    <div class="quote-total">
      <span>Estimated total monthly payment</span>
      <strong>${displayMoney(totalMonthly, quote.currency)}</strong>
    </div>

    <div class="summary-group">
      <h3>Sale overview</h3>

      ${createSummaryRow(
        "Membership amount",
        displayMoney(quote.total, quote.currency)
      )}

      ${createSummaryRow(
        `Initial investment (${quote.investmentPercent * 100}%)`,
        displayMoney(initialInvestment, quote.currency)
      )}

      ${createSummaryRow(
        "Due today",
        displayMoney(dueToday + quote.adminCost, quote.currency),
        true
      )}
    </div>

    <div class="summary-group">
      <h3>Finco financing</h3>

      ${createSummaryRow(
        "Finco amount",
        displayMoney(fincoAmount, quote.currency)
      )}

      ${createSummaryRow(
        `${fincoInterest}% · ${quote.fincoMonths} payments`,
        displayMoney(fincoMonthly, quote.currency),
        true
      )}
    </div>

    <div class="summary-group">
      <h3>Balance financing</h3>

      ${createSummaryRow(
        "Balance amount",
        displayMoney(balanceAmount, quote.currency)
      )}

      ${createSummaryRow(
        `${quote.balanceRate}% · ${quote.balanceMonths} months`,
        displayMoney(balanceMonthly, quote.currency),
        true
      )}
    </div>

    <p class="summary-note">
      Estimate only. Final payment amounts may vary based on approved terms
      and payment-date rounding.
    </p>
  `;
}

// ---------- Event handlers ----------

function resetQuote() {
  getElement("quote-form").reset();
  getElement("currency").value = "USD";

  getElement("error").textContent = "";
  getElement("rate-status").textContent = "";

  exchangeRate = 1;

  const output = getElement("output");

  output.className = "empty-state";
  output.innerHTML = `
    <div class="empty-icon" aria-hidden="true">$</div>
    <h3>Your quote will appear here</h3>
    <p>Add the membership information, then generate a personalized estimate.</p>
  `;
}

getElement("quote-form").addEventListener("submit", async (event) => {
  event.preventDefault();

  getElement("error").textContent = "";

  const quote = readQuoteForm();
  const validationError = validateQuote(quote);

  if (validationError) {
    getElement("error").textContent = validationError;
    return;
  }

  exchangeRate = await getExchangeRate(quote.currency);

  renderQuote(quote);
});

getElement("reset-btn").addEventListener("click", resetQuote);

populateCurrencies();