/* ===== Domain classes (same design as the Python project) ===== */
class InvalidAmountError extends Error { }
class InsufficientFundsError extends Error { }

class Account {                              // Abstraction: cannot be created directly
    #balance;                                  // Encapsulation: private field
    constructor(no, name, balance = 0) {
        if (new.target === Account) throw new TypeError("Account is abstract.");
        this.accountNumber = no; this.holderName = name; this.#balance = Number(balance);
    }
    get balance() { return this.#balance; }
    static validate(a) {
        a = Number(a);
        if (!isFinite(a) || a <= 0) throw new InvalidAmountError("Enter an amount greater than zero.");
        return a;
    }
    deposit(a) { this.#balance += Account.validate(a); return this.#balance; }
    withdraw(a) {
        a = Account.validate(a);
        if (!this.canWithdraw(a)) throw new InsufficientFundsError(this.withdrawError()); // polymorphic call
        this.#balance -= a; return this.#balance;
    }
    checkBalance() { return this.#balance; }
    get type() { throw new Error("abstract"); }
    canWithdraw() { throw new Error("abstract"); }
    withdrawError() { throw new Error("abstract"); }
    rule() { throw new Error("abstract"); }
    toJSON() { return { type: this.type, accountNumber: this.accountNumber, holderName: this.holderName, balance: this.#balance }; }
    toString() {
        return `Account number: ${this.accountNumber}\nHolder: ${this.holderName}\nType: ${this.type}\nBalance: ${inr(this.#balance)}\n${this.rule()}`;
    }
}
class SavingsAccount extends Account {       // Inheritance
    static MIN = 500; static RATE = 4;
    get type() { return "Savings Account"; }
    canWithdraw(a) { return this.balance - a >= SavingsAccount.MIN; }
    withdrawError() { return `Withdrawal denied. A savings account must keep at least ${inr(SavingsAccount.MIN)}.`; }
    rule() { return `Interest: ${SavingsAccount.RATE}% a year. Minimum balance: ${inr(SavingsAccount.MIN)}.`; }
    addInterest() { const i = this.balance * SavingsAccount.RATE / 100; if (i > 0) this.deposit(i); return i; }
}
class CurrentAccount extends Account {       // Inheritance
    static OVERDRAFT = 10000;
    get type() { return "Current Account"; }
    canWithdraw(a) { return this.balance - a >= -CurrentAccount.OVERDRAFT; }
    withdrawError() { return `Withdrawal denied. The overdraft limit of ${inr(CurrentAccount.OVERDRAFT)} would be exceeded.`; }
    rule() { return `Overdraft limit: ${inr(CurrentAccount.OVERDRAFT)}.`; }
}

const TYPES = { "Savings Account": SavingsAccount, "Current Account": CurrentAccount };

class Bank {
    #accounts = new Map(); #next = 1001; #key = "bank_management_system_v1";
    constructor() { this.#load(); }
    list() { return [...this.#accounts.values()]; }
    get(no) { const a = this.#accounts.get(no); if (!a) throw new Error("Account not found."); return a; }
    create(name, type, initial) {
        name = name.trim();
        if (!name) throw new Error("Enter the account holder's name.");
        const no = "ACC" + this.#next++;
        const acc = new TYPES[type](no, name);
        if (Number(initial) > 0) acc.deposit(initial);
        this.#accounts.set(no, acc); this.#save(); return acc;
    }
    save() { this.#save(); }
    reset() { this.#accounts.clear(); this.#next = 1001; this.#save(); }
    #save() {
        try { localStorage.setItem(this.#key, JSON.stringify({ next: this.#next, accounts: this.list() })); } catch (e) { }
    }
    #load() {
        try {
            const d = JSON.parse(localStorage.getItem(this.#key) || "null");
            if (!d) return;
            this.#next = d.next || 1001;
            for (const a of d.accounts) this.#accounts.set(a.accountNumber, new TYPES[a.type](a.accountNumber, a.holderName, a.balance));
        } catch (e) { }
    }
}

/* ===== User interface ===== */
const inr = n => (n < 0 ? "-" : "") + "₹" + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bank = new Bank();
const OPS = [["create", "Create account"], ["deposit", "Deposit"], ["withdraw", "Withdraw"], ["balance", "Check balance"], ["details", "View details"]];
let op = "create";
const $ = id => document.getElementById(id);

function say(msg, ok) { const o = $("out"); o.textContent = msg; o.className = ok === undefined ? "" : ok ? "ok" : "bad"; }
function log(cls, method, text, ok = true) {
    const ul = $("log"); if (ul.querySelector(".empty")) ul.innerHTML = "";
    const li = document.createElement("li");
    li.innerHTML = `<code>${esc(cls)}.${esc(method)}()</code> ${ok ? "" : '<span class="x">refused:</span> '}${esc(text)}`;
    ul.prepend(li);
}
function flash(no) { const el = document.querySelector(`[data-no="${no}"]`); if (el) { el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 900); } }

function renderTabs() {
    $("tabs").innerHTML = OPS.map(([k, t]) => `<button role="tab" aria-selected="${k === op}" data-op="${k}">${t}</button>`).join("");
}
function accountSelect() {
    const l = bank.list();
    if (!l.length) return `<p class="empty">No accounts yet. Use "Create account" first.</p>`;
    return `<label for="acc">Account</label><select id="acc">${l.map(a => `<option value="${a.accountNumber}">${a.accountNumber} - ${esc(a.holderName)}</option>`).join("")}</select>`;
}
function renderForm() {
    const f = $("form"), has = bank.list().length > 0;
    if (op === "create") {
        f.innerHTML = `<label for="nm">Account holder name</label><input id="nm" autocomplete="off">
    <label>Account type</label><div class="types">
    <label><input type="radio" name="ty" value="Savings Account" checked>Savings<small>Min. ₹500, 4% interest</small></label>
    <label><input type="radio" name="ty" value="Current Account">Current<small>Overdraft to ₹10,000</small></label></div>
    <label for="am">Opening deposit (optional)</label><input id="am" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0">
    <button class="go" data-go>Create account</button>`;
    } else if (op === "deposit" || op === "withdraw") {
        f.innerHTML = accountSelect() + (has ? `<label for="am">Amount (₹)</label><input id="am" type="number" min="0" step="0.01" inputmode="decimal">
    <button class="go" data-go>${op === "deposit" ? "Deposit money" : "Withdraw money"}</button>` : "");
    } else {
        f.innerHTML = accountSelect() + (has ? `<button class="go" data-go>${op === "balance" ? "Check balance" : "View details"}</button>` : "");
    }
}
function renderAccounts() {
    const l = bank.list();
    $("accts").innerHTML = l.length ? l.map(a => `<div class="acct" data-no="${a.accountNumber}">
    <div class="top"><b>${esc(a.holderName)}</b><span class="tag">${a.type}</span></div>
    <div class="rule">${a.accountNumber}</div>
    <div class="bal ${a.balance < 0 ? "neg" : ""}">${inr(a.balance)}</div>
    <div class="rule">${a.rule()}</div>
    ${a instanceof SavingsAccount ? `<button class="mini" data-interest="${a.accountNumber}">Add yearly interest</button>` : ""}
  </div>`).join("") : `<p class="empty">No accounts yet. Create the first one from the form.</p>`;
}
function refresh() { renderTabs(); renderForm(); renderAccounts(); }

function run() {
    try {
        if (op === "create") {
            const type = document.querySelector('input[name="ty"]:checked').value;
            const a = bank.create($("nm").value, type, $("am").value || 0);
            say(`Account created successfully!\nYour account number is ${a.accountNumber}.`, true);
            log(a.constructor.name, "constructor", `${a.accountNumber} opened for ${a.holderName}`);
            refresh(); flash(a.accountNumber); return;
        }
        const a = bank.get($("acc").value), cls = a.constructor.name;
        if (op === "deposit") { const b = a.deposit($("am").value); bank.save(); say(`Deposited. New balance: ${inr(b)}`, true); log(cls, "deposit", `new balance ${inr(b)}`); }
        if (op === "withdraw") {
            try { const b = a.withdraw($("am").value); bank.save(); say(`Withdrawn. New balance: ${inr(b)}`, true); log(cls, "withdraw", `canWithdraw() allowed it, balance ${inr(b)}`); }
            catch (e) { if (e instanceof InsufficientFundsError) log(cls, "canWithdraw", e.message, false); throw e; }
        }
        if (op === "balance") { say(`Current balance: ${inr(a.checkBalance())}`, true); log(cls, "checkBalance", inr(a.checkBalance())); }
        if (op === "details") { say(String(a), true); log(cls, "toString", "details printed with this type's own rule"); }
        renderAccounts(); flash(a.accountNumber);
        if (op === "deposit" || op === "withdraw") $("am").value = "";
    } catch (e) { say("Error: " + e.message, false); }
}

$("tabs").addEventListener("click", e => { const b = e.target.closest("[data-op]"); if (b) { op = b.dataset.op; say("Pick an operation to begin."); refresh(); } });
$("form").addEventListener("click", e => { if (e.target.closest("[data-go]")) run(); });
$("form").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
$("accts").addEventListener("click", e => {
    const b = e.target.closest("[data-interest]"); if (!b) return;
    const a = bank.get(b.dataset.interest), i = a.addInterest(); bank.save();
    say(`Interest added: ${inr(i)}. New balance: ${inr(a.balance)}`, true);
    log("SavingsAccount", "addInterest", `${inr(i)} credited to ${a.accountNumber}`); renderAccounts(); flash(a.accountNumber);
});
$("reset").addEventListener("click", () => { if (confirm("Delete all accounts from this browser?")) { bank.reset(); $("log").innerHTML = '<li class="empty">Actions will appear here, showing which class handled each rule.</li>'; say("All data cleared."); refresh(); } });
refresh();