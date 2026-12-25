import assert from "node:assert/strict";
import test from "node:test";

import { about, approvalAmount, approvalMoney, CURRENCIES, currencyOfCountry, currencyOfLanguages, DOLLARS, exactLine, findCurrencies, money, moneyInText, moneyLines, rateFrom, rateLine, usableRate, type Rate } from "./currency.ts";
import { approvalRows, plainMoney } from "./plain-money.ts";

const readAt = "2026-12-25T00:00:01.000Z";
const now = Date.parse("2026-12-25T21:00:00Z");
const rate = (currency: string, perUsd: number): Rate => ({ currency, perUsd, readAt });
const NGN = rate("NGN", 1395.7);
const EUR = rate("EUR", 0.934);
const KES = rate("KES", 129.96);

test("each country has its own money, and an unknown one has none", () => {
  assert.deepEqual(["NG", "KE", "GH", "SN", "DE", "gb", "US", "LS"].map(currencyOfCountry), ["NGN", "KES", "GHS", "XOF", "EUR", "GBP", "USD", "LSL"]);
  assert.deepEqual([currencyOfCountry("XX"), currencyOfCountry("T1"), currencyOfCountry(""), currencyOfCountry(null)], [null, null, null, null]);
  assert.ok(CURRENCIES.length > 140);
});

test("without a country the browser's language decides", () => {
  assert.equal(currencyOfLanguages(["en", "en-NG", "en-US"]), "NGN");
  assert.equal(currencyOfLanguages(["zh-Hant-TW"]), "TWD");
  assert.equal(currencyOfLanguages(["en", "fr"]), null);
});

test("dollars keep every decimal", () => {
  assert.deepEqual(["0.0525", "0.05", "4", "0.000125", "1234.5"].map((v) => money(v, DOLLARS)), ["$0.0525", "$0.05", "$4.00", "$0.000125", "$1,234.50"]);
});

test("a figure reads like money in that country", () => {
  assert.equal(money("0.0525", NGN), "₦73.27");
  assert.equal(money("40", NGN), "₦55,828");
  assert.equal(money("0.0525", EUR), "€0.049");
  assert.equal(money("0.05075", EUR), "€0.0474");
  assert.equal(money("40", KES), "Ksh\u00a05,198");
  assert.equal(money("4", rate("GHS", 12.05)), "GH₵48.20");
  assert.equal(money("40", EUR), "€37.36");
  assert.equal(money("0", NGN), "₦0.00");
  assert.equal(money(null, NGN), "");
  assert.equal(money("n/a", NGN), "n/a");
});

test("another country's dollar never looks like a US dollar", () => {
  for (const code of ["CAD", "AUD", "MXN", "SGD", "ARS", "NAD", "EGP", "CNY"]) assert.doesNotMatch(money("40", rate(code, 1.4)), /^[$£¥]/, code);
});

test("the lines add up to the total", () => {
  assert.deepEqual(moneyLines(["0.05", "0.0025"], "0.0525", NGN), { parts: ["₦69.78", "₦3.49"], total: "₦73.27" });
  assert.deepEqual(moneyLines(["0.05", "0.0025"], "0.0525", DOLLARS), { parts: ["$0.05", "$0.0025"], total: "$0.0525" });
  const figure = (s: string) => Math.round(Number(s.replace(/[^\d.]/g, "")) * 1e6);
  for (const r of [NGN, EUR, KES, rate("XOF", 612.3), rate("KWD", 0.306), rate("IDR", 16_800)]) {
    for (const cents of [1, 5, 7, 33, 125, 999, 48_211]) {
      const price = cents / 100;
      const fee = Number((price * 0.05).toFixed(6));
      const l = moneyLines([price, fee], Number((price + fee).toFixed(6)), r);
      assert.equal(l.parts.reduce((n, p) => n + figure(p), 0), figure(l.total), `${r.currency} ${price}`);
      assert.ok(figure(l.parts[1]!) > 0, `${r.currency} ${price} keeps its fee`);
    }
  }
});

test("small lines share the total's decimals, and gain more only to stay above nothing", () => {
  assert.deepEqual(moneyLines(["0.000025", "0.00015", "0.005"], "0.005175", NGN), { parts: ["₦0.03", "₦0.21", "₦6.98"], total: "₦7.22" });
  assert.deepEqual(moneyLines(["0.05", "0.00075"], "0.05075", EUR), { parts: ["€0.0467", "€0.0007"], total: "€0.0474" });
  assert.deepEqual(moneyLines(["0.1", "0.000001"], "0.100001", NGN).parts[1], "₦0.0014");
});

test("lines that do not make the total are not bent to fit", () => {
  assert.deepEqual(moneyLines(["1", "1"], "1.5", NGN).parts, ["₦1,396", "₦1,396"]);
});

test("the exact charge and the rate are said once, and not at all in dollars", () => {
  assert.equal(rateLine(NGN), "$1 is ₦1,395.70, rate of 25 Dec");
  assert.equal(exactLine("You pay exactly", "0.0525", NGN), "You pay exactly $0.0525. $1 is ₦1,395.70, rate of 25 Dec.");
  assert.deepEqual([rateLine(DOLLARS), exactLine("You pay exactly", "1", DOLLARS), about("1", DOLLARS)], [null, null, null]);
  assert.equal(about("1.00", NGN), "About ₦1,396");
  assert.deepEqual([about("", NGN), about("abc", NGN), about("0", NGN)], [null, null, null]);
});

test("an old or broken rate is not used", () => {
  assert.deepEqual(usableRate(NGN, now), NGN);
  assert.equal(usableRate(NGN, now + 48 * 3_600_000), null);
  assert.equal(usableRate({ ...NGN, readAt: "soon" }, now), null);
  assert.equal(usableRate({ ...NGN, perUsd: 0 }, now), null);
  assert.equal(usableRate({ ...NGN, currency: "ABC" }, now), null);
  assert.equal(usableRate("NGN", now), null);
  assert.equal(usableRate(null, now), null);
  assert.deepEqual(usableRate({ currency: "USD" }, now), DOLLARS);
});

test("the source's answer gives one rate or none", () => {
  const body = { result: "success", base_code: "USD", time_last_update_unix: 1798156801, rates: { NGN: 1395.7, KES: "129" } };
  assert.deepEqual(rateFrom(body, "NGN"), { currency: "NGN", perUsd: 1395.7, readAt: new Date(1798156801000).toISOString() });
  assert.equal(rateFrom(body, "KES"), null);
  assert.equal(rateFrom(body, "GHS"), null);
  assert.equal(rateFrom({ ...body, result: "error" }, "NGN"), null);
  assert.equal(rateFrom({ ...body, base_code: "EUR" }, "NGN"), null);
  assert.equal(rateFrom(null, "NGN"), null);
});

test("figures in a server sentence are converted, and nothing else is", () => {
  const read = (t: string) => plainMoney(moneyInText(t, NGN), "test");
  assert.equal(read("Paid 0.21 USDC on Arc Testnet to Scout"), "Paid ₦293 test money to Scout");
  assert.equal(read("0.02 to 0.05 USDC a hire"), "₦27.91 to ₦69.79 test money a hire");
  assert.equal(read("Sent $1,000.50 test USDC"), "Sent ₦1,396,398 test money");
  assert.equal(read("Job 12 took 3 of 5 steps in 2026"), "Job 12 took 3 of 5 steps in 2026");
});

test("an approval's price and fee add up, and the request stays as written", () => {
  const rows = [{ label: "Question", value: "Is 5 USDC enough?" }, { label: "Price", value: "0.05 USDC" }, { label: "Agon routing fee", value: "0.0025 USDC" }, { label: "Total", value: "0.0525 USDC" }];
  assert.deepEqual(approvalRows(approvalMoney(rows, NGN), "over_limit_hire", true).map((r) => r.value), ["Is 5 USDC enough?", "₦69.78 test money", "₦3.49 test money", "₦73.27 test money"]);
  assert.equal(approvalAmount(rows), "0.0525");
  assert.deepEqual(approvalMoney([{ label: "Amount", value: "2.00 USDC" }, { label: "To", value: "0xabc" }], NGN), [{ label: "Amount", value: "₦2,791 USDC" }, { label: "To", value: "0xabc" }]);
  assert.equal(approvalAmount(rows.slice(0, 2)), "0.05", "without a fee the price is the total");
  assert.equal(approvalAmount([{ label: "To", value: "0xabc" }]), null);
});

test("a currency is found by its name or its code", () => {
  assert.equal(findCurrencies("naira")[0], "NGN");
  assert.equal(findCurrencies("ngn")[0], "NGN");
  assert.ok(findCurrencies("dollar").length <= 8);
  assert.ok(findCurrencies("").includes("NGN"));
  assert.deepEqual(findCurrencies("zzzz"), []);
});
