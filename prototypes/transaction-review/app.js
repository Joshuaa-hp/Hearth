"use strict";

// Fictional data. This prototype never reads or writes the Hearth database.
const seed = [
  [1, "Example paycheck", 320000, "income", "Salary"],
  [2, "Home loan", 185000, "expense", "Housing / Mortgage"],
  [4, "Corner Market", 8642, "expense", ""],
  [4, "Neighborhood association", 14500, "expense", "Housing / HOA"],
  [5, "Pine Street Coffee", 1260, "expense", "Food / Dining"],
  [6, "Credit card payment", 40000, "transfer", ""],
  [7, "City Water", 6450, "expense", "Bills / Utilities"],
  [8, "Metro pass", 4800, "expense", "Transport"],
  [4, "Corner Market", 8642, "expense", "Food / Groceries", true],
  [10, "Bookshop on Main", 2840, "expense", "Personal"],
  [11, "Greenway Fuel", 5132, "expense", "Transport"],
  [12, "Pet supply shop", 3799, "expense", "Pets"],
  [13, "Weekend bakery", 1860, "expense", "Food / Dining"],
  [14, "Garden supplies", null, "expense", ""],
  [15, "Example paycheck", 320000, "income", "Salary"],
  [16, "Internet service", 6500, "expense", "Bills / Utilities"],
  [17, "Maple Grocery", 11236, "expense", "Food / Groceries"],
  [18, "Savings transfer", 25000, "transfer", ""],
  [19, "Returned jacket", 2400, "refund", "Personal"],
  [20, "Community recreation", 3500, "expense", "Personal"],
  [21, "Weekend bakery", 1860, "expense", "Food / Dining", true],
  [
    23,
    "Household supply shop with a long statement description",
    5642,
    "expense",
    "Housing / Supplies",
  ],
  [25, "Credit card payment", 27500, "transfer", ""],
  [28, "Neighborhood pharmacy", 2175, "expense", "Health"],
];
const rows = seed.map(
  ([day, description, amount, type, category, duplicate], index) => ({
    id: index + 1,
    date: `2026-09-${String(day).padStart(2, "0")}`,
    description,
    amount,
    type,
    category,
    duplicate: Boolean(duplicate),
    duplicateOf: duplicate ? (index === 8 ? 3 : 13) : null,
    duplicateChoice: null,
    included: true,
    note: "",
  }),
);
// Keep the original extraction separate from editable sample transactions.
const sources = Object.freeze(
  Object.fromEntries(
    rows.map((row) => {
      const date = `${row.date.slice(5, 7)}/${row.date.slice(8)}/${row.date.slice(0, 4)}`;
      const rawAmount =
        row.amount === null ? "42.1?" : (row.amount / 100).toFixed(2);
      return [
        row.id,
        Object.freeze({
          date,
          description: row.description,
          amount: row.amount,
          type: row.type,
          line: `${date}  ${row.description.toUpperCase()}  ${rawAmount}`,
        }),
      ];
    }),
  ),
);
const expenseCategories = [
  "Housing / Mortgage",
  "Housing / HOA",
  "Housing / Supplies",
  "Food / Groceries",
  "Food / Dining",
  "Bills / Utilities",
  "Transport",
  "Pets",
  "Personal",
  "Health",
];
const incomeCategories = ["Salary", "Other income"];
const layout =
  new URLSearchParams(location.search).get("layout") === "focus"
    ? "focus"
    : "inline";
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeText = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (cents) =>
  cents === null
    ? "Not read"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
      }).format(cents / 100);
const shortDate = (date) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(date + "T12:00:00"),
  );
const categoriesFor = (type) =>
  type === "income"
    ? incomeCategories
    : type === "transfer"
      ? []
      : expenseCategories;
const needsCategory = (row) => row.type !== "transfer" && !row.category;
const needsAmount = (row) =>
  !Number.isSafeInteger(row.amount) || row.amount <= 0;
const needsDuplicateChoice = (row) =>
  row.duplicate && row.duplicateChoice !== "keep";
const needsAttention = (row) =>
  row.included &&
  (needsAmount(row) || needsCategory(row) || needsDuplicateChoice(row));
const amountLabel = (row) =>
  needsAmount(row)
    ? "Not read"
    : (row.type === "income" || row.type === "refund"
        ? "+"
        : row.type === "expense"
          ? "−"
          : "") + money(row.amount);
let filter = "all";
let search = "";
let activeId = layout === "focus" ? 3 : null;
let editorDirty = false;
let editorHost = null;
let editorTrigger = null;
let previewComplete = false;
document.body.classList.toggle("focus-layout", layout === "focus");
document.title = `Hearth · ${layout === "focus" ? "B · Details panel" : "A · Inline categories"}`;
$(`[data-layout="${layout}"]`).setAttribute("aria-current", "page");

function options(type, current = "") {
  return (
    `<option value="">Choose category</option>` +
    categoriesFor(type)
      .map(
        (name) =>
          `<option value="${escapeText(name)}"${current === name ? " selected" : ""}>${escapeText(name)}</option>`,
      )
      .join("")
  );
}
function visibleRows() {
  return rows.filter(
    (row) =>
      (filter === "all" ||
        (filter === "selected" && row.included) ||
        (filter === "attention" && needsAttention(row))) &&
      row.description.toLowerCase().includes(search.toLowerCase()),
  );
}
function announce(message) {
  $("#feedback").textContent = message;
}
function selectedRows() {
  return rows.filter((row) => row.included);
}
function totals(selected) {
  return selected.reduce(
    (out, row) => {
      if (needsAmount(row)) return out;
      if (row.type === "income") out.income += row.amount;
      else if (row.type === "expense") out.spending += row.amount;
      else if (row.type === "refund") out.spending -= row.amount;
      else out.transfers++;
      return out;
    },
    { income: 0, spending: 0, transfers: 0 },
  );
}
function updateSummary() {
  const selected = selectedRows();
  const sum = totals(selected);
  const visible = new Set(visibleRows().map((row) => row.id));
  const hidden = selected.filter((row) => !visible.has(row.id)).length;
  $("#total-selected").textContent = `${selected.length} of ${rows.length}`;
  $("#total-income").textContent = money(sum.income);
  $("#total-spend").textContent = money(sum.spending);
  $("#total-transfers").textContent = sum.transfers;
  $("#attention-count").textContent = rows.filter(needsAttention).length;
  $("#selection-scope").innerHTML =
    `${selected.length} selected${hidden ? ` · ${hidden} hidden by filters` : '<span class="scope-extra"> · across the sample file</span>'}`;
  $("#save-count").textContent = `${selected.length} transactions selected`;
  const flags = selected.filter(needsDuplicateChoice).length;
  const missing = selected.filter(needsCategory).length;
  const unread = selected.filter(needsAmount).length;
  $(".notice > span").innerHTML = unread
    ? `<b>PDF check</b> ${unread} amount could not be read. The selected totals are incomplete.`
    : "<b>PDF check</b> Compare dates, amounts, and totals with your statement.";
  $("#save-help").textContent = !selected.length
    ? "Select at least one row to preview a save."
    : [
        unread ? `${unread} amount not read` : "",
        flags ? `${flags} possible duplicates to resolve` : "",
        missing ? `${missing} need a category` : "",
        !flags && !missing && !unread ? "Ready for the save preview." : "",
      ]
        .filter(Boolean)
        .join(" · ");
  $("#preview-save").disabled = !selected.length;
  $("#bulk-category").disabled = !selected.length;
  $("#clear-selection").disabled = !selected.length;
}
function renderRows() {
  const region = $(".table-region");
  const scrollTop = region.scrollTop;
  const focused = document.activeElement?.dataset;
  const focusKey =
    focused?.control && focused?.id
      ? { control: focused.control, id: focused.id }
      : null;
  const visible = visibleRows();
  $("#rows").innerHTML = visible
    .map((row) => {
      const title = `${row.description}, ${shortDate(row.date)}, ${amountLabel(row)}`;
      const warning = needsAttention(row)
        ? `<span class="row-warning" aria-hidden="true">!</span><span class="sr-only">Needs attention. </span>`
        : "";
      const category =
        row.type === "transfer"
          ? '<span class="transfer">Transfer / payment</span>'
          : layout === "inline"
            ? `<select class="row-category${needsCategory(row) ? " missing" : ""}" data-control="category" data-id="${row.id}" aria-label="Category for row ${row.id}: ${escapeText(row.description)}">${options(row.type, row.category)}</select>`
            : `<span class="category-text${needsCategory(row) ? " missing" : ""}" title="${escapeText(row.category || "Needs a category")}">${escapeText(row.category || "Choose category")}</span>`;
      return `<tr data-row="${row.id}" class="${!row.included ? "excluded " : ""}${activeId === row.id && layout === "focus" ? "active" : ""}">
      <td><label class="check-label"><input type="checkbox" data-control="include" data-id="${row.id}" aria-label="Include row ${row.id}: ${escapeText(row.description)}"${row.included ? " checked" : ""}></label></td>
      ${layout === "inline" ? `<td class="date-cell">${shortDate(row.date)}</td>` : ""}
      <td><button class="desc-button" data-open="${row.id}" data-control="open" data-id="${row.id}" aria-label="Edit row ${row.id}: ${escapeText(title)}" title="${escapeText(row.description)}">${warning}<span class="description-text">${escapeText(row.description)}</span></button></td>
      <td class="amount${needsAmount(row) ? " unread-amount" : ""}" aria-label="${row.type}: ${money(row.amount)}">${amountLabel(row)}</td>
      <td class="category-cell">${category}</td>
      ${layout === "inline" ? `<td class="details-cell"><button class="table-edit" data-open="${row.id}" data-control="details" data-id="${row.id}" aria-label="Details for row ${row.id}: ${escapeText(row.description)}">↗</button></td>` : ""}
    </tr>`;
    })
    .join("");
  $("#empty").hidden = visible.length > 0;
  $("table").hidden = visible.length === 0;
  region.scrollTop = scrollTop;
  if (focusKey) {
    const target = $(
      `[data-control="${focusKey.control}"][data-id="${focusKey.id}"]`,
    );
    (target || region).focus({ preventScroll: true });
  }
  updateSummary();
}

const tableColumns =
  layout === "inline"
    ? [
        ["include", "Include"],
        ["date", "Date"],
        ["description", "Description"],
        ["amount", "Amount"],
        ["category", "Category"],
        ["details", '<span class="sr-only">Details</span>'],
      ]
    : [
        ["include", "Include"],
        ["description", "Description"],
        ["amount", "Amount"],
        ["category", "Category"],
      ];
$("#columns").innerHTML = tableColumns
  .map(([key]) => `<col class="col-${key}">`)
  .join("");
$("#head-row").innerHTML = tableColumns
  .map(
    ([key, label]) =>
      `<th scope="col" class="${key}-cell${key === "amount" ? " amount" : ""}">${label}</th>`,
  )
  .join("");

$("#rows").addEventListener("change", (event) => {
  const input = event.target;
  const row = rows.find((item) => item.id === Number(input.dataset.id));
  if (!row) return;
  if (input.dataset.control === "include") setIncluded(row, input.checked);
  if (input.dataset.control === "category") row.category = input.value;
  renderRows();
  if (editorHost && activeId === row.id && !editorDirty)
    fillEditor(editorHost, row);
  announce(
    input.dataset.control === "category"
      ? `Row ${row.id} category updated in the sample.`
      : `Row ${row.id} updated in the sample.`,
  );
});
$("#rows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-open]");
  if (button) openEditor(Number(button.dataset.open), button);
});
$$("[data-filter]").forEach((button) =>
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    $$("[data-filter]").forEach((item) =>
      item.setAttribute("aria-pressed", String(item === button)),
    );
    renderRows();
    $(".table-region").scrollTop = 0;
  }),
);
$("#search").addEventListener("input", (event) => {
  search = event.target.value;
  renderRows();
});
$("#clear-filters").addEventListener("click", () => {
  $("#search").value = "";
  search = "";
  $('[data-filter="all"]').click();
  $("#search").focus();
});
function closeBulkMenu() {
  $(".bulk-menu").open = false;
}
function setIncluded(row, included) {
  row.included = included;
  if (included && row.duplicateChoice === "exclude") row.duplicateChoice = null;
}
$("#select-all").addEventListener("click", () => {
  rows.forEach((row) => setIncluded(row, true));
  renderRows();
  announce(`All ${rows.length} sample rows selected, including hidden rows.`);
});
$("#clear-selection").addEventListener("click", () => {
  rows.forEach((row) => (row.included = false));
  renderRows();
  closeBulkMenu();
  announce("Selection cleared. No sample rows were removed.");
});
$("#bulk-category").addEventListener("click", () => {
  $("#bulk-scope").textContent =
    `${selectedRows().length} selected rows. Hidden selected rows are included.`;
  $("#bulk-choice").innerHTML =
    `<optgroup label="Expenses and refunds">${expenseCategories.map((name) => `<option>${escapeText(name)}</option>`).join("")}</optgroup><optgroup label="Income">${incomeCategories.map((name) => `<option>${escapeText(name)}</option>`).join("")}</optgroup>`;
  closeBulkMenu();
  $("#bulk-dialog").showModal();
});
$("#apply-bulk").addEventListener("click", () => {
  const category = $("#bulk-choice").value;
  const selected = selectedRows();
  const compatible = selected.filter((row) =>
    categoriesFor(row.type).includes(category),
  );
  compatible.forEach((row) => (row.category = category));
  renderRows();
  $("#bulk-dialog").close();
  if (editorHost && !editorDirty)
    fillEditor(
      editorHost,
      rows.find((row) => row.id === activeId),
    );
  announce(
    `${compatible.length} categories updated. ${selected.length - compatible.length} incompatible rows left unchanged.`,
  );
});

function blockDirty() {
  if (!editorDirty || !editorHost) return false;
  const error = $(".editor-error", editorHost);
  error.textContent = "Update this row or discard edits before you continue.";
  error.focus();
  return true;
}
function openEditor(id, trigger) {
  if (blockDirty()) return;
  activeId = id;
  editorTrigger = trigger;
  renderRows();
  if (layout === "focus" && matchMedia("(min-width: 1200px)").matches) {
    editorHost = $("#inspector");
    editorHost.hidden = false;
    fillEditor(
      editorHost,
      rows.find((row) => row.id === id),
    );
    $("[name=category]", editorHost)?.focus({ preventScroll: true });
  } else {
    editorHost = $("#details-dialog");
    fillEditor(
      editorHost,
      rows.find((row) => row.id === id),
    );
    editorHost.showModal();
  }
}
function originalSource(row) {
  const source = sources[row.id];
  const type =
    source.type === "transfer"
      ? "Transfer / payment"
      : source.type[0].toUpperCase() + source.type.slice(1);
  return `<section class="original-source" aria-label="Original parsed values">
    <div class="source-heading"><h3>Original from file</h3><span>Sample · source row ${row.id}</span></div>
    <p class="source-line">${escapeText(source.line)}</p>
    <dl class="source-values"><div><dt>Date</dt><dd>${source.date}</dd></div><div><dt>Amount</dt><dd${source.amount === null ? ' class="unread-amount"' : ""}>${money(source.amount)}</dd></div><div><dt>Type</dt><dd>${type}</dd></div></dl>
    <p class="source-help">${source.amount === null ? "The amount was not read. Check the original line and enter a correction below." : "These original values stay unchanged when you edit this transaction."}</p>
  </section>`;
}
function duplicateIssue(row) {
  if (!row.duplicate) return "";
  const otherSource = sources[row.duplicateOf];
  const resolved = row.duplicateChoice === "keep" || !row.included;
  if (resolved)
    return `<div class="duplicate-decision"><p>${row.included ? "Kept as a separate transaction." : "Excluded from this import."}</p><button type="button" data-duplicate-choice="reset">Change decision</button></div>`;
  return `<section class="editor-warning duplicate-issue" aria-label="Possible duplicate">
    <b>Possible duplicate</b>
    <p>The description and amount also appear in row ${row.duplicateOf}. Decide whether this is a separate purchase.</p>
    <p class="matching-source">${escapeText(otherSource.line)}</p>
    <div class="duplicate-actions"><button type="button" data-duplicate-choice="keep">Keep as separate</button><button type="button" data-duplicate-choice="exclude">Exclude row</button></div>
  </section>`;
}
function fillEditor(host, row) {
  if (!row) return;
  const docked = host.id === "inspector";
  host.innerHTML = `<div class="dialog-header"><h2>Transaction details</h2>${!docked ? '<button class="icon-button close-editor" aria-label="Close transaction details">×</button>' : ""}</div>
    <p class="editor-subtitle">Row ${row.id} of ${rows.length} · Sample data</p>
    ${originalSource(row)}
    ${duplicateIssue(row)}
    <form class="editor-form" novalidate>
      <label class="field editor-category"${row.type === "transfer" ? " hidden" : ""}>Category<select name="category">${options(row.type, row.category)}</select></label>
      <label class="field">Description<input name="description" required value="${escapeText(row.description)}" autocomplete="off"></label>
      <div class="field-pair"><label class="field">Date<input name="date" type="date" required value="${row.date}"></label><label class="field">Amount ($)<input name="amount" inputmode="decimal" required value="${row.amount === null ? "" : (row.amount / 100).toFixed(2)}" autocomplete="off"></label></div>
      <fieldset class="type-options"><legend>Type</legend><div class="type-grid">${[
        ["expense", "Expense"],
        ["income", "Income"],
        ["refund", "Refund"],
        ["transfer", "Transfer"],
      ]
        .map(
          ([value, label]) =>
            `<label class="type-option"><input type="radio" name="type" value="${value}"${row.type === value ? " checked" : ""}>${label}</label>`,
        )
        .join("")}</div></fieldset>
      <p class="muted transfer-help"${row.type !== "transfer" ? " hidden" : ""}>Transfers and card payments do not count as spending.</p>
      <details class="source-details"><summary>Note</summary><label class="field">Note (optional)<textarea name="note" rows="2">${escapeText(row.note)}</textarea></label></details>
      <p class="editor-error error-message" id="editor-error-${host.id}" role="alert" tabindex="-1"></p>
      <div class="dialog-actions"><button type="button" class="discard-editor">Discard edits</button><button type="submit">Update row</button></div>
    </form>`;
  editorDirty = false;
  $$("[data-duplicate-choice]", host).forEach((button) =>
    button.addEventListener("click", () => {
      if (blockDirty()) return;
      const choice = button.dataset.duplicateChoice;
      row.duplicateChoice = choice === "reset" ? null : choice;
      row.included = choice !== "exclude";
      renderRows();
      announce(
        choice === "keep"
          ? `Row ${row.id} will be kept as a separate transaction.`
          : choice === "exclude"
            ? `Row ${row.id} excluded. The other transaction is unchanged.`
            : `Choose whether to keep or exclude row ${row.id}.`,
      );
      if (docked || choice === "reset") fillEditor(host, row);
      else closeEditor();
    }),
  );
  const form = $("form", host);
  form.addEventListener("input", () => {
    editorDirty = true;
  });
  form.addEventListener("change", (event) => {
    editorDirty = true;
    if (event.target.name === "type") {
      const type = form.elements.type.value;
      const oldCategory = form.elements.category.value;
      form.elements.category.innerHTML = options(
        type,
        categoriesFor(type).includes(oldCategory) ? oldCategory : "",
      );
      $(".editor-category", host).hidden = type === "transfer";
      $(".transfer-help", host).hidden = type !== "transfer";
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const description = form.elements.description.value.trim();
    const date = form.elements.date.value;
    const rawAmount = form.elements.amount.value.trim();
    const errors = [];
    $$("input[aria-invalid]", form).forEach((input) =>
      input.removeAttribute("aria-invalid"),
    );
    function invalid(name, message) {
      form.elements[name].setAttribute("aria-invalid", "true");
      form.elements[name].setAttribute(
        "aria-describedby",
        `editor-error-${host.id}`,
      );
      errors.push(message);
    }
    if (!description) invalid("description", "Enter a description.");
    if (
      !date ||
      !form.elements.date.validity.valid ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date)
    )
      invalid("date", "Enter a valid date.");
    let amount = 0;
    if (/^\d+(\.\d{1,2})?$/.test(rawAmount)) {
      const [whole, decimals = ""] = rawAmount.split(".");
      amount = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
    }
    if (!Number.isSafeInteger(amount) || amount <= 0)
      invalid(
        "amount",
        "Enter a positive amount with no more than two decimal places.",
      );
    if (errors.length) {
      $(".editor-error", host).textContent = errors.join(" ");
      $("[aria-invalid=true]", form).focus();
      return;
    }
    const type = form.elements.type.value;
    if (
      description !== row.description ||
      date !== row.date ||
      amount !== row.amount ||
      type !== row.type
    ) {
      row.duplicateChoice = null;
    }
    Object.assign(row, {
      description,
      date,
      amount,
      type,
      category: type === "transfer" ? "" : form.elements.category.value,
      note: form.elements.note.value,
    });
    editorDirty = false;
    renderRows();
    announce(`Row ${row.id} updated in the sample.`);
    if (docked) {
      fillEditor(host, row);
      $("[name=category]", host)?.focus({ preventScroll: true });
    } else closeEditor();
  });
  $(".discard-editor", host).addEventListener("click", () => {
    editorDirty = false;
    if (docked) {
      fillEditor(host, row);
      announce("Edits discarded. The sample row is unchanged.");
    } else closeEditor();
  });
  $(".close-editor", host)?.addEventListener("click", () => {
    if (!blockDirty()) closeEditor();
  });
}
function closeEditor() {
  if ($("#details-dialog").open) $("#details-dialog").close();
  const target =
    $(`[data-open="${activeId}"]`) ||
    $("#rows [data-open]") ||
    $('[data-filter="attention"]');
  target?.focus({ preventScroll: true });
  if (layout !== "focus" || !matchMedia("(min-width: 1200px)").matches)
    editorHost = null;
}
$("#details-dialog").addEventListener("cancel", (event) => {
  if (blockDirty()) event.preventDefault();
});
$("#details-dialog").addEventListener("close", () => {
  (
    $(`[data-open="${activeId}"]`) ||
    $("#rows [data-open]") ||
    $('[data-filter="attention"]')
  )?.focus({ preventScroll: true });
  if (editorHost?.id === "details-dialog") editorHost = null;
});

function info(title, content) {
  $("#info-title").textContent = title;
  $("#info-content").innerHTML = content;
  $("#info-dialog").showModal();
}
$("#file-details").addEventListener("click", () =>
  info(
    "Sample file details",
    "<p>This prototype shows 24 fictional transactions for September 2026.</p><p>Account: Everyday account. No statement is loaded. No data is stored. Reload the page to reset the sample.</p>",
  ),
);
$("#notice-details").addEventListener("click", () =>
  info(
    "Check PDF results",
    "<p>PDF extraction can miss transactions or join descriptions. In the real app, compare the extracted dates, amounts, row count, and totals with your statement before saving.</p><p>Critical extraction errors must still block a save. This prototype demonstrates the review layout only.</p>",
  ),
);
$$("[data-close]").forEach((button) =>
  button.addEventListener("click", () => $("#" + button.dataset.close).close()),
);

$("#preview-save").addEventListener("click", () => {
  if (blockDirty()) return;
  const selected = selectedRows();
  const sum = totals(selected);
  const flags = selected.filter(needsDuplicateChoice).length;
  const missing = selected.filter(needsCategory).length;
  const unread = selected.filter(needsAmount).length;
  const months = [...new Set(selected.map((row) => row.date.slice(0, 7)))]
    .sort()
    .join(", ");
  previewComplete = false;
  $("#save-title").textContent = "Check your import";
  $("#confirm-preview").hidden = false;
  $("#confirm-preview").textContent = "Simulate save";
  $("#save-summary").innerHTML =
    `<p><b>${selected.length} sample transactions</b> for ${escapeText(months)}.</p><dl class="preview-list"><dt>Income</dt><dd>${money(sum.income)}</dd><dt>Net spending</dt><dd>${money(sum.spending)}</dd><dt>Transfers, excluded from spending</dt><dd>${sum.transfers}</dd></dl>
    ${flags ? `<p class="editor-warning"><b>${flags} possible duplicates need a decision.</b><br>Open the flagged rows. Keep each as a separate transaction or exclude it.</p>` : ""}
    ${unread ? `<p class="editor-warning"><b>${unread} amount could not be read.</b><br>These totals are incomplete. Correct the amount from the original line or exclude the row.</p>` : ""}
    ${missing ? `<label class="ack"><input id="ack-missing" type="checkbox"><span>Keep ${missing} transactions without a category in this preview. Known amounts still count in the totals.</span></label>` : ""}
    <p class="muted">This simulates a save. It does not change your budget.</p>`;
  $("#confirm-preview").disabled =
    unread > 0 || flags > 0 || missing > 0 || !selected.length;
  $("#ack-missing")?.addEventListener("change", (event) => {
    $("#confirm-preview").disabled =
      unread > 0 || flags > 0 || !event.target.checked;
  });
  $("#save-dialog").showModal();
});
$("#confirm-preview").addEventListener("click", () => {
  if (previewComplete) return;
  previewComplete = true;
  $("#confirm-preview").hidden = true;
  $("#save-title").textContent = "Save preview complete";
  $("#save-summary").innerHTML =
    `<p class="success-heading">${selectedRows().length} rows checked.</p><p>No transactions were saved. Your real budget is unchanged.</p><p class="muted">Try the other layout with the links at the top of the page.</p>`;
  announce("Save simulation complete. Your real budget is unchanged.");
});

$$(".switcher a").forEach((link) =>
  link.addEventListener("click", (event) => {
    if (blockDirty()) event.preventDefault();
  }),
);
renderRows();
if (layout === "focus" && matchMedia("(min-width: 1200px)").matches) {
  editorHost = $("#inspector");
  editorHost.hidden = false;
  fillEditor(
    editorHost,
    rows.find((row) => row.id === activeId),
  );
}
matchMedia("(min-width: 1200px)").addEventListener("change", (event) => {
  if (layout !== "focus") return;
  if (!event.matches && editorHost?.id === "inspector") {
    const draft = new FormData($("form", editorHost));
    const dirty = editorDirty;
    const error = $(".editor-error", editorHost).textContent;
    editorDirty = false;
    openEditor(activeId, null);
    const form = $("form", editorHost);
    form.elements.type.value = draft.get("type");
    form.elements.category.innerHTML = options(
      draft.get("type"),
      draft.get("category"),
    );
    for (const name of ["description", "date", "amount", "note"])
      form.elements[name].value = draft.get(name);
    $(".editor-category", editorHost).hidden = draft.get("type") === "transfer";
    $(".transfer-help", editorHost).hidden = draft.get("type") !== "transfer";
    $(".editor-error", editorHost).textContent = error;
    editorDirty = dirty;
    $("#inspector").hidden = true;
  } else if (event.matches && !$("#details-dialog").open) {
    editorHost = $("#inspector");
    editorHost.hidden = false;
    fillEditor(
      editorHost,
      rows.find((row) => row.id === activeId),
    );
  }
});
